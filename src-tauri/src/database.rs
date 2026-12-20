use crate::models::{CollectionState, Playlist, SavedSession, Track};

use rusqlite::{params, Connection, OptionalExtension};

use std::{fs, path::Path, time::Duration};

pub struct Database {
    connection: Connection,
}

impl Database {
    pub fn open(directory: &Path) -> Result<Self, String> {
        fs::create_dir_all(directory).map_err(|error| error.to_string())?;

        let connection =
            Connection::open(directory.join("library.db")).map_err(|error| error.to_string())?;

        connection
            .busy_timeout(Duration::from_secs(5))
            .map_err(|error| error.to_string())?;

        connection
            .execute_batch(
                "
                PRAGMA journal_mode = WAL;
                PRAGMA synchronous = NORMAL;
                PRAGMA foreign_keys = ON;

                CREATE TABLE IF NOT EXISTS tracks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,

                    path BLOB NOT NULL UNIQUE,

                    title TEXT NOT NULL,
                    artist TEXT NOT NULL,
                    album TEXT NOT NULL,
                    filename TEXT NOT NULL,

                    format TEXT NOT NULL,

                    duration REAL NOT NULL,
                    bitrate INTEGER NOT NULL,

                    added_at INTEGER NOT NULL
                        DEFAULT (unixepoch())
                );

                CREATE TABLE IF NOT EXISTS favorites (
                    track_id INTEGER PRIMARY KEY,

                    added_at INTEGER NOT NULL
                        DEFAULT (unixepoch()),

                    FOREIGN KEY(track_id)
                        REFERENCES tracks(id)
                        ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,

                    value TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS playlists (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,

                    name TEXT NOT NULL,

                    created_at INTEGER NOT NULL
                        DEFAULT (unixepoch())
                );

                CREATE TABLE IF NOT EXISTS playlist_tracks (
                    playlist_id INTEGER NOT NULL,

                    track_id INTEGER NOT NULL,

                    position INTEGER NOT NULL,

                    PRIMARY KEY(
                        playlist_id,
                        track_id
                    ),

                    FOREIGN KEY(playlist_id)
                        REFERENCES playlists(id)
                        ON DELETE CASCADE,

                    FOREIGN KEY(track_id)
                        REFERENCES tracks(id)
                        ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS listening_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,

                    track_id INTEGER NOT NULL,

                    played_at INTEGER NOT NULL
                        DEFAULT (unixepoch()),

                    FOREIGN KEY(track_id)
                        REFERENCES tracks(id)
                        ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS
                    idx_tracks_title
                    ON tracks(title);

                CREATE INDEX IF NOT EXISTS
                    idx_tracks_album
                    ON tracks(album);

                CREATE INDEX IF NOT EXISTS
                    idx_tracks_artist
                    ON tracks(artist);

                CREATE INDEX IF NOT EXISTS
                    idx_history_track
                    ON listening_history(track_id);

                CREATE INDEX IF NOT EXISTS
                    idx_playlist_position
                    ON playlist_tracks(
                        playlist_id,
                        position
                    );

                PRAGMA user_version = 2;
                ",
            )
            .map_err(|error| error.to_string())?;

        Ok(Self { connection })
    }

    pub fn index_tracks(&mut self, tracks: &mut [Track]) -> Result<(), String> {
        let transaction = self
            .connection
            .transaction()
            .map_err(|error| error.to_string())?;

        {
            let mut statement = transaction
                .prepare_cached(
                    "
                    INSERT INTO tracks (
                        path,
                        title,
                        artist,
                        album,
                        filename,
                        format,
                        duration,
                        bitrate
                    )
                    VALUES (
                        ?1, ?2, ?3, ?4,
                        ?5, ?6, ?7, ?8
                    )

                    ON CONFLICT(path)
                    DO UPDATE SET

                        title = excluded.title,
                        artist = excluded.artist,
                        album = excluded.album,
                        filename = excluded.filename,

                        format = excluded.format,
                        duration = excluded.duration,
                        bitrate = excluded.bitrate

                    RETURNING id
                    ",
                )
                .map_err(|error| error.to_string())?;

            for track in tracks {
                let path = track.path.as_os_str().as_encoded_bytes();

                let id: i64 = statement
                    .query_row(
                        params![
                            path,
                            &track.title,
                            &track.artist,
                            &track.album,
                            &track.filename,
                            &track.format,
                            track.duration,
                            track.bitrate
                        ],
                        |row| row.get(0),
                    )
                    .map_err(|error| error.to_string())?;

                track.id = id as u64;
            }
        }

        transaction.commit().map_err(|error| error.to_string())?;

        Ok(())
    }

    fn query_ids(&self, sql: &str) -> Result<Vec<u64>, String> {
        let mut statement = self
            .connection
            .prepare(sql)
            .map_err(|error| error.to_string())?;

        let rows = statement
            .query_map([], |row| row.get::<_, i64>(0))
            .map_err(|error| error.to_string())?;

        let mut ids = Vec::new();

        for row in rows {
            ids.push(row.map_err(|error| error.to_string())? as u64);
        }

        Ok(ids)
    }

    pub fn collection(&self) -> Result<CollectionState, String> {
        let favorites = self.query_ids(
            "
            SELECT track_id
            FROM favorites

            ORDER BY added_at DESC, track_id DESC
            ",
        )?;

        let history = self.query_ids(
            "
            SELECT track_id
            FROM listening_history

            GROUP BY track_id

            ORDER BY MAX(id) DESC

            LIMIT 500
            ",
        )?;

        let recently_added = self.query_ids(
            "
            SELECT id
            FROM tracks

            ORDER BY added_at DESC, id DESC
            ",
        )?;

        Ok(CollectionState {
            favorites,

            history,

            recently_added,

            playlists: self.playlists()?,
        })
    }

    pub fn toggle_favorite(&self, track_id: u64) -> Result<(), String> {
        let removed = self
            .connection
            .execute(
                "
                DELETE FROM favorites

                WHERE track_id = ?1
                ",
                params![track_id as i64],
            )
            .map_err(|error| error.to_string())?;

        if removed == 0 {
            self.connection
                .execute(
                    "
                    INSERT INTO favorites (
                        track_id
                    )

                    VALUES (?1)
                    ",
                    params![track_id as i64],
                )
                .map_err(|error| error.to_string())?;
        }

        Ok(())
    }

    pub fn add_history(&self, track_id: u64) -> Result<(), String> {
        self.connection
            .execute(
                "
                INSERT INTO listening_history (
                    track_id
                )

                VALUES (?1)
                ",
                params![track_id as i64],
            )
            .map_err(|error| error.to_string())?;

        self.connection
            .execute(
                "
                DELETE FROM listening_history

                WHERE id <= (
                    SELECT MAX(id) - 10000
                    FROM listening_history
                )
                ",
                [],
            )
            .map_err(|error| error.to_string())?;

        Ok(())
    }

    pub fn clear_history(&self) -> Result<(), String> {
        self.connection
            .execute("DELETE FROM listening_history", [])
            .map_err(|error| error.to_string())?;

        Ok(())
    }

    fn validate_playlist_name(name: &str) -> Result<String, String> {
        let name = name.trim();

        if name.is_empty() {
            return Err("Playlist name cannot be empty".into());
        }

        if name.chars().count() > 100 {
            return Err("Playlist name is too long".into());
        }

        Ok(name.to_owned())
    }

    pub fn create_playlist(&self, name: &str) -> Result<(), String> {
        let name = Self::validate_playlist_name(name)?;

        self.connection
            .execute(
                "
                INSERT INTO playlists (
                    name
                )

                VALUES (?1)
                ",
                params![name],
            )
            .map_err(|error| error.to_string())?;

        Ok(())
    }

    pub fn rename_playlist(&self, id: u64, name: &str) -> Result<(), String> {
        let name = Self::validate_playlist_name(name)?;

        self.connection
            .execute(
                "
                UPDATE playlists

                SET name = ?1

                WHERE id = ?2
                ",
                params![name, id as i64],
            )
            .map_err(|error| error.to_string())?;

        Ok(())
    }

    pub fn delete_playlist(&self, id: u64) -> Result<(), String> {
        self.connection
            .execute(
                "
                DELETE FROM playlists

                WHERE id = ?1
                ",
                params![id as i64],
            )
            .map_err(|error| error.to_string())?;

        Ok(())
    }

    pub fn add_to_playlist(&self, playlist_id: u64, track_id: u64) -> Result<(), String> {
        self.connection
            .execute(
                "
                INSERT OR IGNORE INTO playlist_tracks (
                    playlist_id,
                    track_id,
                    position
                )

                VALUES (
                    ?1,
                    ?2,

                    COALESCE(
                        (
                            SELECT MAX(position) + 1

                            FROM playlist_tracks

                            WHERE playlist_id = ?1
                        ),

                        0
                    )
                )
                ",
                params![playlist_id as i64, track_id as i64],
            )
            .map_err(|error| error.to_string())?;

        Ok(())
    }

    pub fn remove_from_playlist(&self, playlist_id: u64, track_id: u64) -> Result<(), String> {
        self.connection
            .execute(
                "
                DELETE FROM playlist_tracks

                WHERE playlist_id = ?1

                AND track_id = ?2
                ",
                params![playlist_id as i64, track_id as i64],
            )
            .map_err(|error| error.to_string())?;

        Ok(())
    }

    fn playlists(&self) -> Result<Vec<Playlist>, String> {
        let mut statement = self
            .connection
            .prepare(
                "
                SELECT id, name

                FROM playlists

                ORDER BY id ASC
                ",
            )
            .map_err(|error| error.to_string())?;

        let rows = statement
            .query_map([], |row| {
                Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?))
            })
            .map_err(|error| error.to_string())?;

