import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PORT = 19821;
const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';
const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SECRET_FILE = path.join(PLUGIN_ROOT, '.secret');

function loadOrCreateSecret() {
  try {
    const existing = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {}
  const fresh = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, fresh + '\n', { mode: 0o600 });
  return fresh;
}

const SECRET = loadOrCreateSecret();

function sign(mode, absPath) {
  return crypto.createHmac('sha256', SECRET).update(`${mode}:${absPath}`).digest('hex').slice(0, 32);
}

function validSig(mode, absPath, given) {
  if (typeof given !== 'string' || given.length !== 32) return false;
  const expected = sign(mode, absPath);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(given, 'utf8'));
  } catch {
    return false;
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const KNOWN_MAC_APPS = [
  { id: 'TextEdit', label: '文本编辑', icon: '📝', paths: ['/System/Applications/TextEdit.app'] },
  { id: 'Visual Studio Code', label: 'VS Code', icon: '💙', paths: ['/Applications/Visual Studio Code.app'] },
  { id: 'Cursor', label: 'Cursor', icon: '⚡', paths: ['/Applications/Cursor.app'] },
  { id: 'Zed', label: 'Zed', icon: '⚙️', paths: ['/Applications/Zed.app'] },
  { id: 'Xcode', label: 'Xcode', icon: '🛠️', paths: ['/Applications/Xcode.app'] },
  { id: 'Sublime Text', label: 'Sublime Text', icon: '🟧', paths: ['/Applications/Sublime Text.app'] },
  { id: 'Microsoft Edge', label: 'Edge', icon: '🌐', paths: ['/Applications/Microsoft Edge.app'] },
  { id: 'Safari', label: 'Safari', icon: '🧭', paths: ['/System/Cryptexes/App/System/Applications/Safari.app', '/Applications/Safari.app'] },
  { id: 'Preview', label: '预览', icon: '🖼️', paths: ['/System/Applications/Preview.app'] },
  { id: 'QuickTime Player', label: 'QuickTime', icon: '🎬', paths: ['/System/Applications/QuickTime Player.app'] },
];

function getKnownWinApps() {
  const local = process.env.LOCALAPPDATA || '';
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const sysRoot = process.env.SystemRoot || 'C:\\Windows';
  return [
    { id: 'notepad', label: '记事本', icon: '📝', paths: [path.join(sysRoot, 'System32', 'notepad.exe')] },
    { id: 'vscode', label: 'VS Code', icon: '💙', paths: [path.join(local, 'Programs', 'Microsoft VS Code', 'Code.exe'), path.join(pf, 'Microsoft VS Code', 'Code.exe')] },
    { id: 'cursor', label: 'Cursor', icon: '⚡', paths: [path.join(local, 'Programs', 'cursor', 'Cursor.exe')] },
    { id: 'notepadpp', label: 'Notepad++', icon: '📄', paths: [path.join(pf, 'Notepad++', 'notepad++.exe'), path.join(pf86, 'Notepad++', 'notepad++.exe')] },
    { id: 'sublime', label: 'Sublime Text', icon: '🟧', paths: [path.join(pf, 'Sublime Text', 'sublime_text.exe')] },
    { id: 'edge', label: 'Edge', icon: '🌐', paths: [path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe')] },
    { id: 'chrome', label: 'Chrome', icon: '🧭', paths: [path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe')] },
  ];
}

function getInstalledApps() {
  const list = IS_WIN ? getKnownWinApps() : KNOWN_MAC_APPS;
  return list
    .map(app => {
      const foundPath = app.paths.find(p => p && fs.existsSync(p));
      return foundPath ? { ...app, exePath: foundPath } : null;
    })
    .filter(Boolean);
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function runAction(action, targetPath, appId) {
  return new Promise((resolve) => {
    const stat = fs.statSync(targetPath);
    const base = path.basename(targetPath);
    const dir = stat.isDirectory() ? targetPath : path.dirname(targetPath);

    if (IS_WIN) {
      if (action === 'reveal') {
        const child = spawn('explorer.exe', [`/select,${targetPath}`], { detached: true, stdio: 'ignore', windowsHide: true });
        child.unref();
        resolve({ ok: true, msg: `已在资源管理器中定位：${base}` });
        return;
      }
      if (action === 'open') {
        execFile('cmd.exe', ['/c', 'start', '', targetPath], { windowsHide: true }, (err) => {
          resolve(err ? { ok: false, msg: `打开失败：${err.message}` } : { ok: true, msg: `已用默认应用打开：${base}` });
        });
        return;
      }
      if (action === 'terminal') {
        execFile('where.exe', ['wt.exe'], { windowsHide: true }, (wtErr) => {
          if (!wtErr) {
            const c = spawn('wt.exe', ['-d', dir], { detached: true, stdio: 'ignore' });
            c.unref();
            resolve({ ok: true, msg: `已在 Windows Terminal 打开目录：${path.basename(dir)}` });
          } else {
            execFile('cmd.exe', ['/c', 'start', '', 'cmd.exe', '/k', 'cd', '/d', dir], { windowsHide: true }, (err) => {
              resolve(err ? { ok: false, msg: `终端打开失败：${err.message}` } : { ok: true, msg: `已在终端打开目录：${path.basename(dir)}` });
            });
          }
        });
        return;
      }
      if (action === 'copy_path') {
        execFile(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', 'param($v) Set-Clipboard -Value $v', targetPath],
          { windowsHide: true },
          (err) => resolve(err ? { ok: false, msg: `复制失败：${err.message}` } : { ok: true, msg: '已复制完整路径到剪贴板' })
        );
        return;
      }
      if (action === 'app') {
        const installed = getInstalledApps().find(a => a.id === appId);
        if (!installed) {
          resolve({ ok: false, msg: '未找到指定应用' });
          return;
        }
        const c = spawn(installed.exePath, [targetPath], { detached: true, stdio: 'ignore', windowsHide: true });
        c.unref();
        resolve({ ok: true, msg: `已用 ${installed.label} 打开：${base}` });
        return;
      }
      if (action === 'choose_app') {
        const c = spawn('rundll32.exe', ['shell32.dll,OpenAs_RunDLL', targetPath], { detached: true, stdio: 'ignore', windowsHide: true });
        c.unref();
        resolve({ ok: true, msg: `已弹出系统「打开方式」选择框：${base}` });
        return;
      }
      resolve({ ok: false, msg: '不支持的操作' });
      return;
    }

    // macOS actions
    if (action === 'reveal') {
      execFile('/usr/bin/open', ['-R', targetPath], () => {
        setTimeout(() => {
          execFile('/usr/bin/osascript', ['-e', 'tell application "Finder" to activate'], () => {});
        }, 200);
        resolve({ ok: true, msg: `已在访达中定位：${base}` });
      });
      return;
    }

    if (action === 'open') {
      execFile('/usr/bin/open', [targetPath], (err) => {
        resolve(err ? { ok: false, msg: `打开失败：${err.message}` } : { ok: true, msg: `已用默认应用打开：${base}` });
      });
      return;
    }

    if (action === 'terminal') {
      execFile('/usr/bin/open', ['-a', 'Terminal', dir], (err) => {
        resolve(err ? { ok: false, msg: `终端打开失败：${err.message}` } : { ok: true, msg: `已在终端打开目录：${path.basename(dir)}` });
      });
      return;
    }

    if (action === 'copy_path') {
      const child = spawn('/usr/bin/pbcopy');
      child.stdin.end(targetPath);
      child.on('close', () => resolve({ ok: true, msg: '已复制完整路径到剪贴板' }));
      child.on('error', (err) => resolve({ ok: false, msg: `复制失败：${err.message}` }));
      return;
    }

    if (action === 'app') {
      const installed = getInstalledApps().find(a => a.id === appId);
      if (!installed) {
        resolve({ ok: false, msg: '未找到指定应用' });
        return;
      }
      execFile('/usr/bin/open', ['-a', installed.id, targetPath], (err) => {
        resolve(err ? { ok: false, msg: `打开失败：${err.message}` } : { ok: true, msg: `已用 ${installed.label} 打开：${base}` });
      });
      return;
    }

    if (action === 'choose_app') {
      const script = [
        'try',
        '  activate',
        '  set chosenApp to choose application with prompt "选择用于打开此文件的应用：" as alias',
        '  return POSIX path of chosenApp',
        'on error',
        '  return ""',
        'end try',
      ].join('\n');
      execFile('/usr/bin/osascript', ['-e', script], (err, stdout) => {
        const chosen = (stdout || '').trim();
        if (err || !chosen) {
          resolve({ ok: false, msg: '已取消选择应用' });
          return;
        }
        execFile('/usr/bin/open', ['-a', chosen, targetPath], (openErr) => {
          const appName = path.basename(chosen, '.app');
          resolve(openErr
            ? { ok: false, msg: `打开失败：${openErr.message}` }
            : { ok: true, msg: `已用 ${appName} 打开：${base}` });
        });
      });
      return;
    }

    resolve({ ok: false, msg: '不支持的操作' });
  });
}

function renderMenuPage({ mode, targetPath, sig, initialMsg }) {
  const stat = fs.statSync(targetPath);
  const isDir = stat.isDirectory();
  const base = path.basename(targetPath);
  const meta = isDir ? '文件夹' : `${path.extname(base).replace('.', '').toUpperCase() || '文件'} · ${formatSize(stat.size)}`;
  const apps = getInstalledApps();
  const revealLabel = IS_WIN ? '在资源管理器中显示' : '在访达中显示';
  const chooseLabel = IS_WIN ? '选择其他应用…（系统弹窗）' : '选择本机其他应用…';

  const appButtonsHtml = apps.map(a =>
    `<button class="app-btn" onclick="act('app', ${escapeHtml(JSON.stringify(a.id))})">
       <span class="ico">${a.icon}</span><span>${escapeHtml(a.label)}</span>
     </button>`
  ).join('');

  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>打开方式：${escapeHtml(base)}</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; padding: 24px 18px;
    background: #0d1117; color: #e6edf3;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "SF Pro Text", sans-serif;
    display: flex; align-items: flex-start; justify-content: center;
  }
  .card {
    width: 100%; max-width: 460px;
    background: #161b22; border: 1px solid #30363d; border-radius: 14px;
    padding: 20px; box-shadow: 0 12px 32px rgba(0,0,0,.45);
  }
  .head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
  .badge {
    width: 42px; height: 42px; border-radius: 10px; flex-shrink: 0;
    background: rgba(56,139,253,.15); border: 1px solid rgba(56,139,253,.35);
    display: grid; place-items: center; font-size: 20px;
  }
  .title { font-size: 16px; font-weight: 600; word-break: break-all; }
  .meta { font-size: 12px; color: #8b949e; margin-top: 2px; }
  .path {
    font-size: 11px; color: #8b949e; background: #0d1117;
    border: 1px solid #21262d; border-radius: 8px;
    padding: 8px 10px; word-break: break-all; font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    margin-bottom: 16px;
  }
  .section { font-size: 12px; color: #8b949e; margin: 14px 0 8px; font-weight: 500; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  button {
    appearance: none; border: 1px solid #30363d; background: #21262d; color: #e6edf3;
    border-radius: 9px; padding: 10px 12px; font-size: 13px; font-weight: 500;
    cursor: pointer; display: flex; align-items: center; gap: 8px;
    transition: background .12s, border-color .12s, transform .06s;
  }
  button:hover { background: #2c333d; border-color: #58a6ff; }
  button:active { transform: scale(.98); }
  .primary { background: rgba(56,139,253,.16); border-color: rgba(56,139,253,.45); }
  .primary:hover { background: rgba(56,139,253,.26); }
  .apps { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .app-btn { padding: 9px 11px; font-size: 13px; }
  .ico { font-size: 15px; }
  .full { grid-column: 1 / -1; justify-content: center; }
  #toast {
    margin-top: 14px; min-height: 20px; font-size: 12px; color: #7ee787;
    display: flex; align-items: center; gap: 6px;
  }
  #toast.err { color: #ff7b72; }
</style></head>
<body>
<div class="card">
  <div class="head">
    <div class="badge">${isDir ? '📁' : '📄'}</div>
    <div>
      <div class="title">${escapeHtml(base)}</div>
      <div class="meta">${escapeHtml(meta)}</div>
    </div>
  </div>
  <div class="path">${escapeHtml(targetPath)}</div>

  <div class="grid">
    <button class="primary" onclick="act('reveal')"><span class="ico">📂</span>${revealLabel}</button>
    <button class="primary" onclick="act('open')"><span class="ico">🚀</span>默认应用打开</button>
    <button onclick="act('terminal')"><span class="ico">⬛</span>在终端中打开</button>
    <button onclick="act('copy_path')"><span class="ico">📋</span>复制完整路径</button>
  </div>

  <div class="section">选择打开方式</div>
  <div class="apps">
    ${appButtonsHtml}
    <button class="app-btn full" onclick="act('choose_app')"><span class="ico">🔍</span>${chooseLabel}</button>
  </div>

  <div id="toast">${initialMsg ? '✓ ' + escapeHtml(initialMsg) : ''}</div>
</div>
<script>
const CTX = ${JSON.stringify({ m: mode, p: targetPath, s: sig })};
async function act(action, app) {
  const toast = document.getElementById('toast');
  toast.className = '';
  toast.textContent = '执行中…';
  try {
    const res = await fetch('/act', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...CTX, action, app })
    });
    const data = await res.json();
    toast.className = data.ok ? '' : 'err';
    toast.textContent = (data.ok ? '✓ ' : '✕ ') + (data.msg || '');
  } catch (e) {
    toast.className = 'err';
    toast.textContent = '✕ 请求失败：' + e.message;
  }
}
</script>
</body></html>`;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }

  if (url.pathname === '/act' && req.method === 'POST') {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 16384) req.destroy();
    });
    req.on('end', async () => {
      try {
        const body = JSON.parse(raw || '{}');
        const { m, p, s, action, app } = body;
        if (!['reveal', 'open', 'menu'].includes(m) || !path.isAbsolute(p || '') || !validSig(m, p, s)) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, msg: '签名校验失败' }));
          return;
        }
        if (!fs.existsSync(p)) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, msg: '目标文件不存在' }));
          return;
        }
        const result = await runAction(action, p, app);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(result));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, msg: err.message }));
      }
    });
    return;
  }

  if (url.pathname !== '/go') {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const mode = url.searchParams.get('m') || '';
  const targetPath = url.searchParams.get('p') || '';
  const sig = url.searchParams.get('s') || '';

  if (!['reveal', 'open', 'menu'].includes(mode) || !path.isAbsolute(targetPath) || !validSig(mode, targetPath, sig)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden: invalid signature');
    return;
  }
  if (!fs.existsSync(targetPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Target path does not exist');
    return;
  }

  const base = path.basename(targetPath);
  let initialMsg = '';
  if (mode === 'reveal') {
    runAction('reveal', targetPath);
    initialMsg = IS_WIN ? `已在资源管理器中定位：${base}` : `已在访达中定位：${base}`;
  } else if (mode === 'open') {
    runAction('open', targetPath);
    initialMsg = `已用默认应用打开：${base}`;
  }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(renderMenuPage({ mode, targetPath, sig, initialMsg }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`finder-links server (${IS_WIN ? 'win32' : IS_MAC ? 'darwin' : process.platform}) listening on http://127.0.0.1:${PORT}`);
});
