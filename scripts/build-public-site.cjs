#!/usr/bin/env node
/* ==========================================================================
   Bensz Mimarlık — Yayin paketi ureticisi (tek dogru yayin yolu)
   --------------------------------------------------------------------------
   Kullanim:
     npm run build            -> yayin/ klasorunu bastan uretir
     npm run build -- --check -> sadece kontrol (diff bildirir, dosya yazmaz)

   Yaptigi:
     1) site-defaults.js + yayin/site-data.js birlestirilir (owner verisi korunur)
     2) index.html: @private:* blogleri silinir, SEO/OG/JSON-LD/LCP "pisirilir"
     3) app.js: @public:strip blogleri silinir (duzenleme publigi pakete girmez)
     4) Görseller: assets/optimized (manifest + AVIF/WebP/JPG + og-image) kopyalanir
     5) Her proje icin statik URL: yayin/proje/<slug>/index.html
     6) sitemap.xml, robots.txt, 404.html, _headers, netlify.toml, _redirects
     7) Yayin dosyalarinda owner token kontrolu (sizinti olmamali)

   NOT: yayin/site-data.js owner verisidir; bu script onu HICBIR ZAMAN degistirmez.
   ========================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'yayin');
const CHECK_ONLY = process.argv.includes('--check');
const writeHostConfig = !process.argv.includes('--no-host');

const OPTIMIZED_DIR = 'assets/optimized';
const FONTS_DIR = 'assets/fonts';
const FALLBACK_OG = 'assets/optimized/og-image.jpg';

/* ------------------------------------------------------------------ utils */
const esc = (s) => String(s == null ? '' : s)
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const abs = (...p) => path.join(ROOT, ...p);
const read = (...p) => fs.readFileSync(abs(...p), 'utf8');
const exists = (...p) => fs.existsSync(abs(...p));
const relPos = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const toPos = (p) => String(p).split(path.sep).join('/');

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function deepMerge(base, patch) {
  if (!isPlainObject(base) || !isPlainObject(patch)) {
    return isPlainObject(patch) ? deepMerge(structuredCloneDefaults(base), patch) : patch;
  }
  const out = {};
  const keys = new Set([...Object.keys(base), ...Object.keys(patch)]);
  for (const key of keys) {
    if (!(key in patch)) { out[key] = base[key]; continue; }
    if (!(key in base)) { out[key] = patch[key]; continue; }
    out[key] = isPlainObject(base[key]) && isPlainObject(patch[key])
      ? deepMerge(base[key], patch[key])
      : patch[key];
  }
  return out;
}

const structuredCloneDefaults = (v) => (isPlainObject(v) ? JSON.parse(JSON.stringify(v)) : v);

/* Bir HTML marker blogunu (aciklama + icerik + kapanis) tamamen siler */
function removeMarkerRegions(html, prefix) {
  return replaceMarkerRegions(html, prefix, () => '');
}

/* Bir HTML marker blogunun sadece yorum etiketlerini siler, icerigi korur */
function unwrapMarkerRegions(html, prefix) {
  return replaceMarkerRegions(html, prefix, (pair) => html.slice(pair.openEnd, pair.end));
}

/* JS yorum marker bloklarini siler (@public:strip ... @public:strip-end) */
function stripJsRegions(js) {
  const re = /^[ \t]*\/\*\s*@public:strip-start\b[^\n]*?\*\/[\s\S]*?^[ \t]*\/\*\s*@public:strip-end\s*\*\/[ \t]*\r?\n/gim;
  let out = js.replace(re, '');
  const apiRe = /^[ \t]*\/\*\s*@public:private-api-start\b[^\n]*?\*\/[\s\S]*?^[ \t]*\/\*\s*@public:private-api-end\s*\*\/[ \t]*\r?\n/gim;
  out = out.replace(apiRe, '');
  const leftover = [...out.matchAll(/@public:(strip-start|strip-end|private-api-start|private-api-end)/g)].length;
  if (leftover) throw new Error(`app.js icinde esleşmeyen @public:strip marker'i var (${leftover})`);
  return out;
}

/* Herkese acik cikti: duzenleme kancalarini (data-editable / data-image-slot) tamamen siler.
   Bu ozellikler yalnizca ozel studyoda (initInlineEditor) kullanilir; yayinda bosuna iz birakmaz. */
function stripEditHooks(text) {
  return String(text)
    .replace(/[ \t]+data-editable="[^"]*"/g, '')
    .replace(/[ \t]+data-image-slot="[^"]*"/g, '');
}

/**
 * HTML yorum marker bloklarini tarar.
 * Marker tarzi: '<!-- @ad:start attr="..." --> ... <!-- @ad-end -->'
 * (capaci closer olarak '<!-- @ad:end -->' de kabul edilir).
 * Yorum govdesindeki aciklama metni tire/icerebilir, bu yuzden regex yerine
 * once yorum sinirlari taranir, sonra token esitligi kontrol edilir.
 * Donen: [{ start, end, openEnd, name, attrs, raw }]
 *   start   -> acan yorumun '<!--' indeksi, end -> kapatan yorumun '<!--' indeksi
 *   openEnd -> acan yorumun bittigi indeks (blok icerigi buradan baslar)
 */
function findMarkerPairs(html, prefix) {
  const openTokens = [`${prefix}:start`, `${prefix}-start`];
  const closeTokens = [`${prefix}-end`, `${prefix}:end`];
  const commentRe = /<!--[\s\S]*?-->/g;

  const pairs = [];
  let open = null;
  let match;
  while ((match = commentRe.exec(html)) !== null) {
    const body = match[0].slice(4, -3);
    const token = body.match(/^\s*(@?[A-Za-z0-9:_-]+)/);
    const name = token ? token[1] : '';
    if (openTokens.includes(name)) {
      if (open) throw new Error(`Ice ice marker blogu: ${name}`);
      open = {
        start: match.index,
        openEnd: match.index + match[0].length,
        attrsRaw: body.slice(token[0].length),
      };
    } else if (closeTokens.includes(name)) {
      if (!open) throw new Error(`Aci olmayan marker kapanisi: ${name}`);
      pairs.push({
        start: open.start,
        end: match.index,
        closeEnd: match.index + match[0].length,
        openEnd: open.openEnd,
        name,
        attrs: parseAttrs(open.attrsRaw),
        raw: html.slice(open.start, match.index + match[0].length),
      });
      open = null;
    }
  }
  if (open) throw new Error(`Esleşmeyen marker: ${prefix}`);
  return pairs;
}

