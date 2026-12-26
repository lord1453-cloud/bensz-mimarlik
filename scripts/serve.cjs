'use strict';

/*
 * Bensz Mimarlık — Basit Yerel Statik Sunucu
 * Kullanım: node scripts/serve.cjs [klasör] [port]
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.join(__dirname, '..');
const targetArg = process.argv[2] || 'yayin';
const port = Number(process.argv[3] || 8787);
const baseDir = path.resolve(rootDir, targetArg);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff'
};

if (!fs.existsSync(baseDir)) {
  console.error(`[serve] Klasör bulunamadı: ${baseDir}`);
  process.exit(1);
}

const server = http.createServer((req, res) => {
  const rawUrl = decodeURIComponent((req.url || '/').split('?')[0]);
  const cleanRel = rawUrl.replace(/^\/+/, '');
  let filePath = path.resolve(baseDir, cleanRel || 'index.html');

  if (!filePath.startsWith(baseDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    const notFound = path.join(baseDir, '404.html');
    if (fs.existsSync(notFound)) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(notFound).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[serve] ${path.relative(rootDir, baseDir) || '.'} -> http://127.0.0.1:${port}/`);
});
