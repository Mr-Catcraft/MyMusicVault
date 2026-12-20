use crate::{
    artwork::ArtworkIndex,
    database::Database,
    models::{PlaybackState, PlayerCommand, RepeatMode, SavedSession, Track},
    mpv::{AudioEvent, Mpv},
    queue::PlaybackQueue,
};

use std::{
    collections::HashSet,
    sync::mpsc::{self, Receiver, Sender},
    thread,
    time::{Duration, Instant},
};

use tauri::{AppHandle, Emitter};

struct Player {
    app: AppHandle,

    engine: Result<Mpv, String>,

    database: Database,

    tracks: Vec<Track>,

    artwork: ArtworkIndex,

    queue: PlaybackQueue,

    state: PlaybackState,

    session: SavedSession,

    restored: bool,

    loaded: bool,
    loading: bool,

    pending_seek: Option<f64>,

    dirty: bool,
}

impl Player {
    fn new(app: AppHandle, database: Database, artwork: ArtworkIndex) -> Self {
        let session = database.load_session().unwrap_or_else(|error| {
            eprintln!("Session error: {error}");

            SavedSession::default()
        });

        let state = PlaybackState {
            volume: session.volume.clamp(0.0, 100.0),

            muted: session.muted,

            repeat: session.repeat,

            shuffle: session.shuffle,

            ..PlaybackState::default()
        };

        let engine = Mpv::new();

        if let Ok(mpv) = &engine {
            let _ = mpv.set_volume(state.volume);

            let _ = mpv.set_muted(state.muted);
        }

        Self {
            app,

            engine,

            database,

            tracks: Vec::new(),

            artwork,

            queue: PlaybackQueue::new(),

            state,

            session,

            restored: false,

            loaded: false,
            loading: false,

            pending_seek: None,

            dirty: false,
        }
    }

    fn audio(&self) -> Result<&Mpv, String> {
        self.engine.as_ref().map_err(Clone::clone)
    }

    fn emit_state(&self) {
        let _ = self.app.emit("player:state", &self.state);
    }

    fn emit_queue(&self) {
        let _ = self.app.emit("player:queue", self.queue.snapshot());
    }

    fn emit_library(&self) {
        let _ = self.app.emit("library:updated", &self.tracks);
    }

    fn emit_collection(&self) {
        match self.database.collection() {
            Ok(collection) => {
                let _ = self.app.emit("collection:updated", collection);
            }

            Err(error) => {
                self.emit_error(&error);
            }
        }
    }

    fn emit_error(&self, error: &str) {
        eprintln!("Player error: {error}");

        let _ = self.app.emit("player:error", error);
    }

    fn available_ids(&self) -> Vec<u64> {
        self.tracks.iter().map(|track| track.id).collect()
    }

    fn contains(&self, id: u64) -> bool {
        self.tracks.iter().any(|track| track.id == id)
    }

    fn save_session(&mut self) {
        if !self.restored {
            return;
        }

        let mut session = SavedSession {
            current_track_id: self.state.current_track.as_ref().map(|track| track.id),

            position: self.state.position.max(0.0),

            volume: self.state.volume,

            muted: self.state.muted,

            shuffle: self.state.shuffle,

            repeat: self.state.repeat,

            ..SavedSession::default()
        };

        self.queue.save_into(&mut session);

        match self.database.save_session(&session) {
            Ok(()) => {
                self.session = session;

                self.dirty = false;
            }

            Err(error) => {
                self.emit_error(&error);
            }
        }
    }