function parseAttrs(raw) {
  const attrs = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(String(raw || '')))) attrs[m[1]] = m[2];
  return attrs;
}

/** Marker bloklarini (marker yorumlari dahil) yeniden yazar: replace(blok, attrs) dondurlur. */
function replaceMarkerRegions(html, prefix, replace) {
  const pairs = findMarkerPairs(html, prefix);
  if (!pairs.length) return html;
  let out = '';
  let cursor = 0;
  for (const p of pairs) {
    out += html.slice(cursor, p.start);
    out += replace(p.raw, p.attrs);
    cursor = p.closeEnd;
  }
  return out + html.slice(cursor);
}

function normalizeUrlInput(v) {
  const raw = String(v || '').trim();
  if (!raw) return '';
  try {
    return new URL(raw).toString();
  } catch {
    return '';
  }
}

// Sema alanlarina yalnizca gercek bir e-posta gecerse yazilir; bos/eksik alan
// "mailto:" gibi kirik bir cerceve uretmesin.
function normalizeEmailInput(v) {
  const raw = String(v || '').trim();
  if (!raw || raw.includes('${')) return '';
  return /^[^\s@]+@[^\s@.]+\.[^\s@]{2,}$/.test(raw) ? raw : '';
}

/* ------------------------------------------------------- veri + manifest */
function loadSharedDefaults() {
  const src = read('site-defaults.js');
  const box = {};
  vm.runInNewContext(src, { window: box });
  const d = box.BENSZ_SITE_DEFAULTS;
  if (!d || !d.DEFAULT_SITE_DATA) throw new Error('site-defaults.js yuklenemedi');
  return d;
}

function loadOwnerData(defaults) {
  const jsonFile = abs('data', 'icerik.json');
  const fallback = JSON.parse(JSON.stringify(defaults.DEFAULT_SITE_DATA));
  if (fs.existsSync(jsonFile)) {
    const source = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
    if (!source || typeof source !== 'object' || !source.site || !Array.isArray(source.projects)) {
      throw new Error('data/icerik.json semasi gecersiz');
    }
    return { data: deepMerge(fallback, source), created: false };
  }
  const file = path.join(OUT, 'site-data.js');
  if (!fs.existsSync(file)) return { data: fallback, created: true };
  const box = {};
  try {
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), { window: box });
  } catch (e) {
    throw new Error(`yayin/site-data.js okunamadi: ${e.message}`);
  }
  const raw = box.BENSZ_PUBLISHED_DATA;
  if (!raw || typeof raw !== 'object') return { data: fallback, created: false };
  return { data: deepMerge(fallback, raw), created: false };
}

