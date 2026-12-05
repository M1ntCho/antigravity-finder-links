import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PORT = 19821;
const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(SCRIPTS_DIR, '..');
const SECRET_FILE = path.join(PLUGIN_ROOT, '.secret');
const SERVER_SCRIPT = path.join(SCRIPTS_DIR, 'server.mjs');

function getSecret() {
  try {
    const s = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (s.length >= 32) return s;
  } catch {}
  const fresh = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, fresh + '\n', { mode: 0o600 });
  return fresh;
}

async function isAlive() {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/health`, { signal: AbortSignal.timeout(600) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureServer() {
  if (await isAlive()) return;
  const child = spawn(process.execPath, [SERVER_SCRIPT], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  for (let i = 0; i < 15; i++) {
    await new Promise(r => setTimeout(r, 100));
    if (await isAlive()) return;
  }
}

const rawTarget = process.argv[2];
if (!rawTarget) {
  console.error('Usage: node link.mjs <path>');
  process.exit(1);
}

const absPath = path.resolve(rawTarget);
await ensureServer();
const secret = getSecret();

function makeUrl(mode) {
  const sig = crypto.createHmac('sha256', secret).update(`${mode}:${absPath}`).digest('hex').slice(0, 32);
  const params = new URLSearchParams({ m: mode, p: absPath, s: sig });
  return `http://127.0.0.1:${PORT}/go?${params.toString()}`;
}

const name = path.basename(absPath);
console.log(JSON.stringify({
  name,
  path: absPath,
  menuUrl: makeUrl('menu'),
  revealUrl: makeUrl('reveal'),
  openUrl: makeUrl('open'),
  menuMarkdown: `[打开方式](${makeUrl('menu')})`,
  revealMarkdown: `[📂 定位文件：${name}](${makeUrl('reveal')})`,
  openMarkdown: `[🚀 直接打开：${name}](${makeUrl('open')})`,
}, null, 2));
