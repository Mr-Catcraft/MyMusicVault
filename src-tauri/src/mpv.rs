use libloading::Library;

use std::{
    ffi::{c_char, c_double, c_int, c_void, CString},
    path::Path,
    ptr,
};

const MPV_FORMAT_FLAG: c_int = 3;
const MPV_FORMAT_DOUBLE: c_int = 5;

const MPV_EVENT_NONE: c_int = 0;
const MPV_EVENT_END_FILE: c_int = 7;
const MPV_EVENT_FILE_LOADED: c_int = 8;

const MPV_END_FILE_REASON_EOF: c_int = 0;
const MPV_END_FILE_REASON_ERROR: c_int = 4;

type Handle = *mut c_void;
type CreateFn = unsafe extern "C" fn() -> Handle;
type InitializeFn = unsafe extern "C" fn(Handle) -> c_int;
type DestroyFn = unsafe extern "C" fn(Handle);
type CommandFn = unsafe extern "C" fn(Handle, *const *const c_char) -> c_int;
type SetOptionFn = unsafe extern "C" fn(Handle, *const c_char, *const c_char) -> c_int;
type SetPropertyFn = unsafe extern "C" fn(Handle, *const c_char, *const c_char) -> c_int;
type GetPropertyFn = unsafe extern "C" fn(Handle, *const c_char, c_int, *mut c_void) -> c_int;
type WaitEventFn = unsafe extern "C" fn(Handle, c_double) -> *const MpvEvent;

#[repr(C)]
struct MpvEvent {
    event_id: c_int,
    error: c_int,
    reply_userdata: u64,
    data: *mut c_void,
}

#[repr(C)]
struct EndFilePrefix {
    reason: c_int,
    error: c_int,
}

pub enum AudioEvent {
    Loaded,
    Finished,
    Error(i32),
}

pub struct Mpv {
    handle: Handle,

    destroy: DestroyFn,
    command: CommandFn,
    set_property: SetPropertyFn,
    get_property: GetPropertyFn,
    wait_event: WaitEventFn,

    _library: Library,
}

impl Mpv {
    pub fn new() -> Result<Self, String> {
        let library = load_library()?;

        unsafe {
            let create: CreateFn = load_symbol(&library, b"mpv_create\0")?;

            let initialize: InitializeFn = load_symbol(&library, b"mpv_initialize\0")?;

            let destroy: DestroyFn = load_symbol(&library, b"mpv_terminate_destroy\0")?;

            let command: CommandFn = load_symbol(&library, b"mpv_command\0")?;

            let set_option: SetOptionFn = load_symbol(&library, b"mpv_set_option_string\0")?;

            let set_property: SetPropertyFn = load_symbol(&library, b"mpv_set_property_string\0")?;

            let get_property: GetPropertyFn = load_symbol(&library, b"mpv_get_property\0")?;

            let wait_event: WaitEventFn = load_symbol(&library, b"mpv_wait_event\0")?;

            let handle = create();

            if handle.is_null() {
                return Err("mpv_create failed".into());
            }

            let instance = Self {
                handle,
                destroy,
                command,
                set_property,
                get_property,
                wait_event,
                _library: library,
            };

            let options = [
                ("config", "no"),
                ("terminal", "no"),
                ("video", "no"),
                ("audio-display", "no"),
                ("idle", "yes"),
                ("keep-open", "no"),
                ("load-scripts", "no"),
                ("ytdl", "no"),
                ("audio-file-auto", "no"),
                ("sub-auto", "no"),
            ];

            for (name, value) in options {
                let key = CString::new(name).unwrap();
                let value = CString::new(value).unwrap();

                let result = set_option(handle, key.as_ptr(), value.as_ptr());

                if result < 0 {
                    return Err(format!("Failed to set mpv option: {name} ({result})"));
                }
            }

            let result = initialize(handle);

            if result < 0 {
                return Err(format!("mpv_initialize failed: {result}"));
            }

            Ok(instance)
        }
    }

    fn execute(&self, args: &[&str]) -> Result<(), String> {
        let strings = args
            .iter()
            .map(|value| CString::new(*value))
            .collect::<Result<Vec<_>, _>>()
            .map_err(|error| error.to_string())?;

        let mut pointers: Vec<*const c_char> = strings.iter().map(|value| value.as_ptr()).collect();

        pointers.push(ptr::null());

        let result = unsafe { (self.command)(self.handle, pointers.as_ptr()) };

        if result < 0 {
            return Err(format!("mpv command failed: {result}"));
        }

        Ok(())
    }

