// Per-model usage, counted on this device. Each send adds one to today's count for that model.
// Chat models are keyed by their name ("Xyron Plus"); Codex models are keyed "codex:<id>".
const KEY = "xryon_model_usage";
const DAYS_KEPT = 31;
const DAY_MS = 86400000;

const dayKey = (d = new Date()) => d.toLocaleDateString("en-CA"); // YYYY-MM-DD in local time

function read() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; }
}

function write(value) {
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* storage unavailable */ }
  try { window.dispatchEvent(new Event("xryon-model-usage")); } catch { /* not in a browser */ }
}

export function recordModelUse(key) {
  if (!key) return;
  const all = read();
  const today = dayKey();
  all[today] = all[today] || {};
  all[today][key] = (all[today][key] || 0) + 1;
  // Drop days older than the window so storage stays small.
  const cutoff = Date.now() - DAYS_KEPT * DAY_MS;
  for (const day of Object.keys(all)) if (new Date(day).getTime() < cutoff) delete all[day];
  write(all);
}

// Used inside a payload: records the chat model and returns its name unchanged.
export function countModel(name) { recordModelUse(name); return name; }

// Used inside a payload: records a Codex model and returns its id unchanged.
export function countCodexModel(id) { recordModelUse(`codex:${id}`); return id; }

// { [key]: { today, week, month } } where week = last 7 days, month = last 30 days.
export function getModelUsage() {
  const all = read();
  const today = dayKey();
  const out = {};
  for (const [day, byModel] of Object.entries(all)) {
    const age = Math.round((new Date(today).getTime() - new Date(day).getTime()) / DAY_MS);
    for (const [key, n] of Object.entries(byModel)) {
      const row = out[key] || (out[key] = { today: 0, week: 0, month: 0 });
      if (age === 0) row.today += n;
      if (age < 7) row.week += n;
      if (age < 30) row.month += n;
    }
  }
  return out;
}

export function onModelUsage(callback) {
  const handler = () => callback();
  window.addEventListener("xryon-model-usage", handler);
  return () => window.removeEventListener("xryon-model-usage", handler);
}
