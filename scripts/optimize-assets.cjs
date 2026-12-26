'use strict';

/*
 * Bensz Mimarlık — görsel ve yazı tipi varlıklarını optimize eder.
 * Kaynak: assets/*.jpg|jpeg|png (orijinaller korunur)
 * Çıktı:  assets/optimized/<ad>-<genişlik>.{avif,webp,jpg} + image-manifest.json
 *
 * Çalıştırma:  npm run assets   (veya npm run build içinde otomatik)
 * Manifest, build-public-site.cjs tarafından yayin/image-manifest.js dosyasına gömülür.
 * Sharp kurulu değilse veya kaynak yoksa mevcut çıktılarla devam eder.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const assetsDir = path.join(root, 'assets');
const outDir = path.join(assetsDir, 'optimized');
const fontsDir = path.join(assetsDir, 'fonts');
const manifestPath = path.join(outDir, 'image-manifest.json');

const WIDTH_CANDIDATES = [480, 768, 1024, 1344];
const IMAGE_EXT = /\.(jpe?g|png)$/i;

function targetWidths(sourceWidth) {
  const widths = WIDTH_CANDIDATES.filter((w) => w < sourceWidth - 40);
  widths.push(sourceWidth);
  return [...new Set(widths)].sort((a, b) => a - b);
}

function rel(p) {
  return path.relative(root, p).split(path.sep).join('/');
}

function loadManifest() {
  try {
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (_) {
    return {};
  }
}

function entryComplete(entry) {
  if (!entry || !entry.widths || !entry.widths.length) return false;
  return entry.widths.every((w) =>
    ['avif', 'webp', 'jpg'].every((fmt) => {
      const p = entry[fmt] && entry[fmt][w];
      return p && fs.existsSync(path.join(root, p));
    })
  );
}

function copyFonts() {
  const fontFiles = [
    ['@fontsource-variable/inter', 'files/inter-latin-ext-wght-normal.woff2'],
    ['@fontsource-variable/inter', 'files/inter-latin-wght-normal.woff2'],
    ['@fontsource-variable/inter', 'files/inter-latin-ext-wght-italic.woff2'],
    ['@fontsource-variable/inter', 'files/inter-latin-wght-italic.woff2'],
    ['@fontsource-variable/caveat', 'files/caveat-latin-ext-wght-normal.woff2'],
    ['@fontsource-variable/caveat', 'files/caveat-latin-wght-normal.woff2']
  ];
  fs.mkdirSync(fontsDir, { recursive: true });
  let copied = 0;
  for (const [pkg, file] of fontFiles) {
    const src = path.join(root, 'node_modules', ...pkg.split('/'), ...file.split('/'));
    const dest = path.join(fontsDir, path.basename(file));
    if (!fs.existsSync(src)) continue;
    if (fs.existsSync(dest) && fs.statSync(dest).size === fs.statSync(src).size) continue;
    fs.copyFileSync(src, dest);
    copied += 1;
  }
  return copied;
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const copiedFonts = copyFonts();
  if (copiedFonts) console.log(`[assets] ${copiedFonts} yazı tipi dosyası kopyalandı.`);

  if (!fs.existsSync(assetsDir)) {
    console.warn('[assets] assets/ klasörü yok; görsel optimizasyonu atlandı.');
    return;
  }

  let sharp;
  try {
    sharp = require('sharp');
  } catch (err) {
    if (fs.existsSync(manifestPath)) {
      console.warn('[assets] sharp bulunamadı; mevcut optimize görseller kullanılacak. (npm install çalıştırın)');
      return;
    }
    throw new Error('sharp paketi kurulu değil. Önce "npm install" çalıştırın.');
  }

  const files = fs.readdirSync(assetsDir).filter((f) => IMAGE_EXT.test(f)).sort();
  if (!files.length) {
    console.warn('[assets] Optimize edilecek JPG/PNG görsel bulunamadı.');
    return;
  }

  const oldManifest = loadManifest();
  const manifest = {};
  let generated = 0;
  let skipped = 0;
  let totalBytes = { src: 0, out: 0 };

  for (const file of files) {
    const inputPath = path.join(assetsDir, file);
    const base = path.parse(file).name;
    const srcStat = fs.statSync(inputPath);
    const prev = oldManifest[file];
    const prevFresh = prev && prev.sourceMtime === Math.round(srcStat.mtimeMs) && prev.sourceBytes === srcStat.size;
    if (prevFresh && entryComplete(prev)) {
      manifest[file] = prev;
      skipped += 1;
      const largest = prev.widths[prev.widths.length - 1];
      totalBytes.src += srcStat.size;
      totalBytes.out += fs.statSync(path.join(root, prev.webp[largest])).size;
      continue;
    }

    const image = sharp(inputPath).rotate();
    const meta = await image.metadata();
    const width = meta.width;
    const height = meta.height;
    if (!width || !height) {
      console.warn(`[assets] ${file}: boyut okunamadı, atlanıyor.`);
      continue;
    }
    const widths = targetWidths(width);
    const entry = { width, height, widths, avif: {}, webp: {}, jpg: {}, sourceBytes: srcStat.size, sourceMtime: Math.round(srcStat.mtimeMs) };
    let largestWebpBytes = 0;

    for (const w of widths) {
      const h = Math.max(1, Math.round((height * w) / width));
      const resize = () => sharp(inputPath).rotate().resize({ width: w, height: h, fit: 'cover', withoutEnlargement: true });

      const avifName = `${base}-${w}.avif`;
      const webpName = `${base}-${w}.webp`;
      const jpgName = `${base}-${w}.jpg`;

      await resize().avif({ quality: 52, effort: 4 }).toFile(path.join(outDir, avifName));
      await resize().webp({ quality: 76, effort: 4 }).toFile(path.join(outDir, webpName));
      await resize().jpeg({ quality: 80, mozjpeg: true, progressive: true }).toFile(path.join(outDir, jpgName));

      entry.avif[w] = rel(path.join(outDir, avifName));
      entry.webp[w] = rel(path.join(outDir, webpName));
      entry.jpg[w] = rel(path.join(outDir, jpgName));

      if (w === widths[widths.length - 1]) largestWebpBytes = fs.statSync(path.join(outDir, webpName)).size;
    }

    manifest[file] = entry;
    generated += 1;
    totalBytes.src += srcStat.size;
    totalBytes.out += largestWebpBytes;
    const avifLargest = fs.statSync(path.join(root, entry.avif[widths[widths.length - 1]])).size;
    const jpgLargest = fs.statSync(path.join(root, entry.jpg[widths[widths.length - 1]])).size;
    console.log(
      `[assets] ${file.padEnd(36)} ${width}x${height} → ${widths.join('/')} px | en büyük: JPG ${(jpgLargest / 1024).toFixed(0)}KB · WebP ${(largestWebpBytes / 1024).toFixed(0)}KB · AVIF ${(avifLargest / 1024).toFixed(0)}KB`
    );
  }

  /* Sosyal paylaşım görseli (1200x630) */
  const ogSource = ['hero-pavilion.jpg', 'project-aegean-courtyard.jpg'].find((n) =>
    fs.existsSync(path.join(assetsDir, n))
  );
  if (ogSource) {
    const ogBuf = await sharp(path.join(assetsDir, ogSource))
      .resize({ width: 1200, height: 630, fit: 'cover', position: 'centre' })
      .jpeg({ quality: 80, mozjpeg: true, progressive: true })
      .toBuffer();
    fs.writeFileSync(path.join(outDir, 'og-image.jpg'), ogBuf);
    console.log(`[assets] og-image.jpg (1200x630) → ${(ogBuf.length / 1024).toFixed(0)}KB`);
  }

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(
    `[assets] ${generated} görsel üretildi, ${skipped} görsel önbellekten kullanıldı. ` +
      `Kaynak ${(totalBytes.src / 1024 / 1024).toFixed(2)} MB → en büyük WebP toplamı ${(totalBytes.out / 1024 / 1024).toFixed(2)} MB.`
  );
}

main().catch((err) => {
  console.error('[assets] Hata:', err && err.message ? err.message : err);
  process.exit(1);
});