    fn update_library(&mut self, mut tracks: Vec<Track>) -> Result<(), String> {
        self.database.index_tracks(&mut tracks)?;

        {
            let mut index = self
                .artwork
                .write()
                .map_err(|_| "Artwork index unavailable".to_string())?;

            index.clear();

            for track in &tracks {
                index.insert(track.id, track.path.clone());
            }
        }

        self.tracks = tracks;

        let ids = self.available_ids();

        if !self.restored {
            self.queue.restore(&self.session, &ids);

            if let Some(id) = self.session.current_track_id {
                if let Some(track) = self.tracks.iter().find(|track| track.id == id).cloned() {
                    self.state.duration = track.duration;

                    self.state.position = if track.duration > 0.0 {
                        self.session.position.clamp(0.0, track.duration)
                    } else {
                        self.session.position.max(0.0)
                    };

                    self.state.current_track = Some(track);

                    self.state.playing = false;

                    self.queue.set_current(id);
                }
            }

            self.restored = true;
        } else {
            self.queue.update_library(&ids);

            if let Some(current) = self.state.current_track.as_ref() {
                let current_id = current.id;

                if let Some(updated) = self
                    .tracks
                    .iter()
                    .find(|track| track.id == current_id)
                    .cloned()
                {
                    self.state.current_track = Some(updated);
                } else if !self.loaded && !self.loading {
                    self.state.current_track = None;

                    self.state.duration = 0.0;

                    self.state.position = 0.0;
                }
            }
        }

        self.emit_library();

        self.emit_collection();

        self.emit_queue();

        Ok(())
    }

    fn play(&mut self, id: u64, position: f64) -> Result<(), String> {
        let track = self
            .tracks
            .iter()
            .find(|track| track.id == id)
            .cloned()
            .ok_or("Track not found")?;

        if !track.path.is_file() {
            return Err("Audio file no longer exists".into());
        }

        self.audio()?.load(&track.path)?;

        self.queue.set_current(id);

        self.loaded = false;

        self.loading = true;

        self.pending_seek = if position > 0.0 { Some(position) } else { None };

        self.state.position = position.max(0.0);

        self.state.duration = track.duration;

        self.state.current_track = Some(track);

        self.state.playing = true;

        self.dirty = true;

        self.emit_queue();

        Ok(())
    }

    fn play_library(&mut self, id: u64) -> Result<(), String> {
        if !self.contains(id) {
            return Err("Track not found".into());
        }

        self.queue
            .replace(self.available_ids(), id, self.state.shuffle, true);

        self.play(id, 0.0)
    }

    fn play_queue(
        &mut self,
        mut ids: Vec<u64>,
        start_id: u64,
        full_library: bool,
    ) -> Result<(), String> {
        let available: HashSet<u64> = self.tracks.iter().map(|track| track.id).collect();

        ids.retain(|id| available.contains(id));

        if ids.is_empty() || !ids.contains(&start_id) {
            return Err("Invalid playback queue".into());
        }

        let full_library = full_library && ids.iter().copied().collect::<HashSet<_>>() == available;

        self.queue
            .replace(ids, start_id, self.state.shuffle, full_library);

        self.play(start_id, 0.0)
    }

    fn next(&mut self, automatic: bool) -> Result<(), String> {
        let next = self.queue.next(self.state.repeat, automatic);

        if let Some(id) = next {
            return self.play(id, 0.0);
        }

        if automatic {
            self.state.playing = false;

            self.state.position = 0.0;

            self.loaded = false;

            self.loading = false;

            self.pending_seek = None;

            self.dirty = true;
        }

        Ok(())
    }

    fn previous(&mut self) -> Result<(), String> {
        if self.state.position > 3.0 {
            if self.loaded {
                self.audio()?.seek(0.0)?;
            }

            self.state.position = 0.0;

            self.pending_seek = None;

            self.dirty = true;

            return Ok(());
        }

        if let Some(id) = self.queue.previous() {
            self.play(id, 0.0)?;
        }

        Ok(())
    }

    fn toggle(&mut self) -> Result<(), String> {
        if self.loaded || self.loading {
            let paused = self.state.playing;

            self.audio()?.set_paused(paused)?;

            self.state.playing = !paused;

            self.dirty = true;

            return Ok(());
        }

        if let Some(track) = &self.state.current_track {
            let id = track.id;

            if self.queue.contains(id) {
                return self.play(id, self.state.position);
            }
        }

        if let Some(id) = self.queue.first() {
            return self.play(id, 0.0);
        }

        if let Some(id) = self.tracks.first().map(|t| t.id) {
            return self.play_library(id);
        }

        Ok(())
    }

