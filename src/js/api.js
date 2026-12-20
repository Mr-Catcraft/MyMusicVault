const { invoke } = window.__TAURI__.core;

const { listen } = window.__TAURI__.event;

const { getCurrentWindow } = window.__TAURI__.window;

function control(action, parameters = {}) {
    return invoke("player_control", {
        request: {
            action,
            ...parameters
        }
    });
}

function subscribe(event, callback) {
    return listen(event, message => {
        callback(message.payload);
    });
}

export const api = {
    player: {
        play: id => control("play", {
            id
        }),

        playQueue: (
            ids,
            startId,
            fullLibrary = false
        ) => control("play_queue", {
            ids,

            start_id: startId,

            full_library: fullLibrary
        }),

        playQueueTrack: id => {
            return control("play_queue_track", {
                id
            });
        },

        toggle: () => control("toggle"),

        next: () => control("next"),

        previous: () => control("previous"),

        seek: position => control("seek", {
            position
        }),

        volume: volume => control("volume", {
            volume
        }),

        mute: () => control("toggle_mute"),

        shuffle: () => control("toggle_shuffle"),

        repeat: () => control("toggle_repeat"),

        sync: () => control("sync")
    },

    favorites: {
        toggle: id => {
            return control("toggle_favorite", {
                id
            });
        }
    },

    playlists: {
        create: name => {
            return control("create_playlist", {
                name
            });
        },

        rename: (id, name) => {
            return control("rename_playlist", {
                id,
                name
            });
        },

        delete: id => {
            return control("delete_playlist", {
                id
            });
        },

        add: (playlistId, trackId) => {
            return control("add_to_playlist", {
                playlist_id: playlistId,

                track_id: trackId
            });
        },

        remove: (playlistId, trackId) => {
            return control("remove_from_playlist", {
                playlist_id: playlistId,

                track_id: trackId
            });
        }
    },

    history: {
        clear: () => control("clear_history")
    },

    artwork: {
        get: (id, large = false) => {
            return invoke("get_artwork", {
                id,
                large
            });
        }
    },

    library: {
        refresh: () => invoke("refresh_library"),

        directory: () => invoke("get_music_directory"),

        openFolder: () => invoke("open_music_directory")
    },

    events: {
        player: callback => {
            return subscribe(
                "player:state",
                callback
            );
        },

        library: callback => {
            return subscribe(
                "library:updated",
                callback
            );
        },

        queue: callback => {
            return subscribe(
                "player:queue",
                callback
            );
        },

        collection: callback => {
            return subscribe(
                "collection:updated",
                callback
            );
        },

        error: callback => {
            return subscribe(
                "player:error",
                callback
            );
        }
    },

    window: getCurrentWindow()
};
