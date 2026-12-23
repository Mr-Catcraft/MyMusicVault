mod analysis;
mod artwork;
mod database;
mod library;
mod metadata;
mod models;
mod mpv;
mod player;
mod queue;

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{
    mpsc::{self, Sender},
    Arc, Mutex, RwLock,
};
use std::time::Duration;

use tauri::{Manager, State, WindowEvent};

use analysis::TrackAnalysis;
use artwork::{ArtworkIndex, ArtworkService};
use database::Database;
use metadata::{MetadataDocument, MetadataRequest, MetadataResult};
use models::PlayerCommand;

struct AppState {
    player: Sender<PlayerCommand>,
    refresh: Sender<()>,
    directory: PathBuf,
}

struct MetadataService {
    index: ArtworkIndex,
    directory: PathBuf,
    backups: PathBuf,
    write_lock: Arc<Mutex<()>>,
}

struct AnalysisService {
    index: ArtworkIndex,
    directory: PathBuf,
    memory: Arc<Mutex<HashMap<String, Arc<TrackAnalysis>>>>,
    generation: Arc<AtomicU64>,
}

#[cfg(target_os = "linux")]
fn configure_audio_locale() -> Result<(), String> {
    let result = unsafe { libc::setlocale(libc::LC_NUMERIC, c"C".as_ptr()) };
    if result.is_null() {
        return Err("Failed to configure LC_NUMERIC=C for libmpv".to_string());
    }
    #[cfg(debug_assertions)]
    {
        let locale = unsafe { std::ffi::CStr::from_ptr(result) };
        println!(
            "[MyMusicVault] Audio numeric locale: {}",
            locale.to_string_lossy()
        );
    }
    Ok(())
}

#[cfg(not(target_os = "linux"))]
fn configure_audio_locale() -> Result<(), String> {
    Ok(())
}

fn resolve_track(index: &ArtworkIndex, id: u64) -> Result<PathBuf, String> {
    let index = index
        .read()
        .map_err(|_| "Track index is unavailable".to_string())?;
    index
        .get(&id)
        .cloned()
        .ok_or_else(|| "The selected track is no longer available".to_string())
}

#[tauri::command]
fn player_control(state: State<'_, AppState>, request: PlayerCommand) -> Result<(), String> {
    if let PlayerCommand::PlayQueue { ids, .. } = &request {
        if ids.len() > 100_000 {
            return Err("Playback queue is too large".to_string());
        }
    }
    state
        .player
        .send(request)
        .map_err(|_| "Audio player is unavailable".to_string())
}

#[tauri::command]
fn refresh_library(state: State<'_, AppState>) -> Result<(), String> {
    state
        .refresh
        .send(())
        .map_err(|_| "Music library scanner is unavailable".to_string())
}

#[tauri::command]
fn get_music_directory(state: State<'_, AppState>) -> String {
    state.directory.to_string_lossy().into_owned()
}

#[tauri::command]
fn open_music_directory(state: State<'_, AppState>) -> Result<(), String> {
    open::that(&state.directory).map_err(|error| error.to_string())
}