    fn handle(&mut self, command: PlayerCommand) -> Result<(), String> {
        match command {
            PlayerCommand::Play { id } => {
                self.play_library(id)?;
            }

            PlayerCommand::PlayQueue {
                ids,
                start_id,
                full_library,
            } => {
                self.play_queue(ids, start_id, full_library)?;
            }

            PlayerCommand::PlayQueueTrack { id } => {
                if self.queue.contains(id) {
                    self.play(id, 0.0)?;
                }
            }

            PlayerCommand::Toggle => {
                self.toggle()?;
            }

            PlayerCommand::Next => {
                self.next(false)?;
            }

            PlayerCommand::Previous => {
                self.previous()?;
            }

            PlayerCommand::Seek { position } => {
                if position.is_finite() && self.state.current_track.is_some() {
                    let position = position.clamp(0.0, self.state.duration.max(0.0));

                    if self.loaded {
                        self.audio()?.seek(position)?;
                    } else {
                        self.pending_seek = Some(position);
                    }

                    self.state.position = position;

                    self.dirty = true;
                }
            }

            PlayerCommand::Volume { volume } => {
                if volume.is_finite() {
                    let volume = volume.clamp(0.0, 100.0);

                    self.audio()?.set_volume(volume)?;

                    self.state.volume = volume;

                    if self.state.muted && volume > 0.0 {
                        self.audio()?.set_muted(false)?;

                        self.state.muted = false;
                    }

                    self.dirty = true;
                }
            }

            PlayerCommand::ToggleMute => {
                let muted = !self.state.muted;

                self.audio()?.set_muted(muted)?;

                self.state.muted = muted;

                self.dirty = true;
            }

            PlayerCommand::ToggleShuffle => {
                self.state.shuffle = !self.state.shuffle;

                self.queue.set_shuffle(self.state.shuffle);

                self.emit_queue();

                self.dirty = true;
            }

            PlayerCommand::ToggleRepeat => {
                self.state.repeat = match self.state.repeat {
                    RepeatMode::Off => RepeatMode::All,

                    RepeatMode::All => RepeatMode::One,

                    RepeatMode::One => RepeatMode::Off,
                };

                self.dirty = true;
            }

            PlayerCommand::ToggleFavorite { id } => {
                if self.contains(id) {
                    self.database.toggle_favorite(id)?;

                    self.emit_collection();
                }
            }

            PlayerCommand::CreatePlaylist { name } => {
                self.database.create_playlist(&name)?;

                self.emit_collection();
            }

            PlayerCommand::RenamePlaylist { id, name } => {
                self.database.rename_playlist(id, &name)?;

                self.emit_collection();
            }

            PlayerCommand::DeletePlaylist { id } => {
                self.database.delete_playlist(id)?;

                self.emit_collection();
            }

            PlayerCommand::AddToPlaylist {
                playlist_id,
                track_id,
            } => {
                if !self.contains(track_id) {
                    return Err("Track not found".into());
                }

                self.database.add_to_playlist(playlist_id, track_id)?;

                self.emit_collection();
            }

            PlayerCommand::RemoveFromPlaylist {
                playlist_id,
                track_id,
            } => {
                self.database.remove_from_playlist(playlist_id, track_id)?;

                self.emit_collection();
            }

            PlayerCommand::ClearHistory => {
                self.database.clear_history()?;

                self.emit_collection();
            }

            PlayerCommand::LibraryUpdated(tracks) => {
                self.update_library(tracks)?;
            }

            PlayerCommand::Sync => {
                self.emit_library();

                self.emit_queue();

                self.emit_collection();

                if let Err(error) = &self.engine {
                    self.emit_error(error);
                }
            }

            PlayerCommand::Flush(sender) => {
                if self.loaded {
                    self.update_progress();
                }

                self.save_session();

                let _ = sender.send(());
            }
        }

        Ok(())
    }

