const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;
const { getCurrentWindow } = window.__TAURI__.window;

function control(action, parameters = {}) {
  return invoke("player_control", { request: { action, ...parameters } });
}

export const api = {
  player: {
    play: (id) => control("play", { id }),
    playQueue: (ids, startId, fullLibrary = false) =>
      control("play_queue", { ids, start_id: startId, full_library: fullLibrary }),
    playQueueTrack: (id) => control("play_queue_track", { id }),
    toggle: () => control("toggle"),
    next: () => control("next"),
    previous: () => control("previous"),
    seek: (position) => control("seek", { position }),
    volume: (volume) => control("volume", { volume }),
    mute: () => control("toggle_mute"),
    shuffle: () => control("toggle_shuffle"),
    repeat: () => control("toggle_repeat"),
    sync: () => control("sync"),
  },
  favorites: {
    toggle: (id) => control("toggle_favorite", { id }),
  },
  playlists: {
    create: (name) => control("create_playlist", { name }),
    rename: (id, name) => control("rename_playlist", { id, name }),
    delete: (id) => control("delete_playlist", { id }),
    add: (playlistId, trackId) =>
      control("add_to_playlist", { playlist_id: playlistId, track_id: trackId }),
    remove: (playlistId, trackId) =>
      control("remove_from_playlist", { playlist_id: playlistId, track_id: trackId }),
  },
  history: {
    clear: () => control("clear_history"),
  },
  artwork: {
    get: (id, large = false) => invoke("get_artwork", { id, large }),
  },
  library: {
    refresh: () => invoke("refresh_library"),
    directory: () => invoke("get_music_directory"),
    openFolder: () => invoke("open_music_directory"),
  },
  metadata: {
    read: (id) => invoke("read_track_metadata", { id }),
    write: (request) => invoke("write_track_metadata", { request }),
    openBackups: () => invoke("open_metadata_backups"),
  },
  events: {
    player: (callback) => listen("player:state", (event) => callback(event.payload)),
    library: (callback) => listen("library:updated", (event) => callback(event.payload)),
    queue: (callback) => listen("player:queue", (event) => callback(event.payload)),
    collection: (callback) => listen("collection:updated", (event) => callback(event.payload)),
    error: (callback) => listen("player:error", (event) => callback(event.payload)),
  },
  window: {
    minimize: () => getCurrentWindow().minimize(),
    toggleMaximize: () => getCurrentWindow().toggleMaximize(),
    close: () => getCurrentWindow().close(),
  },
};
