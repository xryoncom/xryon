// Reads a ZIP (such as a GitHub repo download) and returns its text files. Uses only Node's built-in zlib.
// Skips folders, binaries, node_modules, .git, very large files, and anything that tries to escape the folder.
import zlib from 'node:zlib';

const TEXT_FILE = /\.(html?|css|m?js|cjs|jsx|tsx?|json|md|mdx|txt|svg|xml|ya?ml|toml|ini|py|rb|go|rs|java|kt|c|h|cpp|hpp|cs|php|sh|sql|vue|svelte|scss|less|gitignore|env\.example)$/i;
const TEXT_NAMES = /(^|\/)(Dockerfile|Makefile|LICENSE|README|\.gitignore)$/i;

export function zipTextFiles(bytes, { maxFiles = 300, maxFileBytes = 200000, maxTotal = 3000000 } = {}) {
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('that is not a ZIP file');
  const count = bytes.readUInt16LE(eocd + 10);
  let p = bytes.readUInt32LE(eocd + 16);
  const files = [];
  let skipped = 0;
  let total = 0;
  let root = null;

  for (let i = 0; i < count && p + 46 <= bytes.length; i++) {
    if (bytes.readUInt32LE(p) !== 0x02014b50) break;
    const method = bytes.readUInt16LE(p + 10);
    const csize = bytes.readUInt32LE(p + 20);
    const nlen = bytes.readUInt16LE(p + 28);
    const xlen = bytes.readUInt16LE(p + 30);
    const clen = bytes.readUInt16LE(p + 32);
    const loff = bytes.readUInt32LE(p + 42);
    const name = bytes.toString('utf8', p + 46, p + 46 + nlen);
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/')) continue;

    // GitHub zips hold everything under one folder such as repo-main/. Drop that folder from the paths.
    const parts = name.split('/');
    if (root === null) root = parts.length > 1 ? parts[0] : '';
    const rel = root && parts[0] === root ? parts.slice(1).join('/') : name;
    if (!rel || rel.split('/').some((x) => x === '..' || x === '') || rel.startsWith('.git/') || rel.includes('node_modules/')) { skipped++; continue; }
    if (files.length >= maxFiles) { skipped++; continue; }
    if (!TEXT_FILE.test(rel) && !TEXT_NAMES.test(rel)) { skipped++; continue; }

    const lnlen = bytes.readUInt16LE(loff + 26);
    const lxlen = bytes.readUInt16LE(loff + 28);
    const start = loff + 30 + lnlen + lxlen;
    const raw = bytes.subarray(start, start + csize);
    let data = null;
    try { data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw) : null; } catch { data = null; }
    if (!data || data.length > maxFileBytes || data.subarray(0, 1024).includes(0)) { skipped++; continue; }
    if (total + data.length > maxTotal) { skipped++; continue; }
    total += data.length;
    files.push({ path: rel, content: data.toString('utf8') });
  }
  return { files, skipped };
}
