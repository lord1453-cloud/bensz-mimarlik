#!/usr/bin/env node
/* ==========================================================================
   Bensz Mimarlık — Özel Stüdyo Sunucusu (tek tıkla yayın)
   --------------------------------------------------------------------------
   Kullanım:
     npm run studio            -> http://localhost:8788 (özel stüdyo)
   Ne yapar?
     - Kök klasördeki özel stüdyoyu (index.html, studio.js, owner-auth.js)
       yalnızca 127.0.0.1 üzerinde sunar. Kök klasör ASLA internete açılmaz.
     - POST /__studio/publish : stüdyonun ürettiği yayin/site-data.js içeriğini
       doğrular, yayin/ paketini yeniden derler (npm run build), doğrular
       (npm run verify) ve yalnızca yayin/ + netlify.toml değişikliklerini
       GitHub deposuna commit + push eder. GitHub Actions herkese açık siteyi
       yayınlar. Yönetim kodu/kancaları yayın paketine hiçbir zaman girmez.
     - POST /__studio/sync    : GitHub'daki son yayını bu bilgisayara çeker.
     - GET  /__studio/status  : stüdyo arayüzü sunucunun hazır olup olmadığını
       buradan öğrenir.
   Güvenlik: yalnızca 127.0.0.1'e bağlanır; Host ve Origin denetlenir;
   yalnızca application/json POST kabul edilir; yayın verisinde özel alan
   (studioPinHash vb.) veya token bulunursa reddedilir.
   ========================================================================== */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'yayin');
