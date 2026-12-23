// GitHub for the Xyron agent: connect the person's account with OAuth, read their repos, and push a Codex project.
// The person's GitHub password never reaches Xyron. Tokens are stored encrypted on the server.
// Needs env: GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_TOKEN_SECRET (any long random text).
// Optional: GITHUB_REDIRECT_URI (defaults to https://<host>/api/github/callback).
import crypto from 'node:crypto';

const API = 'https://api.github.com';
const MAX_FILES = 40;
const MAX_FILE_CHARS = 500000;

export const githubConfigured = () => !!(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET && process.env.GITHUB_TOKEN_SECRET);

const key = () => crypto.createHash('sha256').update(String(process.env.GITHUB_TOKEN_SECRET || '')).digest();

export function sealToken(token) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(token, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}

export function openToken(sealed) {
  const b = Buffer.from(String(sealed), 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

// One-time OAuth state values, valid for 10 minutes. They stop someone else from finishing your login.
const states = new Map();
export function makeState(userId) {
  const s = crypto.randomBytes(24).toString('hex');
  states.set(s, { userId, at: Date.now() });
  return s;
}
export function takeState(s) {
  const v = states.get(s);
  states.delete(s);
  if (!v || Date.now() - v.at > 600000) return null;
  return v.userId;
}

export function authorizeUrl(state, redirectUri) {
  const q = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID,
    redirect_uri: redirectUri,
    scope: 'repo read:user',
    state,
    allow_signup: 'false',
  });
  return `https://github.com/login/oauth/authorize?${q}`;
}

export async function exchangeCode(code, redirectUri) {
  const r = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: process.env.GITHUB_CLIENT_ID, client_secret: process.env.GITHUB_CLIENT_SECRET, code, redirect_uri: redirectUri }),
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) throw new Error(j.error_description || 'GitHub did not return a token.');
  return j.access_token;
}

// Calls the GitHub API as the person. Returns { status, data }. Throws on errors; a 404 is returned for callers to check.
export async function ghRequest(token, method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'XyronAgent/1.0',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!r.ok && r.status !== 404) throw new Error(`GitHub said: ${(data && data.message) || r.status}`);
  return { status: r.status, data };
}

// gh = { login, call(method, path, body) } for the person. files = [{ path, content }].
// Writes each file as one commit on the branch, creating or updating it.
export async function pushProject(gh, { files, repo, branch, message, create }) {
  let full = String(repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').replace(/\/$/, '');
  if (!full.includes('/')) full = `${gh.login}/${full}`;
  const [owner, name] = full.split('/');
  if (!owner || !name || !/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(name)) throw new Error('The repo name must look like owner/name.');
  if (create) await gh.call('POST', '/user/repos', { name, private: true, auto_init: true });
  const info = await gh.call('GET', `/repos/${owner}/${name}`);
  if (info.status === 404) throw new Error(`I could not find ${owner}/${name}. Ask me again with create set to true to make it.`);
  const useBranch = String(branch || (info.data && info.data.default_branch) || 'main');
  const msg = String(message || 'Update from Xyron').slice(0, 200);
  const sent = [];
  const skipped = [];
  for (const f of files.slice(0, MAX_FILES)) {
    if (String(f.content).length > MAX_FILE_CHARS) { skipped.push(f.path); continue; }
    const enc = f.path.split('/').map(encodeURIComponent).join('/');
    const url = `/repos/${owner}/${name}/contents/${enc}`;
    const cur = await gh.call('GET', `${url}?ref=${encodeURIComponent(useBranch)}`);
    const body = { message: msg, content: Buffer.from(String(f.content), 'utf8').toString('base64'), branch: useBranch };
    if (cur.status === 200 && cur.data && cur.data.sha) body.sha = cur.data.sha;
    await gh.call('PUT', url, body);
    sent.push(f.path);
  }
  const skippedNote = skipped.length ? ` Skipped files that are too large: ${skipped.join(', ')}.` : '';
  const moreNote = files.length > MAX_FILES ? ` Only the first ${MAX_FILES} files were pushed.` : '';
  return `Pushed ${sent.length} file${sent.length === 1 ? '' : 's'} to ${owner}/${name} on branch ${useBranch}.${skippedNote}${moreNote}\nhttps://github.com/${owner}/${name}/tree/${useBranch}`;
}

// Downloads a repo as a ZIP using the person's GitHub login, so private repos work too.
// The token goes to api.github.com only. The redirect to GitHub's download host is followed without it.
const DOWNLOAD_HOST = /^(codeload\.github\.com|github\.com|objects\.githubusercontent\.com)$/i;
const MAX_ZIP_BYTES = 60 * 1024 * 1024;
export async function downloadPrivateZip(token, owner, repo, ref = 'HEAD') {
  const refPart = ref && ref !== 'HEAD' ? `/${encodeURIComponent(ref)}` : '';
  const first = await fetch(`${API}/repos/${owner}/${repo}/zipball${refPart}`, {
    redirect: 'manual',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'XyronAgent/1.0' },
    signal: AbortSignal.timeout(20000),
  });
  if (first.status === 404) throw new Error(`I could not find ${owner}/${repo}, or your GitHub account cannot see it.`);
  let res = first;
  if ([301, 302, 303, 307, 308].includes(first.status)) {
    const loc = first.headers.get('location');
    const u = loc ? new URL(loc) : null;
    if (!u || u.protocol !== 'https:' || !DOWNLOAD_HOST.test(u.hostname)) throw new Error('GitHub sent the download somewhere that is not allowed.');
    res = await fetch(u.toString(), { headers: { 'User-Agent': 'XyronAgent/1.0' }, signal: AbortSignal.timeout(90000) });
  }
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${owner}/${repo}.`);
  const len = Number(res.headers.get('content-length') || 0);
  if (len > MAX_ZIP_BYTES) throw new Error('That repo is too large to clone in one go.');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_ZIP_BYTES) throw new Error('That repo is too large to clone in one go.');
  return buf;
}
