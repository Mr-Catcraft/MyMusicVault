use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};

use lofty::{
    config::WriteOptions,
    file::{AudioFile, TaggedFileExt},
    tag::{Accessor, Tag, TagExt, TagType},
};

use serde::{Deserialize, Serialize};

use tempfile::Builder;

const MAX_FIELD_LENGTH: usize = 1024;

#[derive(Debug, Serialize)]
pub struct MetadataDocument {
    pub id: u64,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub filename: String,
    pub format: String,
    pub bitrate: u32,
    pub duration: f64,
    pub revision: String,
}

#[derive(Debug, Deserialize)]
pub struct MetadataRequest {
    pub id: u64,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub revision: String,
}

#[derive(Debug, Serialize)]
pub struct MetadataResult {
    pub id: u64,
    pub backup: String,
}

fn io_error(error: io::Error) -> String {
    error.to_string()
}

fn normalized_extension(path: &Path) -> Result<String, String> {
    path.extension()
        .and_then(|value| value.to_str())
        .map(str::to_ascii_lowercase)
        .ok_or_else(|| "Unsupported audio extension".to_string())
}

fn supported_tag(path: &Path) -> Result<TagType, String> {
    match normalized_extension(path)?.as_str() {
        "mp3" => Ok(TagType::Id3v2),

        "flac" | "ogg" | "oga" | "opus" => Ok(TagType::VorbisComments),

        _ => Err("Metadata editing is not supported for this format".to_string()),
    }
}

fn validate_field(value: &str) -> Result<String, String> {
    let value = value.trim();

    if value.chars().count() > MAX_FIELD_LENGTH {
        return Err("Metadata field exceeds 1024 characters".to_string());
    }

    if value.chars().any(char::is_control) {
        return Err("Metadata contains unsupported control characters".to_string());
    }

    Ok(value.to_string())
}

fn validate_file(path: &Path, music_directory: &Path) -> Result<(), String> {
    let metadata = fs::symlink_metadata(path).map_err(io_error)?;

    if metadata.file_type().is_symlink() {
        return Err("Editing symbolic links is not supported".to_string());
    }

    if !metadata.is_file() {
        return Err("Selected track is not a regular file".to_string());
    }

    if metadata.permissions().readonly() {
        return Err("The selected file is read-only".to_string());
    }

    let canonical_path = path.canonicalize().map_err(io_error)?;

    let canonical_directory = music_directory.canonicalize().map_err(io_error)?;

    if !canonical_path.starts_with(&canonical_directory) {
        return Err("Selected file is outside the music directory".to_string());
    }

    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;

        if metadata.nlink() > 1 {
            return Err("Editing hard-linked audio files is not supported".to_string());
        }
    }

    supported_tag(path)?;

    Ok(())
}

fn file_revision(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(io_error)?;

    let mut hasher = blake3::Hasher::new();

    let mut buffer = [0_u8; 64 * 1024];

    loop {
        let read = file.read(&mut buffer).map_err(io_error)?;

        if read == 0 {
            break;
        }

        hasher.update(&buffer[..read]);
    }

    Ok(hasher.finalize().to_hex().to_string())
}

fn ensure_revision(path: &Path, expected: &str) -> Result<(), String> {
    if file_revision(path)? != expected {
        return Err("The audio file was modified. Reopen the editor.".to_string());
    }

    Ok(())
}

fn read_document(id: u64, path: &Path) -> Result<MetadataDocument, String> {
    let tag_type = supported_tag(path)?;

    let tagged_file = lofty::read_from_path(path)
        .map_err(|error| format!("Unable to read audio metadata: {}", error))?;

    if tagged_file.primary_tag_type() != tag_type {
        return Err("The actual audio format does not match its extension".to_string());
    }

    let tag = tagged_file
        .tag(tag_type)
        .or_else(|| tagged_file.first_tag());

    let title = tag
        .and_then(|tag| tag.title())
        .map(|value| value.into_owned())
        .unwrap_or_default();

    let artist = tag
        .and_then(|tag| tag.artist())
        .map(|value| value.into_owned())
        .unwrap_or_default();

    let album = tag
        .and_then(|tag| tag.album())
        .map(|value| value.into_owned())
        .unwrap_or_default();

    let filename = path
        .file_name()
        .map(|value| value.to_string_lossy().into_owned())
        .unwrap_or_default();

    let properties = tagged_file.properties();

    Ok(MetadataDocument {
        id,
        title,
        artist,
        album,
        filename,

        format: normalized_extension(path)?.to_ascii_uppercase(),

        bitrate: properties
            .audio_bitrate()
            .or_else(|| properties.overall_bitrate())
            .unwrap_or(0),

        duration: properties.duration().as_secs_f64(),

        revision: file_revision(path)?,
    })
}

