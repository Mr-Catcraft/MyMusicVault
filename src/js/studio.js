import { api } from "./api.js";
import { state, trackById } from "./state.js";
import { t } from "./i18n.js";
import { el, formatTime, normalize } from "./utils.js";
import { applySeedGradient, loadArtwork } from "./artwork.js";
import { confirmModal, toast } from "./menus.js";

const SUPPORTED_FORMATS = new Set(["mp3", "flac", "ogg", "oga", "opus"]);

let dialog = null;
let picker = null;
let editor = null;
let searchInput = null;
let results = null;
let cover = null;
let formatEl = null;
let durationEl = null;
let filenameEl = null;
let titleInput = null;
let artistInput = null;
let albumInput = null;
let anotherButton = null;
let statusEl = null;
let backupsButton = null;
let cancelButton = null;
let saveButton = null;
let closeButton = null;

let mode = "picker";
let currentDoc = null;
let dirty = false;
let saving = false;
let closing = false;
let searchTerm = "";

function errorMessage(error) {
  if (typeof error === "string") return error;
  if (error && typeof error.message === "string") return error.message;
  return String(error);
}

function showStatus(message, isError = false) {
  if (!statusEl) return;
  statusEl.hidden = false;
  statusEl.classList.toggle("error", !!isError);
  statusEl.textContent = message || "";
}

function hideStatus() {
  if (!statusEl) return;
  statusEl.hidden = true;
  statusEl.textContent = "";
  statusEl.classList.remove("error");
}

function updateSaveButton() {
  if (!saveButton) return;
  saveButton.disabled = saving || !dirty || !currentDoc;
}

function renderResults() {
  if (!results) return;
  if (!state.tracks.length) {
    results.replaceChildren(el("p", { class: "studio-empty", text: t("studio.noTracks") }));
    return;
  }
  const query = normalize(searchTerm || "");
  const matched = state.tracks.filter((track) => {
    if (!query) return true;
    const haystack = normalize(`${track.title || ""} ${track.artist || ""} ${track.album || ""} ${track.filename || ""}`);
    return haystack.includes(query);
  }).slice(0, 80);

  if (!matched.length) {
    results.replaceChildren(el("p", { class: "studio-empty", text: t("library.noMatches") }));
    return;
  }

  results.replaceChildren(...matched.map((track) => el("button", {
    class: "studio-result",
    attrs: { type: "button" },
    on: { click: () => { openTrack(track.id); } },
  }, [
    el("span", { class: "studio-result-title", text: track.title || track.filename || "—" }),
    el("span", {
      class: "studio-result-sub",
      text: `${track.artist || t("detail.unknownArtist")}${track.album ? ` — ${track.album}` : ""} · ${String(track.format || "").toUpperCase()}`,
    }),
  ])));
}

function showPicker(term = "") {
  mode = "picker";
  currentDoc = null;
  dirty = false;
  if (picker) picker.hidden = false;
  if (editor) editor.hidden = true;
  if (saveButton) saveButton.hidden = true;
  if (searchInput) searchInput.value = term;
  searchTerm = term;
  renderResults();
  updateSaveButton();
  if (searchInput) searchInput.focus();
}

function populate(doc) {
  if (titleInput) titleInput.value = doc.title || "";
  if (artistInput) artistInput.value = doc.artist || "";
  if (albumInput) albumInput.value = doc.album || "";
  if (formatEl) formatEl.textContent = String(doc.format || "").toUpperCase() || "—";
  if (durationEl) durationEl.textContent = formatTime(doc.duration || 0);
  if (filenameEl) {
    filenameEl.textContent = doc.filename || "";
    filenameEl.setAttribute("title", doc.filename || "");
  }
  if (cover) {
    const stub = { id: doc.id, title: doc.title, artist: doc.artist, album: doc.album };
    cover.classList.remove("has-art");
    cover.style.backgroundImage = "";
    applySeedGradient(cover, `${stub.artist || ""}${stub.album || ""}${stub.title || ""}${stub.id}`);
    loadArtwork(cover, stub, true);
  }
}

async function openTrack(id) {
  if (id === undefined || id === null) return;
  hideStatus();
  showStatus(t("studio.loading"), false);

  let doc;
  try {
    doc = await api.metadata.read(id);
  } catch (error) {
    console.warn("Metadata read failed", error);
    showStatus(t("studio.unavailable"), true);
    return;
  }
  if (!doc) {
    hideStatus();
    return;
  }

  const format = String(doc.format || "").toLowerCase();
  if (!SUPPORTED_FORMATS.has(format)) {
    showStatus(t("studio.unsupported"), true);
    return;
  }

  currentDoc = doc;
  dirty = false;
  mode = "editor";
  if (picker) picker.hidden = true;
  if (editor) editor.hidden = false;
  if (saveButton) saveButton.hidden = false;
  populate(doc);
  hideStatus();
  updateSaveButton();
  if (titleInput) {
    titleInput.focus();
    titleInput.select();
  }
}

