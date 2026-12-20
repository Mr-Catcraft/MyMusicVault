mod artwork;
mod database;
mod library;
mod models;
mod mpv;
mod player;
mod queue;

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{
    mpsc::{self, Sender},
    Arc, RwLock,
};
use std::time::Duration;

use tauri::{Manager, State, WindowEvent};

use artwork::{ArtworkIndex, ArtworkService};
use database::Database;
use models::PlayerCommand;

struct AppState {
    player: Sender<PlayerCommand>,
    refresh: Sender<()>,
    directory: PathBuf,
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

            let database_path = app_data_directory.join("library.db");
            let database = Database::open(&database_path).map_err(std::io::Error::other)?;
            let artwork_index: ArtworkIndex = Arc::new(RwLock::new(HashMap::new()));
            let artwork_service = ArtworkService {
                index: artwork_index.clone(),
                directory: artwork_directory,
            };

            app.manage(artwork_service);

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
            get_artwork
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
