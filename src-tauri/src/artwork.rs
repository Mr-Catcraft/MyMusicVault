use base64::{engine::general_purpose::STANDARD, Engine};

use image::{codecs::jpeg::JpegEncoder, ImageReader};

use lofty::{file::TaggedFileExt, probe::Probe};

use std::{
    collections::{hash_map::DefaultHasher, HashMap},
    fs,
    hash::{Hash, Hasher},
    io::Cursor,
    path::{Path, PathBuf},
    sync::{Arc, RwLock},
};

pub type ArtworkIndex = Arc<RwLock<HashMap<u64, PathBuf>>>;

pub struct ArtworkService {
    pub index: ArtworkIndex,

    pub directory: PathBuf,
}

const MAX_IMAGE_BYTES: usize = 20 * 1024 * 1024;

fn external_cover(path: &Path) -> Option<PathBuf> {
    let parent = path.parent()?;

    let names = [
        "cover.jpg",
        "cover.jpeg",
        "cover.png",
        "cover.webp",
        "Cover.jpg",
        "Cover.png",
        "folder.jpg",
        "folder.png",
        "Folder.jpg",
        "Folder.png",
        "front.jpg",
        "front.png",
        "album.jpg",
        "album.png",
    ];

    for name in names {
        let candidate = parent.join(name);

        let regular_file = fs::symlink_metadata(&candidate)
            .map(|metadata| metadata.file_type().is_file())
            .unwrap_or(false);

        if regular_file {
            return Some(candidate);
        }
    }

    None
}

fn cache_key(audio: &Path, external: Option<&Path>, size: u32) -> String {
    let mut hasher = DefaultHasher::new();

    audio.hash(&mut hasher);

    size.hash(&mut hasher);

    if let Ok(metadata) = fs::metadata(audio) {
        metadata.len().hash(&mut hasher);

        metadata.modified().ok().hash(&mut hasher);
    }

    if let Some(path) = external {
        path.hash(&mut hasher);

        if let Ok(metadata) = fs::metadata(path) {
            metadata.len().hash(&mut hasher);

            metadata.modified().ok().hash(&mut hasher);
        }
    }

    format!("{:016x}", hasher.finish())
}

fn embedded_cover(path: &Path) -> Option<Vec<u8>> {
    let file = Probe::open(path).ok()?.read().ok()?;

    for tag in file.tags() {
        for picture in tag.pictures() {
            let bytes = picture.data();

            if !bytes.is_empty() && bytes.len() <= MAX_IMAGE_BYTES {
                return Some(bytes.to_vec());
            }
        }
    }

    None
}

fn encode_image(bytes: &[u8], size: u32) -> Option<Vec<u8>> {
    if bytes.len() > MAX_IMAGE_BYTES {
        return None;
    }

    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .ok()?;

    let mut limits = image::Limits::default();

    limits.max_image_width = Some(8192);

    limits.max_image_height = Some(8192);

    limits.max_alloc = Some(128 * 1024 * 1024);

    reader.limits(limits);

    let decoded = reader.decode().ok()?;

    let resized = decoded.thumbnail(size, size);

    let rgb = resized.to_rgb8();

    let mut output = Vec::new();

    let mut encoder = JpegEncoder::new_with_quality(&mut output, 85);

    encoder.encode_image(&rgb).ok()?;

    Some(output)
}

fn data_url(bytes: &[u8]) -> String {
    format!("data:image/jpeg;base64,{}", STANDARD.encode(bytes))
}

pub fn get_cover(audio: &Path, directory: &Path, large: bool) -> Result<Option<String>, String> {
    if !audio.is_file() {
        return Ok(None);
    }

    let size = if large { 512 } else { 112 };

    let external = external_cover(audio);

    let key = cache_key(audio, external.as_deref(), size);

    fs::create_dir_all(directory).map_err(|error| error.to_string())?;

    let cached = directory.join(format!("{key}.jpg"));

    let missing = directory.join(format!("{key}.missing"));

    if let Ok(bytes) = fs::read(&cached) {
        if !bytes.is_empty() {
            return Ok(Some(data_url(&bytes)));
        }
    }

    if missing.is_file() {
        return Ok(None);
    }

    let mut cover = embedded_cover(audio).and_then(|bytes| encode_image(&bytes, size));

    if cover.is_none() {
        if let Some(path) = external {
            let allowed = fs::metadata(&path)
                .map(|metadata| metadata.len() <= MAX_IMAGE_BYTES as u64)
                .unwrap_or(false);

            if allowed {
                cover = fs::read(path)
                    .ok()
                    .and_then(|bytes| encode_image(&bytes, size));
            }
        }
    }

    match cover {
        Some(bytes) => {
            let _ = fs::write(&cached, &bytes);

            Ok(Some(data_url(&bytes)))
        }

        None => {
            let _ = fs::write(missing, b"");

            Ok(None)
        }
    }
}
