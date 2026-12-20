use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

use lofty::{
    file::{AudioFile, TaggedFileExt},
    probe::Probe,
    tag::Accessor,
};

use notify::{Config, EventKind, RecommendedWatcher, RecursiveMode, Watcher};

use walkdir::WalkDir;

use crate::models::{PlayerCommand, Track};

const DEBOUNCE_DURATION: Duration = Duration::from_millis(650);

const MAX_DEBOUNCE_DURATION: Duration = Duration::from_secs(4);

const CONSISTENCY_INTERVAL: Duration = Duration::from_secs(300);

const AUDIO_EXTENSIONS: &[&str] = &[
    "mp3", "flac", "wav", "wave", "ogg", "oga", "opus", "aac", "m4a", "m4b", "alac", "wma", "aiff",
    "aif", "ape", "wv", "ac3", "dts", "mka", "tta", "tak", "mpc", "dsf", "dff", "mod", "xm", "it",
    "s3m", "amr", "au", "caf",
];

#[derive(Clone)]
struct CachedTrack {
    size: u64,
    modified: Option<SystemTime>,
    track: Track,
}

type MetadataCache = HashMap<PathBuf, CachedTrack>;

pub fn music_directory() -> Result<PathBuf, String> {
    let directory = dirs::audio_dir()
        .or_else(|| dirs::home_dir().map(|home| home.join("Music")))
        .ok_or_else(|| "Unable to locate the user's music directory".to_string())?;

    let directory = match dirs::home_dir() {
        Some(home) if directory == home => home.join("Music"),
        _ => directory,
    };

    fs::create_dir_all(&directory).map_err(|error| {
        format!(
            "Unable to create music directory {}: {}",
            directory.display(),
            error
        )
    })?;

    Ok(directory)
}

pub fn start_library(directory: PathBuf, player: Sender<PlayerCommand>) -> Sender<()> {
    let (refresh_sender, refresh_receiver) = mpsc::channel::<()>();

    let watcher_sender = refresh_sender.clone();

    thread::Builder::new()
        .name("mmv-library".to_string())
        .spawn(move || {
            let mut cache = MetadataCache::new();

            let _watcher = create_watcher(&directory, watcher_sender);

            if !update_library(&directory, &player, &mut cache) {
                return;
            }

            run_scanner(directory, player, refresh_receiver, cache);
        })
        .expect("Failed to start music library thread");

    refresh_sender
}

fn create_watcher(directory: &Path, sender: Sender<()>) -> Option<RecommendedWatcher> {
    let watcher = RecommendedWatcher::new(
        move |result: notify::Result<notify::Event>| match result {
            Ok(event) => {
                if matches!(event.kind, EventKind::Access(_)) {
                    return;
                }

                let _ = sender.send(());
            }

            Err(error) => {
                eprintln!("[MyMusicVault] File watcher error: {}", error);

                let _ = sender.send(());
            }
        },
        Config::default(),
    );

    let mut watcher = match watcher {
        Ok(watcher) => watcher,

        Err(error) => {
            eprintln!(
                "[MyMusicVault] Unable to initialize \
                 file watcher: {}",
                error
            );

            return None;
        }
    };

    if let Err(error) = watcher.watch(directory, RecursiveMode::Recursive) {
        eprintln!(
            "[MyMusicVault] Unable to watch {}: {}",
            directory.display(),
            error
        );

        return None;
    }

    #[cfg(debug_assertions)]
    println!(
        "[MyMusicVault] Watching music directory: {}",
        directory.display()
    );

    Some(watcher)
}

fn run_scanner(
    directory: PathBuf,
    player: Sender<PlayerCommand>,
    receiver: Receiver<()>,
    mut cache: MetadataCache,
) {
    loop {
        match receiver.recv_timeout(CONSISTENCY_INTERVAL) {
            Ok(()) => {
                wait_for_file_changes(&receiver);
            }

            Err(RecvTimeoutError::Timeout) => {}

            Err(RecvTimeoutError::Disconnected) => {
                break;
            }
        }

        if !update_library(&directory, &player, &mut cache) {
            break;
        }
    }
}

fn wait_for_file_changes(receiver: &Receiver<()>) {
    let started = Instant::now();

    loop {
        let elapsed = started.elapsed();

        if elapsed >= MAX_DEBOUNCE_DURATION {
            break;
        }

        let remaining = MAX_DEBOUNCE_DURATION.saturating_sub(elapsed);

        let delay = DEBOUNCE_DURATION.min(remaining);

        match receiver.recv_timeout(delay) {
            Ok(()) => continue,

            Err(RecvTimeoutError::Timeout) => {
                break;
            }

            Err(RecvTimeoutError::Disconnected) => {
                break;
            }
        }
    }
}