const SITE_DATA_PATH = path.join(OUT_DIR, 'site-data.js');
const PORT = Number(process.argv[2] || process.env.BENSZ_STUDIO_PORT || 8788);
const HOST = '127.0.0.1';
const ALLOWED_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
const ALLOWED_ORIGINS = new Set([`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]);
const MAX_BODY_BYTES = 24 * 1024 * 1024;
const MAX_SITE_DATA_CHARS = 20 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon'
};

/* --------------------------------------------------------------- yardimcilar */
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('İstek gövdesi çok büyük'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function runGit(args, timeout = 120000) {
  const r = spawnSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout,
    env: Object.assign({}, process.env, { GIT_TERMINAL_PROMPT: '0' })
  });
  return {
    code: typeof r.status === 'number' ? r.status : 1,
    out: `${r.stdout || ''}${r.stderr || ''}`.trim(),
    error: r.error ? String(r.error.message || r.error) : ''
  };
}

function runNode(scriptRel, timeout = 180000) {
  const r = spawnSync(process.execPath, [path.join(ROOT, scriptRel)], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout,
    env: Object.assign({}, process.env, { GIT_TERMINAL_PROMPT: '0' })
  });
  return {
    code: typeof r.status === 'number' ? r.status : 1,
    out: `${r.stdout || ''}${r.stderr || ''}`.trim(),
    error: r.error ? String(r.error.message || r.error) : ''
  };
}

function currentBranch() {
  const r = runGit(['rev-parse', '--abbrev-ref', 'HEAD'], 15000);
  const b = r.code === 0 ? r.out.split(/\r?\n/).pop().trim() : '';
  return b && b !== 'HEAD' ? b : 'main';
}

function sanitizeRemote(url) {
  return String(url || '').replace(/\/\/[^/@\s]+@/, '//').trim();
}

function remoteUrl() {
  const r = runGit(['remote', 'get-url', 'origin'], 15000);
  return r.code === 0 ? sanitizeRemote(r.out.split(/\r?\n/)[0]) : '';
}

function readPublishedUpdatedAt() {
  try {
    const s = fs.readFileSync(SITE_DATA_PATH, 'utf8');
    const m = s.match(/"updatedAt"\s*:\s*"([^"]+)"/);
    return m ? m[1] : '';
  } catch (_) {
    return '';
  }
}

function hasPendingYayinChanges() {
  const r = runGit(['status', '--porcelain', '--', 'yayin', 'netlify.toml'], 15000);
  return r.code === 0 && r.out.length > 0;
}

/* ------------------------------------------------------- yayin verisi denetimi */
function validateSiteDataJs(text) {
  if (typeof text !== 'string') throw new Error('siteDataJs metni eksik.');
  if (text.length < 80 || text.length > MAX_SITE_DATA_CHARS) throw new Error('Yayın verisi boyutu geçersiz.');
  if (!/window\.BENSZ_PUBLISHED_DATA\s*=\s*\{/.test(text)) {
    throw new Error('Yayın verisi window.BENSZ_PUBLISHED_DATA = { ... } biçiminde değil.');
  }
  const forbidden = ['studioPinHash', 'hideEditorFromVisitors', 'bensz_owner_auth', 'bensz_github_publish', 'github_pat_', 'ghp_', 'gho_', 'ghs_'];
  for (const token of forbidden) {
    if (text.includes(token)) throw new Error(`Yayın verisinde özel alan bulundu: ${token}`);
  }
  const box = {};
  try {
    vm.runInNewContext(text, { window: box }, { timeout: 4000 });
  } catch (e) {
    throw new Error(`Yayın verisi çalıştırılamadı: ${e.message}`);
  }
  const data = box.BENSZ_PUBLISHED_DATA;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Yayın verisi nesne değil.');
  if (!data.site || typeof data.site !== 'object') throw new Error('Yayın verisinde site bölümü yok.');
  if (!data.design || typeof data.design !== 'object') throw new Error('Yayın verisinde design bölümü yok.');
  if (!Array.isArray(data.projects)) throw new Error('Yayın verisinde projects listesi yok.');
  return data;
}

function restoreSiteData(prevContent) {
  if (prevContent == null) {
    try { fs.rmSync(SITE_DATA_PATH, { force: true }); } catch (_) {}
  } else {
    try { fs.writeFileSync(SITE_DATA_PATH, prevContent, 'utf8'); } catch (_) {}
  }
  runNode('scripts/build-public-site.cjs');
}

/* --------------------------------------------------------------- yayinlama */
async function handlePublish(req, res) {
  let body;
  try {
    body = JSON.parse(await readBody(req, MAX_BODY_BYTES));
  } catch (e) {
    sendJson(res, 400, { ok: false, error: `İstek okunamadı: ${e.message}` });
    return;
  }
  let data;
  try {
    data = validateSiteDataJs(body && body.siteDataJs);
  } catch (e) {
    sendJson(res, 422, { ok: false, error: e.message });
    return;
  }
  const branch = currentBranch();
  const remote = remoteUrl();
  if (!remote) {
    sendJson(res, 500, { ok: false, error: 'Bu klasörde tanımlı "origin" uzak deposu yok.' });
    return;
  }

  const prevContent = fs.existsSync(SITE_DATA_PATH) ? fs.readFileSync(SITE_DATA_PATH, 'utf8') : null;
  const tmpPath = `${SITE_DATA_PATH}.tmp-${process.pid}`;
  try {
    fs.writeFileSync(tmpPath, String(body.siteDataJs), 'utf8');
    fs.renameSync(tmpPath, SITE_DATA_PATH);
  } catch (e) {
    try { fs.rmSync(tmpPath, { force: true }); } catch (_) {}
    sendJson(res, 500, { ok: false, error: `site-data.js yazılamadı: ${e.message}` });
    return;
  }

  // 1) Yayin paketini derle
  const build = runNode('scripts/build-public-site.cjs');
  if (build.code !== 0) {
    restoreSiteData(prevContent);
    sendJson(res, 500, { ok: false, error: `Yayın paketi derlenemedi: ${(build.out || build.error).slice(-600)}` });
    return;
  }

  // 2) Dogrula (sizinti / SEO / butce kontrolleri)
  const verify = runNode('scripts/verify-build.cjs', 120000);
  if (verify.code !== 0) {
    const fails = (verify.out || '').split(/\r?\n/).filter((l) => l.includes('[FAIL]')).slice(0, 8).join(' | ');
    restoreSiteData(prevContent);
    sendJson(res, 500, { ok: false, error: `Doğrulama başarısız, yayın geri alındı: ${fails || (verify.out || verify.error).slice(-500)}` });
    return;
  }

  // 3) Yalnizca yayin/ + netlify.toml degisikliklerini kaydet
  const add = runGit(['add', '-A', '--', 'yayin', 'netlify.toml'], 60000);
  if (add.code !== 0) {
    sendJson(res, 500, { ok: false, error: `git add başarısız: ${add.out.slice(-400)}` });
    return;
  }
  const diff = runGit(['diff', '--cached', '--quiet'], 30000);
  if (diff.code === 0) {
    const head = runGit(['rev-parse', '--short', 'HEAD'], 15000);
    sendJson(res, 200, { ok: true, unchanged: true, commit: head.out.trim(), branch, remote, updatedAt: data.updatedAt || '' });
    return;
  }

  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const custom = String((body && body.message) || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 100);
  const msg = `${custom || 'Stüdyo yayını: site içeriği güncellendi'} (${stamp} UTC)\n\nKaynak: özel stüdyo (tek tıkla yayın). Yönetim kodu ve düzenleme araçları yayın paketine dahil edilmedi.`;
  const msgFile = path.join(os.tmpdir(), `bensz-studio-commit-${process.pid}.txt`);
  fs.writeFileSync(msgFile, msg, 'utf8');
  const commit = runGit(['commit', '-F', msgFile], 60000);
  try { fs.rmSync(msgFile, { force: true }); } catch (_) {}
  if (commit.code !== 0) {
    sendJson(res, 500, { ok: false, error: `git commit başarısız: ${commit.out.slice(-400)}` });
    return;
  }

  let push = runGit(['push', 'origin', branch], 180000);
  if (push.code !== 0) {
    // Uzak depo ilerideyse once rebase et, sonra tekrar dene
    const pull = runGit(['pull', '--rebase', '--autostash', 'origin', branch], 180000);
    if (pull.code === 0) push = runGit(['push', 'origin', branch], 180000);
  }
  if (push.code !== 0) {
    sendJson(res, 502, { ok: false, error: `Değişiklikler kaydedildi ancak GitHub'a gönderilemedi: ${push.out.slice(-500)}` });
    return;
  }

  const head = runGit(['rev-parse', '--short', 'HEAD'], 15000);
  const changed = runGit(['show', '--name-only', '--format=', 'HEAD'], 15000);
  sendJson(res, 200, {
    ok: true,
    unchanged: false,
    commit: head.out.trim(),
    branch,
    remote,
    updatedAt: data.updatedAt || '',
    files: changed.out.split(/\r?\n/).filter(Boolean)
  });
}