pub fn read_metadata(
    id: u64,
    path: &Path,
    music_directory: &Path,
) -> Result<MetadataDocument, String> {
    validate_file(path, music_directory)?;

    let original_revision = file_revision(path)?;

    let document = read_document(id, path)?;

    if document.revision != original_revision {
        return Err("The audio file changed while reading metadata".to_string());
    }

    Ok(document)
}

fn apply_tags(path: &Path, title: &str, artist: &str, album: &str) -> Result<(), String> {
    let tag_type = supported_tag(path)?;

    let mut tagged_file = lofty::read_from_path(path).map_err(|error| error.to_string())?;

    if tagged_file.primary_tag_type() != tag_type {
        return Err("Unsupported audio container".to_string());
    }

    if tagged_file.tag(tag_type).is_none() {
        tagged_file.insert_tag(Tag::new(tag_type));
    }

    let tag = tagged_file
        .tag_mut(tag_type)
        .ok_or_else(|| "Unable to initialize metadata tag".to_string())?;

    if title.is_empty() {
        tag.remove_title();
    } else {
        tag.set_title(title.to_string());
    }

    if artist.is_empty() {
        tag.remove_artist();
    } else {
        tag.set_artist(artist.to_string());
    }

    if album.is_empty() {
        tag.remove_album();
    } else {
        tag.set_album(album.to_string());
    }

    tag.save_to_path(path, WriteOptions::default())
        .map_err(|error| format!("Unable to write metadata: {}", error))?;

    Ok(())
}

fn verify_written_tags(path: &Path, title: &str, artist: &str, album: &str) -> Result<(), String> {
    let tag_type = supported_tag(path)?;

    let tagged_file = lofty::read_from_path(path)
        .map_err(|error| format!("Written file could not be read: {}", error))?;

    let tag = tagged_file.tag(tag_type);

    let actual_title = tag
        .and_then(|tag| tag.title())
        .map(|value| value.into_owned())
        .unwrap_or_default();

    let actual_artist = tag
        .and_then(|tag| tag.artist())
        .map(|value| value.into_owned())
        .unwrap_or_default();

    let actual_album = tag
        .and_then(|tag| tag.album())
        .map(|value| value.into_owned())
        .unwrap_or_default();

    if actual_title != title || actual_artist != artist || actual_album != album {
        return Err("Metadata verification failed. Original file was not replaced.".to_string());
    }

    Ok(())
}

fn create_backup(
    id: u64,
    path: &Path,
    directory: &Path,
    revision: &str,
) -> Result<PathBuf, String> {
    fs::create_dir_all(directory).map_err(io_error)?;

    let extension = normalized_extension(path)?;

    let backup_path = directory.join(format!("{}-{}.{}", id, revision, extension));

    if backup_path.exists() {
        ensure_revision(&backup_path, revision)?;

        return Ok(backup_path);
    }

    let mut source = File::open(path).map_err(io_error)?;

    let mut temporary = Builder::new()
        .prefix("mmv-backup-")
        .tempfile_in(directory)
        .map_err(io_error)?;

    io::copy(&mut source, temporary.as_file_mut()).map_err(io_error)?;

    temporary.as_file_mut().flush().map_err(io_error)?;

    temporary.as_file().sync_all().map_err(io_error)?;

    ensure_revision(temporary.path(), revision)?;

    temporary
        .persist_noclobber(&backup_path)
        .map_err(|error| format!("Unable to preserve original file: {}", error.error))?;

    Ok(backup_path)
}