fn update_library(
    directory: &Path,
    player: &Sender<PlayerCommand>,
    cache: &mut MetadataCache,
) -> bool {
    #[cfg(debug_assertions)]
    let started = Instant::now();

    let tracks = scan_directory(directory, cache);

    #[cfg(debug_assertions)]
    println!(
        "[MyMusicVault] Indexed {} tracks in {:?}",
        tracks.len(),
        started.elapsed()
    );

    player.send(PlayerCommand::LibraryUpdated(tracks)).is_ok()
}

fn scan_directory(directory: &Path, cache: &mut MetadataCache) -> Vec<Track> {
    let mut tracks = Vec::new();

    let mut updated_cache = MetadataCache::new();

    let walker = WalkDir::new(directory).follow_links(false).into_iter();

    for entry in walker {
        let entry = match entry {
            Ok(entry) => entry,

            Err(error) => {
                #[cfg(debug_assertions)]
                eprintln!("[MyMusicVault] Directory scan error: {}", error);

                continue;
            }
        };

        if !entry.file_type().is_file() {
            continue;
        }

        let path = entry.path();

        if !is_audio_file(path) {
            continue;
        }

        let metadata = match entry.metadata() {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };

        let size = metadata.len();

        if size == 0 {
            continue;
        }

        let modified = metadata.modified().ok();

        let track = match cache.get(path) {
            Some(cached) if cached.size == size && cached.modified == modified => {
                cached.track.clone()
            }

            _ => read_track(path),
        };

        updated_cache.insert(
            path.to_path_buf(),
            CachedTrack {
                size,
                modified,
                track: track.clone(),
            },
        );

        tracks.push(track);
    }

    tracks.sort_by(|left, right| {
        left.title
            .to_lowercase()
            .cmp(&right.title.to_lowercase())
            .then_with(|| left.artist.to_lowercase().cmp(&right.artist.to_lowercase()))
            .then_with(|| left.path.cmp(&right.path))
    });

    for (index, track) in tracks.iter_mut().enumerate() {
        track.id = index as u64 + 1;
    }

    *cache = updated_cache;

    tracks
}

fn is_audio_file(path: &Path) -> bool {
    let Some(extension) = path.extension().and_then(|value| value.to_str()) else {
        return false;
    };

    AUDIO_EXTENSIONS
        .iter()
        .any(|supported| extension.eq_ignore_ascii_case(supported))
}

fn read_track(path: &Path) -> Track {
    let filename = path
        .file_name()
        .map(|value| value.to_string_lossy().into_owned())
        .unwrap_or_default();

    let fallback_title = path
        .file_stem()
        .map(|value| value.to_string_lossy().into_owned())
        .unwrap_or_else(|| filename.clone());

    let format = path
        .extension()
        .map(|value| value.to_string_lossy().to_uppercase())
        .unwrap_or_default();

    let mut track = Track {
        id: 0,
        title: fallback_title,
        artist: String::new(),
        album: String::new(),
        filename,
        format,
        duration: 0.0,
        bitrate: 0,
        path: path.to_path_buf(),
    };

    let tagged_file = match Probe::open(path).and_then(|probe| probe.read()) {
        Ok(file) => file,

        Err(_) => {
            return track;
        }
    };

    let properties = tagged_file.properties();

    track.duration = properties.duration().as_secs_f64();

    track.bitrate = properties
        .audio_bitrate()
        .or_else(|| properties.overall_bitrate())
        .unwrap_or(0);

    if let Some(tag) = tagged_file
        .primary_tag()
        .or_else(|| tagged_file.first_tag())
    {
        if let Some(title) = tag.title() {
            let title = title.trim();

            if !title.is_empty() {
                track.title = title.to_string();
            }
        }

        if let Some(artist) = tag.artist() {
            track.artist = artist.trim().to_string();
        }

        if let Some(album) = tag.album() {
            track.album = album.trim().to_string();
        }
    }

    track
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_mp3() {
        assert!(is_audio_file(Path::new("track.mp3")));
    }

    #[test]
    fn accepts_uppercase_extensions() {
        assert!(is_audio_file(Path::new("TRACK.FLAC")));
    }

    #[test]
    fn accepts_mixed_case_extensions() {
        assert!(is_audio_file(Path::new("Track.OpUs")));
    }

    #[test]
    fn accepts_unicode_filenames() {
        assert!(is_audio_file(Path::new("Исполнитель — Трек.mp3")));
    }

    #[test]
    fn rejects_images() {
        assert!(!is_audio_file(Path::new("cover.jpg")));
    }

    #[test]
    fn rejects_incomplete_downloads() {
        assert!(!is_audio_file(Path::new("track.mp3.part")));

        assert!(!is_audio_file(Path::new("track.flac.crdownload")));
    }

    #[test]
    fn rejects_files_without_extensions() {
        assert!(!is_audio_file(Path::new("track")));
    }
}