function handleSync(req, res) {
  const branch = currentBranch();
  const pull = runGit(['pull', '--ff-only', 'origin', branch], 180000);
  if (pull.code !== 0) {
    sendJson(res, 502, { ok: false, error: `GitHub'dan çekilemedi: ${pull.out.slice(-400)}` });
    return;
  }
  sendJson(res, 200, { ok: true, output: pull.out.slice(-300), updatedAt: readPublishedUpdatedAt() });
}

function handleStatus(req, res) {
  sendJson(res, 200, {
    ok: true,
    app: 'bensz-studio-server',
    port: PORT,
    branch: currentBranch(),
    remote: remoteUrl(),
    pendingChanges: hasPendingYayinChanges(),
    updatedAt: readPublishedUpdatedAt()
  });
}

/* --------------------------------------------------------------- statik sunum */
function serveStatic(req, res, urlPath) {
  let cleanRel;
  try {
    cleanRel = decodeURIComponent(urlPath);
  } catch (_) {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }
  const filePath = path.resolve(ROOT, cleanRel.replace(/^\/+/, '') || 'index.html');
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  let target = filePath;
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store'
  });
  fs.createReadStream(target).pipe(res);
}

/* ------------------------------------------------------------------- sunucu */
const server = http.createServer(async (req, res) => {
  const host = String(req.headers.host || '');
  if (!ALLOWED_HOSTS.has(host)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden host');
    return;
  }
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath.startsWith('/__studio/')) {
    const action = urlPath.slice('/__studio/'.length);
    if (action === 'status' && req.method === 'GET') {
      handleStatus(req, res);
      return;
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Yöntem desteklenmiyor.' });
      return;
    }
    const origin = String(req.headers.origin || '');
    const ctype = String(req.headers['content-type'] || '').toLowerCase();
    if (!ALLOWED_ORIGINS.has(origin)) {
      sendJson(res, 403, { ok: false, error: 'Geçersiz Origin.' });
      return;
    }
    if (!ctype.includes('application/json')) {
      sendJson(res, 415, { ok: false, error: 'Yalnızca application/json kabul edilir.' });
      return;
    }
    if (action === 'publish') {
      try { await handlePublish(req, res); } catch (e) { sendJson(res, 500, { ok: false, error: String(e.message || e) }); }
      return;
    }
    if (action === 'sync') {
      try { handleSync(req, res); } catch (e) { sendJson(res, 500, { ok: false, error: String(e.message || e) }); }
      return;
    }
    sendJson(res, 404, { ok: false, error: 'Bilinmeyen işlem.' });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    res.end('Method not allowed');
    return;
  }
  serveStatic(req, res, urlPath);
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(`[studio] HATA: ${PORT} portu kullanımda. Başka bir port için: node scripts/studio-server.cjs 8789`);
  } else {
    console.error('[studio] HATA:', err && err.message ? err.message : err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`[studio] Özel stüdyo -> http://localhost:${PORT}/`);
  console.log(`[studio] Yayın uç noktası: POST /__studio/publish (yalnızca bu bilgisayardan, Origin denetimli)`);
  console.log(`[studio] GitHub deposu: ${remoteUrl() || '(origin yok)'} · dal: ${currentBranch()}`);
  console.log(`[studio] Not: Bu sunucu yalnızca 127.0.0.1'e bağlanır; yayına yalnızca yayin/ klasörü gider.`);
});
