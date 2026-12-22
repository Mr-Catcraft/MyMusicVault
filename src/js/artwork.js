import { api } from "./api.js";
import { hashString } from "./utils.js";

const MAX_CACHE = 400;
const MAX_ACTIVE = 4;
const cache = new Map();
const pending = new Map();
const queue = [];
let active = 0;
let observer = null;

function cacheKey(id, large) {
  return `${id}:${large ? "lg" : "sm"}`;
}

function seedForTrack(track) {
  if (!track) return "MyMusicVault";
  return `${track.artist || ""}|${track.album || ""}|${track.title || ""}|${track.filename || ""}|${track.id ?? ""}`;
}

export function applySeedGradient(element, seed) {
  if (!element) return;
  const hash = hashString(String(seed ?? "MyMusicVault"));
  const hue = hash % 360;
  const hue2 = (hue + 46 + (hash % 62)) % 360;
  element.style.setProperty("--ph1", `hsl(${hue} 40% 24%)`);
  element.style.setProperty("--ph2", `hsl(${hue2} 48% 9%)`);
}

function trimCache() {
  while (cache.size > MAX_CACHE) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
}

async function fetchArtwork(id, large) {
  try {
    const value = await api.artwork.get(id, large);
    return typeof value === "string" && value.length > 0 ? value : null;
  } catch (error) {
    console.warn("Artwork load failed", error);
    return null;
  }
}

function pump() {
  while (active < MAX_ACTIVE && queue.length) {
    const job = queue.shift();
    active += 1;
    fetchArtwork(job.id, job.large)
      .then((value) => {
        cache.set(job.key, value);
        trimCache();
        pending.delete(job.key);
        job.resolve(value);
      })
      .finally(() => {
        active -= 1;
        pump();
      });
  }
}

function schedule(id, large) {
  const key = cacheKey(id, large);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (pending.has(key)) return pending.get(key);
  const promise = new Promise((resolve) => {
    queue.push({ key, id, large, resolve });
    pump();
  });
  pending.set(key, promise);
  return promise;
}

function applyArtwork(element, track, value) {
  if (!element) return;
  applySeedGradient(element, seedForTrack(track));
  if (value) {
    element.style.backgroundImage = `url("${value}")`;
    element.classList.add("has-art");
  } else {
    element.style.backgroundImage = "";
    element.classList.remove("has-art");
  }
}

export async function loadArtwork(element, track, large = false) {
  if (!element) return;
  element.classList.add("artwork");
  applySeedGradient(element, seedForTrack(track));
  if (!track || track.id === undefined || track.id === null) {
    element.style.backgroundImage = "";
    element.classList.remove("has-art");
    return;
  }
  const key = cacheKey(track.id, large);
  if (cache.has(key)) {
    const cached = cache.get(key);
    if (cached) applyArtwork(element, track, cached);
    else applyArtwork(element, track, null);
    return;
  }
  const value = await schedule(track.id, large);
  applyArtwork(element, track, value);
}

export function prepareArtwork(element, track, large = false) {
  if (!element) return;
  element.classList.add("artwork");
  element.__artTrack = track || null;
  delete element.dataset.artObserved;
  applySeedGradient(element, seedForTrack(track));
  if (!track || track.id === undefined || track.id === null) {
    delete element.dataset.artworkId;
    delete element.dataset.artworkLarge;
    delete element.dataset.artPending;
    element.classList.remove("has-art");
    return;
  }
  element.dataset.artworkId = String(track.id);
  element.dataset.artworkLarge = large ? "1" : "0";
  element.dataset.artPending = "1";
}

function getObserver() {
  if (observer) return observer;
  if (typeof IntersectionObserver === "undefined") return null;
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const element = entry.target;
      observer.unobserve(element);
      if (element.dataset.artPending !== "1") continue;
      delete element.dataset.artPending;
      const track = element.__artTrack;
      if (!track) continue;
      loadArtwork(element, track, element.dataset.artworkLarge === "1");
    }
  }, { rootMargin: "160px", threshold: 0.01 });
  return observer;
}

export function bindArtwork(root = document) {
  const scope = root && typeof root.querySelectorAll === "function" ? root : document;
  const candidates = [];
  if (scope.matches && scope.matches('[data-art-pending="1"]')) candidates.push(scope);
  scope.querySelectorAll('[data-art-pending="1"]').forEach((node) => candidates.push(node));
  if (!candidates.length) return;

  const obs = getObserver();
  if (obs) {
    for (const element of candidates) {
      if (element.dataset.artObserved === "1") continue;
      element.dataset.artObserved = "1";
      obs.observe(element);
    }
    return;
  }

  for (const element of candidates) {
    delete element.dataset.artPending;
    if (element.__artTrack) {
      loadArtwork(element, element.__artTrack, element.dataset.artworkLarge === "1");
    }
  }
}

export function clearArtworkCache() {
  cache.clear();
}

export const artwork = {
  load: loadArtwork,
  prepare: prepareArtwork,
  clearCache: clearArtworkCache,
};