function markDirty() {
  if (!currentDoc || mode !== "editor") return;
  dirty = true;
  updateSaveButton();
  if (statusEl && !statusEl.hidden && !statusEl.classList.contains("error")) hideStatus();
}

async function confirmDiscard() {
  const confirmed = await confirmModal({
    title: t("studio.discardTitle"),
    description: t("studio.discardText"),
    confirmLabel: t("studio.discard"),
    cancelLabel: t("common.cancel"),
    danger: true,
  });
  return !!confirmed;
}

function closeStudio() {
  dirty = false;
  currentDoc = null;
  saving = false;
  hideStatus();
  if (dialog && dialog.open) dialog.close();
}

async function attemptClose() {
  if (saving || closing) return;
  if (dirty) {
    closing = true;
    try {
      const confirmed = await confirmDiscard();
      if (!confirmed) return;
    } finally {
      closing = false;
    }
  }
  closeStudio();
}

async function saveCurrent() {
  if (!currentDoc || saving || !dirty || mode !== "editor") return;
  saving = true;
  updateSaveButton();
  showStatus(t("studio.saving"), false);

  try {
    await api.metadata.write({
      id: currentDoc.id,
      title: titleInput ? titleInput.value.trim() : "",
      artist: artistInput ? artistInput.value.trim() : "",
      album: albumInput ? albumInput.value.trim() : "",
      revision: currentDoc.revision,
    });

    let updated = null;
    try {
      updated = await api.metadata.read(currentDoc.id);
    } catch (error) {
      console.warn("Metadata refresh failed", error);
    }
    if (updated) {
      currentDoc = updated;
      populate(updated);
    } else {
      currentDoc = null;
    }
    dirty = false;
    showStatus(t("studio.saved"), false);
  } catch (error) {
    console.warn("Metadata write failed", error);
    showStatus(errorMessage(error) || t("studio.unavailable"), true);
  } finally {
    saving = false;
    updateSaveButton();
  }
}

async function chooseAnother() {
  if (saving) return;
  if (dirty) {
    const confirmed = await confirmDiscard();
    if (!confirmed) return;
  }
  hideStatus();
  showPicker("");
}

async function openBackups() {
  try {
    await api.metadata.openBackups();
  } catch (error) {
    const message = t("studio.unavailable");
    showStatus(message, true);
    toast(message, true);
  }
}

export async function openStudio(preferredId = null) {
  if (!dialog) return;
  if (!dialog.open) {
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }
  hideStatus();
  const targetId = preferredId ?? (state.player?.current_track?.id ?? null);
  const track = targetId !== null && targetId !== undefined ? trackById(targetId) : null;
  if (track) {
    await openTrack(track.id);
  } else {
    showPicker("");
  }
}

export function initStudio() {
  dialog = document.getElementById("studio");
  picker = document.getElementById("studio-picker");
  editor = document.getElementById("studio-editor");
  searchInput = document.getElementById("studio-search");
  results = document.getElementById("studio-results");
  cover = document.getElementById("studio-cover");
  formatEl = document.getElementById("studio-format");
  durationEl = document.getElementById("studio-duration");
  filenameEl = document.getElementById("studio-filename");
  titleInput = document.getElementById("studio-title-input");
  artistInput = document.getElementById("studio-artist-input");
  albumInput = document.getElementById("studio-album-input");
  anotherButton = document.getElementById("studio-another");
  statusEl = document.getElementById("studio-status");
  backupsButton = document.getElementById("studio-backups");
  cancelButton = document.getElementById("studio-cancel");
  saveButton = document.getElementById("studio-save");
  closeButton = document.getElementById("studio-close");

  if (!dialog) return;

  if (closeButton) closeButton.addEventListener("click", () => { attemptClose(); });
  if (cancelButton) cancelButton.addEventListener("click", () => { attemptClose(); });
  if (saveButton) {
    saveButton.addEventListener("click", (event) => {
      event.preventDefault();
      saveCurrent();
    });
  }
  if (anotherButton) anotherButton.addEventListener("click", () => { chooseAnother(); });
  if (backupsButton) {
    backupsButton.addEventListener("click", (event) => {
      event.preventDefault();
      openBackups();
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      searchTerm = searchInput.value;
      renderResults();
    });
  }

  [titleInput, artistInput, albumInput].forEach((input) => {
    if (input) input.addEventListener("input", markDirty);
  });

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    attemptClose();
  });
  dialog.addEventListener("close", () => {
    dirty = false;
    currentDoc = null;
    hideStatus();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) attemptClose();
  });
  dialog.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (mode === "editor") saveCurrent();
    }
  });
}
