export function formatTime(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const total = Math.floor(value);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, "0");
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${secs}`;
  return `${minutes}:${secs}`;
}

export function formatLongDuration(seconds, hourUnit, minuteUnit) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return m > 0 ? `${h} ${hourUnit} ${m} ${minuteUnit}` : `${h} ${hourUnit}`;
  return `${m} ${minuteUnit}`;
}

export function el(tag, options = {}, children = []) {
  const node = document.createElement(tag);
  if (options.class) node.className = options.class;
  if (options.text !== undefined) node.textContent = String(options.text);
  if (options.html !== undefined) node.innerHTML = options.html; // static markup only
  if (options.dataset) for (const [key, value] of Object.entries(options.dataset)) node.dataset[key] = value;
  if (options.attrs) for (const [key, value] of Object.entries(options.attrs)) node.setAttribute(key, value);
  if (options.on) for (const [event, handler] of Object.entries(options.on)) node.addEventListener(event, handler);
  for (const child of [].concat(children)) {
    if (child !== null && child !== undefined && child !== false) node.append(child);
  }
  return node;
}

export function normalize(value) {
  return String(value ?? "").normalize("NFKC").toLocaleLowerCase();
}

export function debounce(callback, delay = 100) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => callback.apply(this, args), delay);
  };
}

export function updateRange(slider, value, max) {
  if (!slider) return;
  const safeMax = Number.isFinite(max) && max > 0 ? max : 1;
  const safeValue = Math.min(safeMax, Math.max(0, Number(value) || 0));
  slider.max = String(safeMax);
  if (document.activeElement !== slider || !slider.matches(":active")) slider.value = String(safeValue);
  slider.style.setProperty("--fill", `${(safeValue / safeMax) * 100}%`);
}

export function hashString(value) {
  let hash = 0;
  const text = String(value ?? "");
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}
