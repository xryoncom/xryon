// Voice replies for Telegram bots: text -> speech through the Vortyx Pulse voice API, then (when ffmpeg is
// available) converted to OGG/Opus so Telegram shows a real round voice note.
//
// Env: VORTYX_VOICE_KEY (a vp_voice_ key), optional VORTYX_VOICE_URL (default https://vortyx-pulse.myng.net/v1;
// the onrender backend is tried as a fallback). ffmpeg: the `ffmpeg` command, or the optional `ffmpeg-static` package.
import { spawn } from 'node:child_process';

export const VOICES = ['lessac', 'amy', 'cori', 'jenny', 'ryan', 'joe', 'alan'];
export const voiceConfigured = () => !!process.env.VORTYX_VOICE_KEY;

// Make a reply sound natural: no links, markdown or emoji, and short enough for the voice API (1000 chars).
export function prepareSpeech(text, max = 900) {
  let t = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_`#>~|]/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length > max) {
    const cut = t.slice(0, max);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    t = end > max * 0.5 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : max);
  }
  return t;
}

// Returns a WAV Buffer. Throws an Error with .status = 429 when the voice quota/rate limit is hit.
export async function speakWav(text, { voice, speed = 'medium' } = {}) {
  const key = process.env.VORTYX_VOICE_KEY;
  if (!key) throw Object.assign(new Error('Voice is not set up.'), { status: 503 });
  const input = prepareSpeech(text);
  if (!input) throw Object.assign(new Error('Nothing to say.'), { status: 400 });
  const bases = [process.env.VORTYX_VOICE_URL || 'https://vortyx-pulse.myng.net/v1', 'https://vortyx-pulse-backend.onrender.com/v1'].filter((b, i, a) => a.indexOf(b) === i);
  let last = null;
  for (const base of bases) {
    try {
      const r = await fetch(`${base}/voice/speak`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: input, speed: ['slow', 'medium', 'fast'].includes(speed) ? speed : 'medium', ...(VOICES.includes(voice) ? { voice } : {}) }),
        signal: AbortSignal.timeout(Number(process.env.VORTYX_VOICE_TIMEOUT_MS) || 30000),
      });
      if (r.status === 429 || r.status === 402) throw Object.assign(new Error('Voice limit reached.'), { status: 429 });
      if (!r.ok) { last = new Error(`Voice service answered ${r.status}.`); if (r.status >= 500 || r.status === 404) continue; throw last; }
      const j = await r.json();
      const b64 = j && j.audio && j.audio.base64;
      if (!b64) { last = new Error('The voice engine returned no audio.'); continue; }
      return Buffer.from(b64, 'base64');
    } catch (e) { if (e.status === 429) throw e; last = e; }
  }
  throw last || new Error('Voice is unavailable.');
}

let ffmpegPath;
async function findFfmpeg() {
  if (ffmpegPath !== undefined) return ffmpegPath;
  try { const m = await import('ffmpeg-static'); ffmpegPath = m.default || null; } catch { ffmpegPath = null; }
  return (ffmpegPath = ffmpegPath || 'ffmpeg');
}

// WAV -> OGG/Opus. Returns null when ffmpeg is not installed or fails (the caller then sends the WAV file).
export async function toOggOpus(wav) {
  const bin = await findFfmpeg();
  return new Promise((resolve) => {
    let p;
    try { p = spawn(bin, ['-v', 'error', '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', '32k', '-ar', '48000', '-ac', '1', '-f', 'ogg', 'pipe:1'], { stdio: ['pipe', 'pipe', 'ignore'] }); }
    catch { return resolve(null); }
    const out = [];
    const timer = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* gone */ } resolve(null); }, 20000);
    p.on('error', () => { clearTimeout(timer); resolve(null); });
    p.stdout.on('data', (c) => out.push(c));
    p.on('close', (code) => { clearTimeout(timer); const buf = Buffer.concat(out); resolve(code === 0 && buf.length > 200 ? buf : null); });
    p.stdin.on('error', () => {});
    p.stdin.end(wav);
  });
}