function loadManifest() {
  const file = abs(OPTIMIZED_DIR, 'image-manifest.json');
  if (!fs.existsSync(file)) {
    throw new Error('assets/optimized/image-manifest.json yok — once `npm run assets` calistirin.');
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/* ------------------------------------------------------------- SEO helpers */
function siteBaseUrl(site, manifestStamp) {
  const fromEnv = normalizeUrlInput(process.env.BENSZ_SITE_URL);
  const fromData = normalizeUrlInput(site.siteUrl);
  const base = fromEnv || fromData || 'https://benszmimarlik.com';
  const url = new URL(base);
  url.hash = '';
  url.search = manifestStamp ? `v=${manifestStamp}` : '';
  return url.origin + url.pathname.replace(/\/$/, '');
}

function absUrl(base, assetPath) {
  const p = toPos(assetPath || '');
  if (/^(https?:)?\/\//.test(p) || p.startsWith('data:')) return p.startsWith('//') ? 'https:' + p : p;
  return base + '/' + p.replace(/^\/+/, '');
}

function pickOgImage(site, manifest) {
  const candidates = [
    site.ogImage,
    exists(OPTIMIZED_DIR, 'og-image.jpg') ? FALLBACK_OG : '',
    manifest['hero-pavilion.jpg'] ? `${OPTIMIZED_DIR}/hero-pavilion-1344.jpg` : '',
    site.home && site.home.heroImg,
    exists('assets', 'hero-pavilion.jpg') ? 'assets/hero-pavilion.jpg' : 'assets/project-aegean-courtyard.jpg'
  ];
  for (const c of candidates) {
    const v = String(c || '').trim();
    if (!v || v.startsWith('data:') || /^https?:/.test(v)) {
      if (/^https?:/.test(v)) return v;
      continue;
    }
    const rel = v.replace(/^\/+/, '');
    if (exists(...rel.split('/'))) return rel;
  }
  return 'assets/hero-pavilion.jpg';
}

function firstLcpImage(state, manifest) {
  const tiles = (state.home && Array.isArray(state.home.tiles)) ? state.home.tiles : [];
  const priority = tiles.find((t) => t && (t.fetchPriority === 'high' || t.id === 'home.centerTop')) || tiles[0];
  let src = priority && priority.img ? String(priority.img) : '';
  if (!src || src.startsWith('data:')) src = 'assets/draft-kaleici-interior.jpg';
  if (/^https?:/.test(src)) return null;

  const key = toPos(src).split('/').pop();
  const entry = manifest[key];
  if (!entry) {
    return { src: toPos(src), type: guessType(toPos(src)), srcset: null, sizes: null };
  }
  const widest = entry.widths[entry.widths.length - 1];
  const dir = OPTIMIZED_DIR;
  const srcset = entry.widths
    .map((w) => `${dir}/${base(key)}-${w}.avif ${w}w`)
    .filter((u, i) => fs.existsSync(abs(...`${entry.widths[i] ? dir : dir}`.split('/'))) || true)
    .join(', ');
  const sizesAttr = '(max-width: 720px) 100vw, (max-width: 1080px) 50vw, 34vw';
  return {
    src: `${dir}/${base(key)}-${widest}.avif`,
    type: 'image/avif',
    srcset,
    sizes: sizesAttr
  };
}

function baseOf(file) { return file.replace(/\.[a-z0-9]+$/i, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-'); }
function base(key) { return baseOf(key); }

function guessType(p) {
  const ext = path.extname(toPos(p)).toLowerCase();
  return ext === '.png' ? 'image/png'
    : ext === '.webp' ? 'image/webp'
    : ext === '.avif' ? 'image/avif'
    : ext === '.svg' ? 'image/svg+xml'
    : 'image/jpeg';
}

function slugify(value, fallback = 'proje') {
  const map = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
  const s = String(value || '')
    .toLowerCase()
    .replace(/[çğıöşüâîû]/g, (c) => map[c] || c)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || fallback;
}

function stripHtmlText(html, limit = 300) {
  const text = String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 120 ? cut.slice(0, lastSpace) : cut).replace(/[,.;:\s]+$/, '') + '…';
}

function projectSummary(project) {
  return stripHtmlText(project.summary || project.short || '', 300);
}

/* -------------------------------------------------------- head/SEO blocks */
function buildHead({ state, site, themePreset, baseUrl, ogImageAbs, ogImageRel, lcp, canonical, noIndex }) {
  // Alan adları site-defaults.js'teki gerçek anahtarlardır: htmlTitle / brandName / metaDescription.
  const brand = site.brandName || site.signatureWord || 'Bensz Mimarlık';
  const title = esc(site.htmlTitle || brand);
  const descRaw = stripHtmlText(site.metaDescription || '', 200) ||
    `${brand}: mimari ve mekânsal tasarım stüdyosu.`;
  const desc = esc(descRaw);
  // canonical (slash'sız) ile og:url (klasör kökü) ayrımı: sosyal paylaşım doğrulayıcıları
  // genelde tam kök adresini ister.
  const ogUrl = canonical === baseUrl ? baseUrl + '/' : canonical;
  const designCfg = (state && state.design) || {};
  const themeColor = designCfg.bg || (themePreset && themePreset.bg) || '#FAF9F6';
  const img = ogImageAbs;

  const lcpTag = lcp
    ? `<link rel="preload" as="image" href="${esc(lcp.src)}"${lcp.srcset ? ` imagesrcset="${esc(lcp.srcset)}" imagesizes="${esc(lcp.sizes || '100vw')}"` : ''} type="${esc(lcp.type)}" fetchpriority="high">`
    : '';

  // Yalnizca DOGRULANABILIR alanlar yayinlanir: kurucusunun yanlis veri eklememesi icin
  // foundingDate / calisan sayisi / hizmet bolgesi gibi uydurma alanlar bilerek yok.
  const socials = [normalizeUrlInput(((state && state.media) || {}).instagram)].filter(Boolean);
  const locality = stripHtmlText((((state && state.atolye) || {}).location || ''), 60);
  const recipientEmail = normalizeEmailInput(((state && state.contact) || {}).recipientEmail || '');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: brand,
    alternateName: site.signatureWord && site.signatureWord !== brand ? site.signatureWord : undefined,
    description: descRaw,
    url: baseUrl + '/',
    email: recipientEmail || undefined,
    logo: absUrl(baseUrl, site.favicon || 'assets/logo.svg'),
    sameAs: socials.length ? socials : undefined,
    address: locality ? { '@type': 'PostalAddress', addressLocality: locality } : undefined,
    contactPoint: recipientEmail
      ? {
          '@type': 'ContactPoint',
          contactType: 'customer service',
          email: recipientEmail,
          availableLanguage: ['Turkish', 'English']
        }
      : undefined
  };

  const lines = [
    `<title>${title}</title>`,
    `<meta name="description" content="${desc}">`,
    `<meta name="theme-color" content="${esc(themeColor)}">`,
    `<meta name="robots" content="${noIndex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}">`,
    `<link rel="canonical" href="${esc(canonical)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(brand)}">`,
    `<meta property="og:locale" content="tr_TR">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${desc}">`,
    `<meta property="og:url" content="${esc(ogUrl)}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(brand)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${desc}">`,
    `<meta name="twitter:image" content="${esc(img)}">`,
    ogImageRel ? `<link rel="preload" as="image" href="${esc(ogImageRel)}" fetchpriority="low">` : '',
    lcpTag,
    `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`
  ];
  return lines.filter(Boolean).map((l) => '  ' + l).join('\n');
}

/* ------------------------------------------------------------ index build */
const PRIVATE_MARKERS = [
  '@private:noindex',
  '@private:banner',
  '@private:dock',
  '@private:owner-gate',
  '@private:studio-css',
  '@private:studio-js'
];

function buildIndexHtml({ headBlock, scriptsBlock }) {
  let html = read('templates/public-index.html');

  for (const prefix of PRIVATE_MARKERS) {
    html = removeMarkerRegions(html, prefix);
  }

  const hasSeoMarker = findMarkerPairs(html, '@seo').length > 0;
  const hasScriptsMarker = findMarkerPairs(html, '@scripts').length > 0;
  if (hasSeoMarker !== hasScriptsMarker) {
    throw new Error('Yayin sablonunda SEO ve scripts markerlari birlikte bulunmali');
  }
  if (hasSeoMarker) {
    html = replaceMarkerRegions(html, '@seo', () => headBlock);
    html = replaceMarkerRegions(html, '@scripts', () => scriptsBlock);
  }
  /* LCP preloadu public surumde buildHead uretiyor; sabit satiri kaldir */
  html = html.replace(/^[ \t]*<!--\s*@lcp-preload\b[^\n]*-->\r?\n?/m, '');

  if (/@(private|seo|scripts|lcp-preload)\b/.test(html)) {
    throw new Error('index.html public cikisinda marker yorumu kaldi');
  }

  /* Public mod bayragi (inline): app.js bunu okur */
  if (!html.includes('window.BENSZ_PUBLIC_SITE')) {
    html = html.replace('</body>', '  <script>window.BENSZ_PUBLIC_SITE = true;</script>\n</body>');
  }
  return html;
}

function publicScriptsBlock() {
  return [
    '<script src="site-defaults.js"></script>',
    '<script src="image-manifest.js"></script>',
    '<script src="app.js" defer></script>'
  ].join('\n');
}

/* --------------------------------------------------------- static pages */
function projectSpecsTable(p) {
  const rows = (Array.isArray(p.specs) ? p.specs : [])
    .map((s) => `<tr><th scope="row">${esc(s && s.k)}</th><td>${esc(s && s.v)}</td></tr>`)
    .join('');
  return rows ? `<table class="static-specs"><tbody>${rows}</tbody></table>` : '';
}

function staticPageShell({ title, desc, canonical, ogImage, bodyHtml, assetsPrefix, cssFile }) {
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Bensz Mimarlık">
<meta property="og:locale" content="tr_TR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<link rel="icon" href="${assetsPrefix}assets/logo.svg" type="image/svg+xml">
<link rel="preload" as="font" href="${assetsPrefix}assets/fonts/inter-latin-wght-normal.woff2" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${assetsPrefix}assets/fonts/fonts.css">
<link rel="stylesheet" href="${assetsPrefix}${cssFile}">
</head>
<body class="static-page">
<a class="skip-link" href="#staticMain">İçeriğe geç</a>
<main id="staticMain" class="static-main" tabindex="-1">
${bodyHtml}
</main>
</body>
</html>
`;
}

function staticStyles() {
  return `:root{--sf:var(--font-serif,'Caveat',cursive);--ss:var(--font-sans,'Inter',system-ui,sans-serif);--ink:#2A2622;--ink-muted:#6B655C;--line:#E7E1D8;--paper:#FBFAF7;--accent:#8C6A4A}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font-family:var(--ss);line-height:1.75;font-size:16px}
img{display:block;max-width:100%;height:auto}
a{color:var(--accent)}
.skip-link{position:fixed;top:10px;left:10px;z-index:50;background:var(--ink);color:#fff;padding:10px 16px;border-radius:10px;transform:translateY(-160%);transition:transform .2s}
.skip-link:focus{transform:none}
.static-main{max-width:840px;margin:0 auto;padding:clamp(20px,4vw,44px) clamp(16px,4vw,32px) 90px}
.static-crumb{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-muted);margin:0 0 18px}
.static-title{font-family:var(--sf);font-size:clamp(38px,7vw,64px);line-height:1.06;margin:0 0 10px;font-weight:400}
.static-meta{color:var(--ink-muted);font-size:14px;margin:0 0 26px}
.static-hero{margin:0 0 28px}
.static-hero img{width:100%;border-radius:16px;border:1px solid var(--line)}
.static-lead{font-size:17px;margin:0 0 26px}
.static-specs{width:100%;border-collapse:collapse;margin:0 0 30px;font-size:14px}
.static-specs th,.static-specs td{text-align:left;padding:10px 0;border-bottom:1px solid var(--line);vertical-align:top}
.static-specs th{width:38%;color:var(--ink-muted);font-weight:500}
.static-shots{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px;margin:0 0 34px}
.static-shots figure{margin:0}
.static-shots figcaption{font-size:12px;color:var(--ink-muted);padding-top:8px}
.static-cta{display:flex;flex-wrap:wrap;gap:12px;margin-top:36px}
.static-cta a{display:inline-block;padding:14px 22px;border-radius:999px;text-decoration:none;font-size:14px}
.static-cta .primary{background:var(--ink);color:var(--paper)}
.static-cta .ghost{border:1px solid var(--line);color:var(--ink)}
.site-foot{margin-top:60px;padding-top:22px;border-top:1px solid var(--line);font-size:13px;color:var(--ink-muted)}
.notfound h1{font-family:var(--sf);font-size:clamp(48px,10vw,88px);margin:0 0 8px}
`;
}

function buildProjectPage(p, ctx) {
  const { baseUrl, ogImageAbs, state } = ctx;
  const slug = p.slug || slugify(p.title);
  const canonical = `${baseUrl}/proje/${slug}/`;
  const title = `${p.title} — ${state.site.name || 'Bensz Mimarlık'}`;
  const desc = projectSummary(p) || `${p.title} proje dosyası — Bensz Mimarlık.`;
  const coverKey = String(p.coverImg || 'assets/hero-pavilion.jpg').split('/').pop().toLowerCase();
  const coverEntry = ctx.manifest[coverKey];
  const dir = 'assets/optimized';
  const coverImg = coverEntry
    ? `<picture>
      <source type="image/avif" srcset="${coverEntry.widths.map((w) => `../../${dir}/${base(coverKey)}-${w}.avif ${w}w`).join(', ')}" sizes="(max-width: 840px) 100vw, 840px">
      <source type="image/webp" srcset="${coverEntry.widths.map((w) => `../../${dir}/${base(coverKey)}-${w}.webp ${w}w`).join(', ')}" sizes="(max-width: 840px) 100vw, 840px">
      <img src="../../${dir}/${base(coverKey)}-${coverEntry.widths[coverEntry.widths.length - 1]}.jpg" width="${coverEntry.width}" height="${coverEntry.height}" alt="${esc(p.title)} — kapak görseli" fetchpriority="high" decoding="async">
    </picture>`
    : `<img src="../../${toPos(p.coverImg || 'assets/hero-pavilion.jpg')}" alt="${esc(p.title)} — kapak görseli" loading="eager" decoding="async">`;

  const shots = (Array.isArray(p.moodboard) ? p.moodboard : [])
    .slice(0, 6)
    .map((m, i) => {
      const key = String((m && m.img) || '').split('/').pop();
      const e = ctx.manifest[key];
      if (!e) return '';
      const w = e.widths[Math.min(2, e.widths.length - 1)];
      return `<figure>
        <picture>
          <source type="image/avif" srcset="${e.widths.map((x) => `../../${dir}/${base(key)}-${x}.avif ${x}w`).join(', ')}" sizes="(max-width: 840px) 100vw, 400px">
          <source type="image/webp" srcset="${e.widths.map((x) => `../../${dir}/${base(key)}-${x}.webp ${x}w`).join(', ')}" sizes="(max-width: 840px) 100vw, 400px">
          <img src="../../${dir}/${base(key)}-${w}.jpg" width="${e.width}" height="${e.height}" alt="${esc((m && m.caption) || (p.title + ' — ' + (i + 1)))}" loading="lazy" decoding="async">
        </picture>
        <figcaption>${esc((m && m.caption) || '')}</figcaption>
      </figure>`;
    })
    .join('');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: p.title,
    description: desc,
    url: canonical,
    image: ogImageAbs,
    dateCreated: p.year || undefined,
    creator: { '@type': 'Organization', name: state.site.name || 'Bensz Mimarlık' },
    about: [p.category, p.location].filter(Boolean),
    keywords: [p.category, p.location, p.year].filter(Boolean).join(', ')
  };

  const body = `  <nav aria-label="Gezinme"><p class="static-crumb"><a href="../../index.html">Ana sayfa</a> · <a href="../../index.html#projeler">Seçili işler</a> · <span aria-current="page">${esc(p.title)}</span></p></nav>
  <header>
    <h1 class="static-title">${esc(p.title)}</h1>
    <p class="static-meta">${esc([p.location, p.category, p.year].filter(Boolean).join(' · '))}</p>
  </header>
  <div class="static-hero">${coverImg}</div>
  <p class="static-lead">${esc(desc)}</p>
  ${projectSpecsTable(p)}
  ${shots ? `<section aria-labelledby="shots-${esc(slug)}"><h2 id="shots-${esc(slug)}">Proje görselleri</h2><div class="static-shots">${shots}</div></section>` : ''}
  <div class="static-cta">
    <a class="primary" href="../../index.html#proje/${esc(slug)}">Projeyi etkileşimli görünümde aç</a>
    <a class="ghost" href="../../index.html#on-gorusme">Birlikte çalışalım</a>
  </div>
  <p class="site-foot">${esc(state.site.name || 'Bensz Mimarlık')} · ${esc(state.site.address || 'İzmir')} · <a href="mailto:${esc(state.site.contactEmail || '')}">${esc(state.site.contactEmail || '')}</a></p>
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`;

  return {
    slug,
    html: staticPageShell({ title, desc, canonical, ogImage: ogImageAbs, bodyHtml: body, assetsPrefix: '../../', cssFile: 'static.css' }),
    lastmod: ctx.stampDate
  };
}

function buildNotFound(ctx) {
  const { baseUrl, ogImageAbs, state } = ctx;
  const links = [
    ['Ana sayfa', '../../index.html'],
    ['Seçili işler', '../../index.html#projeler'],
    ['Visual Archive', '../../index.html#visual'],
    ['Atölye', '../../index.html#atolye'],
    ['Hakkında', '../../index.html#hakkinda'],
    ['Ön görüşme', '../../index.html#on-gorusme']
  ].map(([t, h]) => `<li><a href="${h}">${esc(t)}</a></li>`).join('');
  const body = `<div class="notfound">
    <h1>404</h1>
    <p class="static-lead">Aradığınız sayfa taşınmış ya da hiç var olmamış olabilir. Çalışma alanlarımız şunlar:</p>
    <ul>${links}</ul>
    <div class="static-cta"><a class="primary" href="../../index.html">Ana sayfaya dön</a></div>
    <p class="site-foot">${esc(state.site.name || 'Bensz Mimarlık')}</p>
  </div>`;
  return staticPageShell({
    title: `Sayfa bulunamadı — ${state.site.name || 'Bensz Mimarlık'}`,
    desc: 'Aradığınız sayfa bulunamadı. Bensz Mimarlık proje ve çalışma alanları.',
    canonical: `${baseUrl}/404.html`,
    ogImage: ogImageAbs,
    bodyHtml: body,
    assetsPrefix: '../../',
    cssFile: 'static.css'
  });
}

/* --------------------------------------------------------- host + robots */
function securityHeaders(csp) {
  return [
    '/*',
    '  Content-Security-Policy: ' + csp,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  X-Frame-Options: SAMEORIGIN',
    '  X-XSS-Protection: 1; mode=block',
    '  Permissions-Policy: geolocation=(), camera=(), microphone=(), payment=(), usb=(), interest-cohort=()',
    '  Cross-Origin-Opener-Policy: same-origin',
    '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
    '',
    '/assets/optimized/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/assets/fonts/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/assets/*',
    '  Cache-Control: public, max-age=604800',
    '',
    '/images/*',
    '  Cache-Control: public, max-age=604800',
    '',
    '/site-data.js',
    '  Cache-Control: no-cache',
    '',
    '/data/icerik.json',
    '  Cache-Control: no-cache',
    '',
    '/image-manifest.js',
    '  Cache-Control: no-cache',
    '',
    '/app.js',
    '  Cache-Control: no-cache',
    '',
    '/styles.css',
    '  Cache-Control: no-cache',
    '',
    '/*.html',
    '  Cache-Control: no-cache',
    '',
    '/proje/*/',
    '  Cache-Control: no-cache',
    ''
  ].join('\n');
}

function netlifyToml(csp, publish = '.') {
  const headerBlock = [
    '  # İçerik Güvenliği (CSP): betik/stil yalnızca bu sayfadan; form hedefleri tanimli.',
    `  Content-Security-Policy = "${csp}"`,
    '  X-Content-Type-Options = "nosniff"',
    '  Referrer-Policy = "strict-origin-when-cross-origin"',
    '  X-Frame-Options = "SAMEORIGIN"',
    '  Permissions-Policy = "geolocation=(), camera=(), microphone=(), payment=(), interest-cohort=()"'
  ].join('\n');
  const intro = publish === '.'
    ? `# Netlify yapilandirmasi — bu dosya yayin/ klasoru ICINDE durur.
# Yayin oncesi: npm run assets && npm run build
# Yontem A (onerilen): surukle-birak veya Netlify "publish directory = yayin".
# publish = "." bu dosyanin bulundugu klasoru (yayin/) anlatir.
# Yontem B: repoyu baglarsaniz KOK netlify.toml kullanilir (publish = "yayin").
# ASLA kok klasoru public dizin olarak yayinlamayin: owner-auth.js, studio.js ve
# studio.css herkese acilir (studio sifresiz degil, sadece sakli — bu guvenlik degil).`
    : `# Netlify yapilandirmasi — REPO KOKUNDE durur; public dizin olarak yayin/ kullanilir.
# Yayin oncesi: npm run assets && npm run build (Netlify build komutu da bu olmali)
# publish = "yayin" oldugu icin kok klasordeki studio dosyalari YAYINLANMAZ.
# Bu dosyayi silmeyin: yanlis publish ayari owner-auth.js / studio.js / studio.css
# dosyalarini herkese aciga cikarir (studio sifresiz degil, sadece sakli).`;
  return `${intro}

[build]
  publish = "${publish}"

[[headers]]
  for = "/*"
  [headers.values]
${headerBlock}

[[headers]]
  for = "/assets/optimized/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

[[headers]]
  for = "/assets/fonts/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

[[headers]]
  for = "/app.js"
  [headers.values]
    Cache-Control = "no-cache"

[[headers]]
  for = "/styles.css"
  [headers.values]
    Cache-Control = "no-cache"

[[headers]]
  for = "/site-data.js"
  [headers.values]
    Cache-Control = "no-cache"

[[headers]]
  for = "/image-manifest.js"
  [headers.values]
    Cache-Control = "no-cache"

[[headers]]
  for = "/*.html"
  [headers.values]
    Cache-Control = "no-cache"

[[headers]]
  for = "/proje/*"
  [headers.values]
    Cache-Control = "no-cache"

# Eski/alternatif girisleri ana sayfaya yonlendir
[[redirects]]
  from = "/projeler"
  to = "/index.html#projeler"
  status = 301

[[redirects]]
  from = "/iletisim"
  to = "/index.html#on-gorusme"
  status = 301

[[redirects]]
  from = "/*"
  to = "/404.html"
  status = 404
`;
}

function cloudflareRedirects() {
  return [
    '# Cloudflare Pages _redirects (Netlify ile ayni davranis)',
    '/projeler   /index.html#projeler   301',
    '/iletisim   /index.html#on-gorusme 301',
    '/*          /404.html              404',
    ''
  ].join('\n');
}

function robotsTxt(baseUrl) {
  return `# robots.txt — ${baseUrl}
User-agent: *
Allow: /

Sitemap: ${baseUrl}/sitemap.xml
`;
}

function sitemapXml(baseUrl, projects, pages) {
  const urls = [
    { loc: `${baseUrl}/`, priority: '1.0', changefreq: 'weekly' },
    ...pages.map((pg) => ({ loc: `${baseUrl}/${pg}`, priority: '0.7', changefreq: 'monthly' })),
    ...projects.map((p) => ({
      loc: `${baseUrl}/proje/${p.slug}/`,
      priority: '0.8',
      changefreq: 'monthly',
      lastmod: p.lastmod
    }))
  ];
  const body = urls.map((u) => [
    '  <url>',
    `    <loc>${esc(u.loc)}</loc>`,
    u.lastmod ? `    <lastmod>${esc(u.lastmod)}</lastmod>` : '',
    `    <changefreq>${u.changefreq}</changefreq>`,
    `    <priority>${u.priority}</priority>`,
    '  </url>'
  ].filter(Boolean).join('\n')).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/* ----------------------------------------------------------------- copy */
function writeOut(relPath, content) {
  const file = path.join(OUT, ...relPath.split('/'));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function compareOrWrite(relPath, content) {
  const file = path.join(OUT, ...relPath.split('/'));
  if (CHECK_ONLY) {
    if (!fs.existsSync(file)) return `${relPath}: eksik`;
    return fs.readFileSync(file, 'utf8') === content ? null : `${relPath}: güncel değil`;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return null;
}

function copyTree(fromRel, includeRe) {
  const from = abs(fromRel);
  if (!fs.existsSync(from)) return 0;
  let n = 0;
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const absChild = path.join(from, entry.name);
    const relChild = `${fromRel}/${entry.name}`;
    if (entry.isDirectory()) {
      n += copyTree(relChild, includeRe);
      continue;
    }
    if (includeRe && !includeRe.test(relChild)) continue;
    const dest = path.join(OUT, ...relChild.split('/'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const srcStat = fs.statSync(absChild);
    if (fs.existsSync(dest)) {
      const d = fs.statSync(dest);
      if (d.size === srcStat.size && d.mtimeMs >= srcStat.mtimeMs) continue;
    }
    fs.copyFileSync(absChild, dest);
    n += 1;
  }
  return n;
}

function dirBytes(rel) {
  const dir = rel ? abs(rel) : OUT;
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else total += fs.statSync(p).size;
    }
  }
  return total;
}

const fmtMB = (b) => (b / (1024 * 1024)).toFixed(2) + ' MB';
const fmtKB = (b) => (b / 1024).toFixed(1) + ' KB';

/* ---------------------------------------------------------- stale output */
// Onceki build'lerden kalip artik uretilmeyen public dosyalar
const STALE_PUBLIC_FILES = [
  'public-mode.js', 'site-data.v2.js', 'app.private.js', 'styles.private.css',
  'assets/draft-plan.svg', 'assets/hero-pavilion.jpg', 'assets/placeholder.svg'
];

function purgeStale(activeSlugs, manifest) {
  if (CHECK_ONLY) return;
  let removed = 0;
  // DİKKAT: bu liste YAYIN (yayin/) içindeki eski dosyaları hedefler; kök klasördeki
  // kaynak dosyalara (assets/hero-pavilion.jpg gibi) asla dokunulmaz.
  for (const rel of STALE_PUBLIC_FILES) {
    const p = path.join(OUT, ...rel.split('/'));
    if (fs.existsSync(p)) {
      fs.rmSync(p, { force: true });
      removed += 1;
    }
  }
  // Manifest'te kayıtlı JPG/PNG kaynaklarının ham kopyaları yayında kullanılmaz
  // (hepsi optimize AVIF/WebP/JPG varyantlarıyla sunulur); yayin/assets içinden kaldırılır.
  const outAssets = path.join(OUT, 'assets');
  if (manifest && fs.existsSync(outAssets)) {
    for (const f of fs.readdirSync(outAssets)) {
      if (!/\.(jpe?g|png)$/i.test(f)) continue;
      if (!manifest[f.toLowerCase()]) continue;
      const p = path.join(outAssets, f);
      if (!fs.statSync(p).isFile()) continue;
      fs.rmSync(p, { force: true });
      removed += 1;
    }
  }
  // artik yayinlanmayan slug'lara ait eski statik sayfalar (yayin/proje altında)
  const outProjects = path.join(OUT, 'proje');
  if (fs.existsSync(outProjects)) {
    for (const entry of fs.readdirSync(outProjects, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (activeSlugs && activeSlugs.has(entry.name)) continue;
      fs.rmSync(path.join(outProjects, entry.name), { recursive: true, force: true });
      removed += 1;
    }
  }
  if (removed) console.log(`[build] ${removed} bayat yayin dosyasi kaldirildi`);
}

/* ------------------------------------------------------------- integrity */
const FORBIDDEN = [
  'studio.js', 'studio.css', 'studio-live', 'editorDock', 'editorToggleBtn',
  'studioOpenBtn', 'imageReplaceInput', 'owner-auth.js', 'bensz-baked-state',
  'bensz-draft-v2', 'bensz-studio-mode', 'noindex, nofollow',
  'BENSZ_ADMIN_MODE', 'bensz-legacy-v2-migrated', 'bensz-private-state',
  'migrateLegacyV2Edits', 'syncInlineEditAttributes', 'updateDockVisibility',
  'setEditMode', 'LEGACY_TEXT_KEY', 'LEGACY_IMG_KEY', 'setImageSlotValue',
  'initInlineEditor', 'initSecretStudioTriggers', 'buildCleanExportPayload',
  'exportFullJson', 'buildSiteDataJsContent', 'saveOrDownloadSiteDataJs',
  'importFullJson', 'resetToDefaults', 'openStudio', 'BenszOwnerGate', 'BenszStudio',
  'publishViaLocalServer', 'getLocalStudioStatus', 'syncFromLocalServer', '/__studio/'
];

function checkLeak(relPath, content) {
  const hits = FORBIDDEN.filter((tok) => content.includes(tok));
  if (hits.length) throw new Error(`${relPath} icinde owner izi bulundu: ${hits.join(', ')}`);
}

/* ------------------------------------------------------------------ main */
function main() {
  const t0 = Date.now();
  console.log(CHECK_ONLY ? '[build] kontrol modu' : '[build] yayin paketi uretiliyor');

  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

  if (!fs.existsSync(abs('assets', 'optimized', 'image-manifest.json'))) {
    throw new Error('assets/optimized/image-manifest.json yok — once `npm run assets` calistirin.');
  }

  const defaults = loadSharedDefaults();
  const { data: state, created } = loadOwnerData(defaults);
  const manifest = loadManifest();

  const site = state.site || {};
  // THEME_PRESETS bir dizidir; id ile bulunur (eski kod dizi uzerinde anahtar ariyordu)
  const presetList = Array.isArray(defaults.THEME_PRESETS) ? defaults.THEME_PRESETS : [];
  const designPresetId = (state.design && state.design.presetId) || 'offwhite';
  const themePreset = presetList.find((p) => p && p.id === designPresetId) || presetList.find((p) => p && p.id === 'offwhite') || null;

  if (!Array.isArray(site.areas)) site.areas = [];

  // Slug'lari normalize et (yalnizca build icinde; site-data.js yazilmaz)
  const projects = (Array.isArray(state.projects) ? state.projects : [])
    .filter((p) => p && p.visible !== false)
    .map((p, i) => ({ ...p, slug: p.slug || slugify(p.id || p.title, `proje-${i + 1}`) }));

  const stamp = Date.now().toString(36).slice(-6);
  const stampDate = new Date().toISOString().slice(0, 10);
  const baseUrl = siteBaseUrl(site, stamp);
  purgeStale(new Set(projects.map((p) => p.slug)), manifest);

  const ogRel = pickOgImage(site, manifest);
  const ogAbs = absUrl(baseUrl, ogRel);
  const lcp = firstLcpImage(state, manifest);

  /* ---- 1) index.html ---- */
  const canonical = baseUrl + '/';
  const headBlock = buildHead({
    state, site, themePreset, baseUrl,
    ogImageAbs: ogAbs, ogImageRel: fs.existsSync(abs(...ogRel.split('/'))) ? ogRel : '',
    lcp, canonical, noIndex: false
  });
  const indexHtml = stripEditHooks(buildIndexHtml({ headBlock, scriptsBlock: publicScriptsBlock(), lcp }));
  checkLeak('index.html', indexHtml);

  /* ---- 2) app.js ---- */
  const publicApp = stripEditHooks(stripJsRegions(read('app.js')));
  if (/window\.BenszApp\s*=\s*{[^}]*commitChange/.test(publicApp)) {
    throw new Error('app.js: private API temizlenmedi');
  }
  checkLeak('app.js', publicApp);

  /* ---- 3) CSS (ozel studio kurallari zaten ayri dosyada) ---- */
  const styles = read('styles.css');
  checkLeak('styles.css', styles);

  /* ---- 4) image manifest (runtime) ---- */
  const manifestJs = `/* Bu dosya scripts/build-public-site.cjs ile uretilir — elle degistirmeyin. */\nwindow.BENSZ_IMAGE_MANIFEST = ${JSON.stringify(manifest)};\n`;

  /* ---- 5) static.css ---- */
  const staticCss = staticStyles();

  /* ---- 6) statik proje sayfaları ---- */
  const ctx = { baseUrl, ogImageAbs: ogAbs, manifest, state, stampDate };
  const builtProjects = projects.map((p) => buildProjectPage(p, ctx));

  /* ---- 7) host dosyalari ---- */
  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self' https: data:",
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https://formspree.io https://api.web3forms.com https://api.github.com",
    "manifest-src 'self'"
  ].join('; ');

  const pages = ['404.html'];
  const outputs = new Map();
  outputs.set('index.html', indexHtml);
  outputs.set('app.js', publicApp);
  outputs.set('styles.css', styles);
  outputs.set('static.css', staticCss);
  outputs.set('image-manifest.js', manifestJs);
  outputs.set('_headers', securityHeaders(csp));
  outputs.set('netlify.toml', netlifyToml(csp));
  outputs.set('_redirects', cloudflareRedirects());
  outputs.set('robots.txt', robotsTxt(baseUrl));
  outputs.set('sitemap.xml', sitemapXml(baseUrl, builtProjects, pages));
  for (const p of builtProjects) outputs.set(`proje/${p.slug}/index.html`, p.html);

  const siteDataJs = `window.BENSZ_PUBLISHED_DATA = ${JSON.stringify(state, null, 2)};\n`;

  if (CHECK_ONLY && created) {
    console.error('[build] HATA: yayin/site-data.js yok — once yayin akisini tamamlayin.');
    process.exitCode = 1;
    return;
  }

  /* ---- 9) yaz / kontrol et ---- */
  const problems = [];
  for (const [rel, content] of outputs) {
    const diff = compareOrWrite(rel, content);
    if (diff) problems.push(diff);
  }
  /* Kok netlify.toml: repo'yu Netlify'ye baglarsaniz kullanilan yapilandirma.
     public dizin "yayin" oldugu icin studio dosyalari yayinlanmaz. --no-host ile atlanir. */
  const rootTomlBody = writeHostConfig ? netlifyToml(csp, 'yayin') : null;
  const rootTomlPath = path.join(ROOT, 'netlify.toml');
  if (rootTomlBody && !fs.existsSync(rootTomlPath)) problems.push('../netlify.toml: eksik');
  else if (rootTomlBody && CHECK_ONLY && fs.readFileSync(rootTomlPath, 'utf8') !== rootTomlBody) {
    problems.push('../netlify.toml: eski (npm run build ile yenileyin)');
  }
  if (CHECK_ONLY) {
    const missingSiteData = !fs.existsSync(path.join(OUT, 'site-data.js'));
    if (missingSiteData) problems.push('site-data.js: eksik');
    if (problems.length) {
      console.error('[build] Farklar:\n  ' + problems.join('\n  '));
      process.exitCode = 1;
    } else {
      console.log('[build] paket güncel ✓');
    }
    return;
  }

  writeOut('site-data.js', siteDataJs);
  if (rootTomlBody) fs.writeFileSync(rootTomlPath, rootTomlBody, 'utf8');
  fs.copyFileSync(abs('site-defaults.js'), path.join(OUT, 'site-defaults.js'));
  if (exists('assets', 'logo.svg')) fs.copyFileSync(abs('assets', 'logo.svg'), path.join(OUT, 'assets', 'logo.svg'));

  const copiedOptimized = copyTree(OPTIMIZED_DIR, /\.(avif|webp|jpe?g|png|json)$/i);
  const copiedFonts = copyTree(FONTS_DIR, /\.(woff2?|css)$/i);
  // SVG + manifest'te olmayan kaynaklar (plan SVG'leri) oldugu gibi kopyalanir
  let copiedAssetsRoot = 0;
  for (const f of fs.readdirSync(abs('assets'))) {
    const p = abs('assets', f);
    if (!fs.statSync(p).isFile()) continue;
    if (!/\.(svg|png|jpe?g|webp)$/i.test(f)) continue;
    const key = f.toLowerCase();
    if (manifest[key] && !/\.(svg|png)$/i.test(f)) continue;
    fs.copyFileSync(p, path.join(OUT, 'assets', f));
    copiedAssetsRoot += 1;
  }

  /* ---- 10) boyut raporu ---- */
  const total = dirBytes();
  const lcpBytes = lcp ? fs.statSync(abs(...lcp.src.split('/'))).size : 0;
  const appBytes = Buffer.byteLength(publicApp);
  const indexBytes = Buffer.byteLength(indexHtml);
  const cssBytes = Buffer.byteLength(styles);
  const fontBytes = dirBytes(FONTS_DIR);
  const optBytes = dirBytes(OPTIMIZED_DIR);

  console.log('');
  console.log('[build] tamam — ' + outputs.size + ' dosya uretildi, ' +
    (copiedOptimized + copiedFonts + copiedAssetsRoot) + ' dosya kopyalandi (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)');
  console.log('  Site URL  : ' + baseUrl);
  console.log('  OG gorseli: ' + ogRel);
  console.log('  LCP       : ' + (lcp ? `${lcp.src} (${fmtKB(lcpBytes)})` : 'yok'));
  console.log('  index.html: ' + fmtKB(indexBytes) + ' · app.js: ' + fmtKB(appBytes) + ' · styles.css: ' + fmtKB(cssBytes));
  console.log('  Optimized : ' + fmtMB(optBytes) + ' (tume) · Fontlar: ' + fmtMB(fontBytes));
  console.log('  Toplam    : ' + fmtMB(total));
  console.log('  Statik proje sayfasi: ' + builtProjects.length + ' · sitemap URL: ' + (builtProjects.length + 1 + pages.length));
  console.log('');
  console.log('Yayina hazirlik kontrol listesi:');
  console.log('  1) npm run serve  -> yerelde yayin/ paketini test edin');
  console.log('  2) Host oncesi: 1) CSP form-actioni mailto: destekler, 2) Formspree/Web3Forms hedefini _headers icindeki connect-src/form-actiona ekleyin');
  console.log('  3) Hosta atma:');
  console.log('     - Netlify surukle-birak  -> sadece yayin/ gonderin (yayin/netlify.toml: publish = ".")');
  console.log('     - Netlify repo baglantisi -> kokteki netlify.toml kullanilir (publish = "yayin")');
  console.log('     - Cloudflare Pages        -> build dizini "yayin"; _headers + _redirects yayin/ icinde');
}

/* --------------------------------------------------------------------------
 * Test edilebilirlik: dogrudan calistirildiginda build'i uretir,
 * require() edildiginde ise sadece yardimci fonksiyonlari disari acar.
 * ------------------------------------------------------------------------ */
if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error('[build] HATA:', err && err.message ? err.message : err);
    if (process.env.BENSZ_BUILD_STACK) console.error(err && err.stack);
    process.exitCode = 1;
  }
}

module.exports = {
  findMarkerPairs,
  removeMarkerRegions,
  unwrapMarkerRegions,
  replaceMarkerRegions,
  parseAttrs,
  buildIndexHtml,
  stripJsRegions,
  checkLeak,
  PRIVATE_MARKERS,
};