    fn process_events(&mut self) {
        loop {
            let event = match &self.engine {
                Ok(engine) => engine.poll_event(),

                Err(_) => None,
            };

            match event {
                Some(AudioEvent::Loaded) => {
                    self.loaded = true;

                    self.loading = false;

                    if let Ok(engine) = &self.engine {
                        self.state.duration = engine.duration().unwrap_or(self.state.duration);
                    }

                    if let Some(position) = self.pending_seek.take() {
                        let position = if self.state.duration > 0.0 {
                            position.clamp(0.0, self.state.duration)
                        } else {
                            position.max(0.0)
                        };

                        if let Ok(engine) = &self.engine {
                            if let Err(error) = engine.seek(position) {
                                self.emit_error(&error);
                            }
                        }
                    }

                    if let Some(track) = &self.state.current_track {
                        if let Err(error) = self.database.add_history(track.id) {
                            self.emit_error(&error);
                        }

                        self.emit_collection();
                    }

                    self.emit_state();
                }

                Some(AudioEvent::Finished) => {
                    if !self.loaded {
                        continue;
                    }

                    self.loaded = false;

                    self.loading = false;

                    self.state.playing = false;

                    if let Err(error) = self.next(true) {
                        self.emit_error(&error);
                    }

                    self.emit_state();
                }

                Some(AudioEvent::Error(code)) => {
                    self.loaded = false;

                    self.loading = false;

                    self.pending_seek = None;

                    self.state.playing = false;

                    self.emit_error(&format!("Cannot play audio file (mpv: {code})"));

                    self.emit_state();
                }

                None => break,
            }
        }
    }

    fn update_progress(&mut self) {
        if !self.loaded {
            return;
        }

        if let Ok(engine) = &self.engine {
            if let Some(position) = engine.position() {
                self.state.position = position;
            }

            if let Some(duration) = engine.duration() {
                self.state.duration = duration;
            }

            if let Some(paused) = engine.paused() {
                self.state.playing = !paused;
            }
        }

        self.dirty = true;

        self.emit_state();
    }

    fn run(&mut self, receiver: Receiver<PlayerCommand>) {
        let mut last_progress = Instant::now();

        let mut last_save = Instant::now();

        loop {
            let timeout = if self.state.playing || self.loading {
                Duration::from_millis(50)
            } else {
                Duration::from_millis(250)
            };

            match receiver.recv_timeout(timeout) {
                Ok(command) => {
                    self.process_events();

                    let immediate = matches!(
                        &command,
                        PlayerCommand::Toggle
                            | PlayerCommand::ToggleMute
                            | PlayerCommand::ToggleShuffle
                            | PlayerCommand::ToggleRepeat
                            | PlayerCommand::Seek { .. }
                            | PlayerCommand::Play { .. }
                            | PlayerCommand::PlayQueue { .. }
                            | PlayerCommand::PlayQueueTrack { .. }
                            | PlayerCommand::Next
                            | PlayerCommand::Previous
                    );

                    if let Err(error) = self.handle(command) {
                        self.emit_error(&error);
                    }

                    if immediate && self.dirty {
                        self.save_session();

                        last_save = Instant::now();
                    }

                    self.emit_state();
                }

                Err(mpsc::RecvTimeoutError::Timeout) => {}

                Err(mpsc::RecvTimeoutError::Disconnected) => {
                    self.save_session();

                    break;
                }
            }

            self.process_events();

            if self.state.playing && last_progress.elapsed() >= Duration::from_millis(200) {
                self.update_progress();

                last_progress = Instant::now();
            }

            if self.dirty && last_save.elapsed() >= Duration::from_secs(3) {
                self.save_session();

                last_save = Instant::now();
            }
        }
    }
}

pub fn start_player(
    app: AppHandle,
    database: Database,
    artwork: ArtworkIndex,
) -> Sender<PlayerCommand> {
    let (sender, receiver) = mpsc::channel();

    thread::spawn(move || {
        let mut player = Player::new(app, database, artwork);

        player.run(receiver);
    });

    sender
}