        let mut result = Vec::new();

        for row in rows {
            let (id, name) = row.map_err(|error| error.to_string())?;

            let mut track_statement = self
                .connection
                .prepare(
                    "
                    SELECT track_id

                    FROM playlist_tracks

                    WHERE playlist_id = ?1

                    ORDER BY position ASC
                    ",
                )
                .map_err(|error| error.to_string())?;

            let track_rows = track_statement
                .query_map(params![id], |row| row.get::<_, i64>(0))
                .map_err(|error| error.to_string())?;

            let mut tracks = Vec::new();

            for track in track_rows {
                tracks.push(track.map_err(|error| error.to_string())? as u64);
            }

            result.push(Playlist {
                id: id as u64,
                name,
                tracks,
            });
        }

        Ok(result)
    }

    pub fn load_session(&self) -> Result<SavedSession, String> {
        let saved: Option<String> = self
            .connection
            .query_row(
                "
                SELECT value

                FROM settings

                WHERE key = 'session'
                ",
                [],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| error.to_string())?;

        match saved {
            Some(value) => serde_json::from_str(&value).map_err(|error| error.to_string()),

            None => Ok(SavedSession::default()),
        }
    }

    pub fn save_session(&self, session: &SavedSession) -> Result<(), String> {
        let value = serde_json::to_string(session).map_err(|error| error.to_string())?;

        self.connection
            .execute(
                "
                INSERT INTO settings (
                    key,
                    value
                )

                VALUES (
                    'session',
                    ?1
                )

                ON CONFLICT(key)

                DO UPDATE SET
                    value = excluded.value
                ",
                params![value],
            )
            .map_err(|error| error.to_string())?;

        Ok(())
    }
}
