import { getSetting, onSettingChange } from "./settings";

// Glass UI: frosted, see-through panels. On by default; Settings > Glass UI turns it off
// and picks the strength. The CSS lives in styles/glass-ui.css and only applies while
// <html data-glass="on">, so turning it off returns every screen to its normal look.
export const GLASS_INTENSITIES = ["subtle", "medium", "strong"];

export const isGlassOn = () => getSetting("glassUi", "on") !== "off";

export const getGlassIntensity = () => {
  const level = getSetting("glassIntensity", "medium");
  return GLASS_INTENSITIES.includes(level) ? level : "medium";
};

// iPhone/iPad get the "pure glass" look; Android gets a softer frosted look; everything else is desktop.
export function glassPlatform() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

export function applyGlass() {
  const root = document.documentElement;
  root.dataset.glass = isGlassOn() ? "on" : "off";
  root.dataset.glassIntensity = getGlassIntensity();
  root.dataset.platform = glassPlatform();
}

// Applies the saved setting now and again whenever it changes. Returns a cleanup function.
export function initGlass() {
  applyGlass();
  return onSettingChange(applyGlass);
}