    fn set(&self, name: &str, value: &str) -> Result<(), String> {
        let key = CString::new(name).map_err(|error| error.to_string())?;

        let value = CString::new(value).map_err(|error| error.to_string())?;

        let result = unsafe { (self.set_property)(self.handle, key.as_ptr(), value.as_ptr()) };

        if result < 0 {
            return Err(format!("Cannot set {name}: {result}"));
        }

        Ok(())
    }

    fn number(&self, name: &str) -> Option<f64> {
        let key = CString::new(name).ok()?;

        let mut value = 0.0_f64;

        let result = unsafe {
            (self.get_property)(
                self.handle,
                key.as_ptr(),
                MPV_FORMAT_DOUBLE,
                (&mut value as *mut f64).cast(),
            )
        };

        if result >= 0 && value.is_finite() {
            Some(value)
        } else {
            None
        }
    }

    fn flag(&self, name: &str) -> Option<bool> {
        let key = CString::new(name).ok()?;

        let mut value: c_int = 0;

        let result = unsafe {
            (self.get_property)(
                self.handle,
                key.as_ptr(),
                MPV_FORMAT_FLAG,
                (&mut value as *mut c_int).cast(),
            )
        };

        (result >= 0).then_some(value != 0)
    }

    pub fn load(&self, path: &Path) -> Result<(), String> {
        let path = path.to_str().ok_or("The file path is not valid UTF-8")?;

        self.execute(&["loadfile", path, "replace"])?;

        self.set_paused(false)
    }

    pub fn set_paused(&self, paused: bool) -> Result<(), String> {
        self.set("pause", if paused { "yes" } else { "no" })
    }

    pub fn paused(&self) -> Option<bool> {
        self.flag("pause")
    }

    pub fn set_volume(&self, volume: f64) -> Result<(), String> {
        self.set("volume", &volume.clamp(0.0, 100.0).to_string())
    }

    pub fn set_muted(&self, muted: bool) -> Result<(), String> {
        self.set("mute", if muted { "yes" } else { "no" })
    }

    pub fn seek(&self, position: f64) -> Result<(), String> {
        self.execute(&["seek", &position.max(0.0).to_string(), "absolute+exact"])
    }

    pub fn position(&self) -> Option<f64> {
        self.number("time-pos")
    }

    pub fn duration(&self) -> Option<f64> {
        self.number("duration")
    }

    pub fn poll_event(&self) -> Option<AudioEvent> {
        unsafe {
            loop {
                let event = (self.wait_event)(self.handle, 0.0);

                if event.is_null() {
                    return None;
                }

                let event = &*event;

                match event.event_id {
                    MPV_EVENT_NONE => return None,

                    MPV_EVENT_FILE_LOADED => {
                        return Some(AudioEvent::Loaded);
                    }

                    MPV_EVENT_END_FILE => {
                        if event.data.is_null() {
                            continue;
                        }

                        let data = &*(event.data as *const EndFilePrefix);

                        match data.reason {
                            MPV_END_FILE_REASON_EOF => {
                                return Some(AudioEvent::Finished);
                            }

                            MPV_END_FILE_REASON_ERROR => {
                                return Some(AudioEvent::Error(data.error));
                            }

                            _ => continue,
                        }
                    }

                    _ => continue,
                }
            }
        }
    }
}

impl Drop for Mpv {
    fn drop(&mut self) {
        unsafe {
            (self.destroy)(self.handle);
        }
    }
}

unsafe fn load_symbol<T: Copy>(library: &Library, name: &[u8]) -> Result<T, String> {
    library
        .get::<T>(name)
        .map(|symbol| *symbol)
        .map_err(|error| error.to_string())
}

#[cfg(target_os = "windows")]
fn load_library() -> Result<Library, String> {
    let executable = std::env::current_exe().map_err(|error| error.to_string())?;

    let directory = executable
        .parent()
        .ok_or("Unable to locate the executable directory")?;

    let path = directory.join("libmpv-2.dll");

    unsafe {
        Library::new(&path).map_err(|error| format!("Cannot load {}: {error}", path.display()))
    }
}

#[cfg(target_os = "linux")]
fn load_library() -> Result<Library, String> {
    for name in ["libmpv.so.2", "libmpv.so.1"] {
        if let Ok(library) = unsafe { Library::new(name) } {
            return Ok(library);
        }
    }

    Err("libmpv was not found. Install libmpv on your system.".into())
}

#[cfg(not(any(target_os = "windows", target_os = "linux")))]
fn load_library() -> Result<Library, String> {
    Err("Unsupported operating system".into())
}