#[tauri::command]
async fn get_artwork(
    id: u64,
    large: bool,
    state: State<'_, ArtworkService>,
) -> Result<Option<String>, String> {
    let audio_path = {
        let index = state
            .index
            .read()
            .map_err(|_| "Artwork index is unavailable".to_string())?;
        index.get(&id).cloned()
    };
    let Some(audio_path) = audio_path else {
        return Ok(None);
    };
    let cache_directory = state.directory.clone();
    tauri::async_runtime::spawn_blocking(move || {
        artwork::get_cover(&audio_path, &cache_directory, large)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn get_track_analysis(
    id: u64,
    state: State<'_, AnalysisService>,
) -> Result<Option<TrackAnalysis>, String> {
    let path = resolve_track(&state.index, id)?;
    let directory = state.directory.clone();
    let memory = state.memory.clone();
    let generation = state.generation.clone();
    let token = generation.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn_blocking(move || {
        analysis::analyze_track(&path, &directory, &memory, &generation, token)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn read_track_metadata(
    id: u64,
    state: State<'_, MetadataService>,
) -> Result<MetadataDocument, String> {
    let path = resolve_track(&state.index, id)?;
    let directory = state.directory.clone();
    tauri::async_runtime::spawn_blocking(move || metadata::read_metadata(id, &path, &directory))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn write_track_metadata(
    request: MetadataRequest,
    metadata_service: State<'_, MetadataService>,
    app_state: State<'_, AppState>,
) -> Result<MetadataResult, String> {
    let path = resolve_track(&metadata_service.index, request.id)?;
    let directory = metadata_service.directory.clone();
    let backups = metadata_service.backups.clone();
    let write_lock = metadata_service.write_lock.clone();
    let refresh = app_state.refresh.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        let _guard = write_lock
            .lock()
            .map_err(|_| "Metadata editor is unavailable".to_string())?;
        metadata::write_metadata(request, &path, &directory, &backups)
    })
    .await
    .map_err(|error| error.to_string())??;
    let _ = refresh.send(());
    Ok(result)
}

#[tauri::command]
fn open_metadata_backups(state: State<'_, MetadataService>) -> Result<(), String> {
    fs::create_dir_all(&state.backups).map_err(|error| error.to_string())?;
    open::that(&state.backups).map_err(|error| error.to_string())
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            configure_audio_locale().map_err(std::io::Error::other)?;
            let music_directory = library::music_directory().map_err(std::io::Error::other)?;
            let app_data_directory = app.path().app_data_dir()?;
            let cache_directory = app.path().app_cache_dir()?;
            fs::create_dir_all(&app_data_directory)?;
            fs::create_dir_all(&cache_directory)?;
            let artwork_directory = cache_directory.join("covers");
            fs::create_dir_all(&artwork_directory)?;
            let analysis_directory = cache_directory.join("analysis");
            fs::create_dir_all(&analysis_directory)?;
            let backup_directory = app_data_directory.join("metadata-backups");
            let database_path = app_data_directory.join("library.db");
            let database = Database::open(&database_path).map_err(std::io::Error::other)?;
            let artwork_index: ArtworkIndex = Arc::new(RwLock::new(HashMap::new()));
            app.manage(ArtworkService {
                index: artwork_index.clone(),
                directory: artwork_directory,
            });
            app.manage(MetadataService {
                index: artwork_index.clone(),
                directory: music_directory.clone(),
                backups: backup_directory,
                write_lock: Arc::new(Mutex::new(())),
            });
            app.manage(AnalysisService {
                index: artwork_index.clone(),
                directory: analysis_directory,
                memory: Arc::new(Mutex::new(HashMap::new())),
                generation: Arc::new(AtomicU64::new(0)),
            });
            let player = player::start_player(app.handle().clone(), database, artwork_index);
            let refresh = library::start_library(music_directory.clone(), player.clone());
            #[cfg(debug_assertions)]
            {
                println!(
                    "[MyMusicVault] Music directory: {}",
                    music_directory.display()
                );
                println!("[MyMusicVault] Database: {}", database_path.display());
                println!("[MyMusicVault] Version: {}", env!("CARGO_PKG_VERSION"));
            }
            app.manage(AppState {
                player,
                refresh,
                directory: music_directory,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            player_control,
            refresh_library,
            get_music_directory,
            open_music_directory,
            get_artwork,
            get_track_analysis,
            read_track_metadata,
            write_track_metadata,
            open_metadata_backups
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                if let Some(state) = window.try_state::<AppState>() {
                    let (sender, receiver) = mpsc::channel();
                    if state.player.send(PlayerCommand::Flush(sender)).is_ok() {
                        let _ = receiver.recv_timeout(Duration::from_millis(750));
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("Failed to run MyMusicVault");
}
