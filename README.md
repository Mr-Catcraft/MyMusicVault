# MyMusicVault

Offline-first local music player for Linux and Windows, built with Tauri 2 and a framework-free HTML/CSS/JS frontend.

[![License: GPL-3.0-or-later](https://img.shields.io/badge/License-GPL--3.0--or--later-blue.svg)](https://www.gnu.org/licenses/gpl-3.0.txt)
![Version](https://img.shields.io/badge/Version-2.1.0-2ea44f)
![Platform](https://img.shields.io/badge/Platform-Linux%20%7C%20Windows-lightgrey)

## What It Is

MyMusicVault plays music from your local library without accounts, ads, telemetry, or a required internet connection. The interface is built around a vinyl-inspired identity with 14 built-in themes, English and Russian localization, and a Metadata Studio for editing track tags.

## Features

- Local library scanner for the standard `Music` folder, recursive, with live refresh.
- MP3, FLAC, WAV, OGG, Opus, AAC, M4A, and other formats supported by libmpv.
- Playback controls: play/pause, next/previous, seek, volume/mute, shuffle, repeat one/all.
- Player marquee for long track titles and artists while playback is active.
- Favorites, custom playlists, queue, history, albums, and artists.
- Embedded and sidecar artwork, lazy-loaded in views.
- Metadata Studio: read and safely write title, artist, and album tags for MP3, FLAC, OGG, OGA, and Opus, with automatic backups.
- 14 themes, including Vault, Catppuccin, Tokyo Night, Nord, Dracula, Gruvbox, Rosé Pine, and AMOLED.
- English and Russian UI, English by default, with a language switch on the home page and in Settings.
- Sidebar customization with 11 hideable entries; Settings always remains visible.
- Session restoration: last track, position, volume, shuffle, repeat, queue, theme, language, view, and window state.
- System tray, background playback, multimedia keys, and Linux MPRIS integration.

## Usage

1. Put audio files into your standard `Music` folder or use **Open folder** in the sidebar.
2. Press **Refresh** if the library did not update automatically.
3. Use the player bar for playback and the **tag** button next to the favorite button to open Metadata Studio.

MyMusicVault never physically deletes music files.

## Configuration

The library location is the operating system's standard `Music` directory:

- Linux: `~/Music`
- Windows: `%USERPROFILE%\Music`

On Windows, place `libmpv-2.dll` next to the built executable. On Linux, install `libmpv` through your distribution package manager.

## Compatibility

- Linux and Windows.
- Tauri 2 backend with a vanilla HTML/CSS/JS frontend: no npm, bundler, framework, or CDN.
- License: GPL-3.0-or-later.

## Technologies

- Rust, Tauri 2
- libmpv
- SQLite via `rusqlite`
- Lofty for tag reading and writing
- Vanilla HTML, CSS, and JavaScript

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