pub fn write_metadata(
    request: MetadataRequest,
    path: &Path,
    music_directory: &Path,
    backup_directory: &Path,
) -> Result<MetadataResult, String> {
    validate_file(path, music_directory)?;

    let title = validate_field(&request.title)?;

    let artist = validate_field(&request.artist)?;

    let album = validate_field(&request.album)?;

    ensure_revision(path, &request.revision)?;

    let parent = path
        .parent()
        .ok_or_else(|| "Audio file has no parent directory".to_string())?;

    let extension = normalized_extension(path)?;

    let original_permissions = fs::metadata(path).map_err(io_error)?.permissions();

    let mut temporary = Builder::new()
        .prefix(".mmv-edit-")
        .suffix(".mmv-edit")
        .tempfile_in(parent)
        .map_err(io_error)?;

    {
        let mut original = File::open(path).map_err(io_error)?;

        io::copy(&mut original, temporary.as_file_mut()).map_err(io_error)?;

        temporary.as_file_mut().flush().map_err(io_error)?;
    }

    ensure_revision(temporary.path(), &request.revision)?;

    let staging_directory = tempfile::tempdir().map_err(io_error)?;

    let staging_path = staging_directory
        .path()
        .join(format!("track.{}", extension));

    fs::copy(temporary.path(), &staging_path).map_err(io_error)?;

    apply_tags(&staging_path, &title, &artist, &album)?;

    verify_written_tags(&staging_path, &title, &artist, &album)?;

    let staged_revision = file_revision(&staging_path)?;

    fs::copy(&staging_path, temporary.path()).map_err(io_error)?;

    ensure_revision(temporary.path(), &staged_revision)?;

    temporary.as_file().sync_all().map_err(io_error)?;

    fs::set_permissions(temporary.path(), original_permissions).map_err(io_error)?;

    let backup_path = create_backup(request.id, path, backup_directory, &request.revision)?;

    validate_file(path, music_directory)?;

    ensure_revision(path, &request.revision)?;

    temporary.persist(path).map_err(|error| {
        format!(
            "Unable to replace the audio file. \
                 The original backup is available at {}. \
                 Close other programs using the track and retry. \
                 Details: {}",
            backup_path.display(),
            error.error
        )
    })?;

    Ok(MetadataResult {
        id: request.id,
        backup: backup_path.to_string_lossy().into_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_mp3_metadata() {
        assert_eq!(
            supported_tag(Path::new("track.mp3")).unwrap(),
            TagType::Id3v2
        );
    }

    #[test]
    fn accepts_flac_metadata() {
        assert_eq!(
            supported_tag(Path::new("track.FLAC")).unwrap(),
            TagType::VorbisComments
        );
    }

    #[test]
    fn rejects_unsupported_formats() {
        assert!(supported_tag(Path::new("track.wav")).is_err());
    }

    #[test]
    fn trims_metadata_fields() {
        assert_eq!(
            validate_field("  Midnight City  ").unwrap(),
            "Midnight City"
        );
    }

    #[test]
    fn accepts_unicode_metadata() {
        assert!(validate_field("Кино — Группа крови").is_ok());
    }

    #[test]
    fn rejects_control_characters() {
        assert!(validate_field("Track\0Title").is_err());
    }

    #[test]
    fn rejects_large_fields() {
        assert!(validate_field(&"a".repeat(1025)).is_err());
    }

    #[test]
    fn detects_external_file_changes() {
        let directory = tempfile::tempdir().unwrap();

        let path = directory.path().join("test.mp3");

        fs::write(&path, b"original").unwrap();

        let revision = file_revision(&path).unwrap();

        fs::write(&path, b"modified").unwrap();

        assert!(ensure_revision(&path, &revision).is_err());
    }

    #[test]
    fn preserves_backup_contents() {
        let directory = tempfile::tempdir().unwrap();

        let path = directory.path().join("test.mp3");

        let backups = directory.path().join("backups");

        fs::write(&path, b"original").unwrap();

        let revision = file_revision(&path).unwrap();

        let backup = create_backup(1, &path, &backups, &revision).unwrap();

        assert_eq!(fs::read(backup).unwrap(), b"original");
    }
}
