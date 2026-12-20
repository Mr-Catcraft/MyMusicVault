use serde::{Deserialize, Serialize};

use std::{path::PathBuf, sync::mpsc::Sender};

#[derive(Debug, Clone, Serialize)]
pub struct Track {
    pub id: u64,

    pub title: String,
    pub artist: String,
    pub album: String,

    pub filename: String,
    pub format: String,

    pub duration: f64,
    pub bitrate: u32,

    #[serde(skip)]
    pub path: PathBuf,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum RepeatMode {
    #[default]
    Off,

    All,
    One,
}

#[derive(Debug, Clone, Serialize)]
pub struct PlaybackState {
    pub current_track: Option<Track>,

    pub playing: bool,

    pub position: f64,
    pub duration: f64,

    pub volume: f64,
    pub muted: bool,

    pub shuffle: bool,

    pub repeat: RepeatMode,
}

impl Default for PlaybackState {
    fn default() -> Self {
        Self {
            current_track: None,

            playing: false,

            position: 0.0,
            duration: 0.0,

            volume: 70.0,
            muted: false,

            shuffle: false,

            repeat: RepeatMode::Off,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct SavedSession {
    pub current_track_id: Option<u64>,

    pub position: f64,

    pub volume: f64,
    pub muted: bool,

    pub shuffle: bool,
    pub repeat: RepeatMode,

    pub queue: Vec<u64>,
    pub original_queue: Vec<u64>,

    pub full_library_queue: bool,
}

impl Default for SavedSession {
    fn default() -> Self {
        Self {
            current_track_id: None,

            position: 0.0,

            volume: 70.0,
            muted: false,

            shuffle: false,
            repeat: RepeatMode::Off,

            queue: Vec::new(),
            original_queue: Vec::new(),

            full_library_queue: true,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct QueueState {
    pub tracks: Vec<u64>,
    pub current_index: Option<usize>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Playlist {
    pub id: u64,
    pub name: String,
    pub tracks: Vec<u64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CollectionState {
    pub favorites: Vec<u64>,

    pub playlists: Vec<Playlist>,

    pub history: Vec<u64>,

    pub recently_added: Vec<u64>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "action", rename_all = "snake_case")]
pub enum PlayerCommand {
    Play {
        id: u64,
    },

    PlayQueue {
        ids: Vec<u64>,
        start_id: u64,
        #[serde(default)]
        full_library: bool,
    },

    PlayQueueTrack {
        id: u64,
    },

    Toggle,

    Next,
    Previous,

    Seek {
        position: f64,
    },

    Volume {
        volume: f64,
    },

    ToggleMute,
    ToggleShuffle,
    ToggleRepeat,

    ToggleFavorite {
        id: u64,
    },

    CreatePlaylist {
        name: String,
    },

    RenamePlaylist {
        id: u64,
        name: String,
    },

    DeletePlaylist {
        id: u64,
    },

    AddToPlaylist {
        playlist_id: u64,
        track_id: u64,
    },

    RemoveFromPlaylist {
        playlist_id: u64,
        track_id: u64,
    },

    ClearHistory,

    Sync,

    #[serde(skip)]
    LibraryUpdated(Vec<Track>),

    #[serde(skip)]
    Flush(Sender<()>),
}
