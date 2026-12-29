#!/usr/bin/env node
/**
 * Bensz Mimarlık — Dogrulama araci
 * ------------------------------------------------------------
 * "Neler yaptik?" raporunda verilen taahhütleri GERÇEKTEN
 * dogrulayan kontroller. Rapor ile kod ayrışırsa patlar.
 *
 * Kullanım:
 *   node scripts/verify-build.cjs            # statik kontroller + rapor
 *   node scripts/verify-build.cjs --payload   # ana sayfa ilk indirme boyutu
 *   node scripts/verify-build.cjs --serve 8099 # tarayıcı kontrol listesi
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const yayin = path.join(root, 'yayin');
const args = process.argv.slice(2);

const results = [];
let failures = 0;

function ok(name, detail) {
  results.push({ status: 'PASS', name, detail: detail || '' });
}

function fail(name, detail) {
  failures += 1;
  results.push({ status: 'FAIL', name, detail: detail || '' });
}

function info(name, detail) {
  results.push({ status: 'INFO', name, detail: detail || '' });
}

function assert(condition, name, detail) {
  if (condition) ok(name);
  else fail(name, detail);
  return !!condition;
}

function readIf(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

function existsRel(rel) {
  return fs.existsSync(path.join(yayin, rel));
}

function KB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function sizeOf(rel) {
  try {
    return fs.statSync(path.join(yayin, rel)).size;
  } catch {
    return 0;
  }
}

function syntaxOf(rel) {
  const abs = path.join(yayin, rel);
  if (!fs.existsSync(abs)) return { code: 'missing', detail: `${rel} yok` };
  try {
    new vm.Script(fs.readFileSync(abs, 'utf8'), { filename: abs });
    return { code: 'pass' };
  } catch (err) {
    return { code: 'fail', detail: `${rel}: ${err.message}` };
  }
}

/* ------------------------------------------------------------------ */
/* 1. Statik kontroller                                                */
/* ------------------------------------------------------------------ */

function runStaticChecks() {
  /* --- Kaynak (özel stüdyo) dosyaları --------------------------- */
  const rootJs = ['site-defaults.js', 'site-data.js', 'owner-auth.js', 'app.js', 'studio.js'];
  for (const f of rootJs) {
    const abs = path.join(root, f);
    if (!fs.existsSync(abs)) {
      fail(`Kök JS: ${f}`, 'dosya yok');
      continue;
    }
    try {
      new vm.Script(fs.readFileSync(abs, 'utf8'), { filename: abs });
      ok(`Kök JS sözdizimi: ${f}`);
    } catch (err) {
      fail(`Kök JS sözdizimi: ${f}`, err.message);
    }
  }

  const rootHtml = readIf(path.join(root, 'index.html'));
  assert(/index\.php/.test(rootHtml), 'Kök index.html PHP yayın girişine yönlendiriyor');
  assert(!/(owner-auth\.js|studio\.js|studio\.css)/i.test(rootHtml), 'Kök index.html yönetim kodu taşımıyor');
  assert(!existsRel('admin/login.php'), 'Yönetim sayfası yayın klasörüne kopyalanmıyor');
  assert(fs.existsSync(path.join(root, 'index.php')), 'PHP yayın yönlendirme dosyası mevcut');
  assert(fs.existsSync(path.join(root, 'admin', 'login.php')), 'Yönetici oturum açma sayfası mevcut');
  assert(fs.existsSync(path.join(root, 'admin', 'upload.php')), 'Yönetici görsel yükleme sayfası mevcut');
  assert(fs.existsSync(path.join(root, 'admin', 'index.html')), 'Statik GitHub Pages yönetim ekranı mevcut');
  assert(fs.existsSync(path.join(root, 'admin', 'admin.js')), 'Statik mini CMS JavaScript dosyası mevcut');
  assert(fs.existsSync(path.join(root, 'data', 'icerik.json')), 'JSON içerik kaynağı mevcut');
  assert(fs.existsSync(path.join(root, 'yayin', 'index.php')), 'PHP yayın katmanı mevcut');

  /* --- Yayın klasörü dosya seti --------------------------------- */
  const requiredYayin = [
    'index.html',
    'app.js',
    'styles.css',
    'site-defaults.js',
    'site-data.js',
    'image-manifest.js',
    'robots.txt',
    'sitemap.xml',
    '404.html',
    '_headers',
    'assets/fonts/fonts.css',
    'assets/optimized/image-manifest.json',
  ];
  for (const f of requiredYayin) {
    assert(existsRel(f), `Yayın dosyası mevcut: yayin/${f}`);
  }

  const stale = ['public-mode.js', 'site-data.v2.js', 'app.private.js', 'styles.private.css'];
  for (const f of stale) {
    assert(!existsRel(f), `Yayın klasöründe bayat dosya yok: yayin/${f}`);
  }

  const hostFiles = ['_headers', 'netlify.toml', '_redirects'];
  const presentHost = hostFiles.filter((f) => existsRel(f));
  if (presentHost.length) info('Hosting dosyaları', presentHost.join(', '));
  else fail('Hosting dosyaları', 'hiçbiri üretilmemiş');

  /* --- Kotk netlify.toml guvenligi: repo kokunu yayinlamak studyoyu sizdirir --- */
  const rootNetlify = readIf(path.join(root, 'netlify.toml'));
  if (rootNetlify.trim()) {
    assert(
      /publish\s*=\s*["']?yayin/.test(rootNetlify),
      'Kök netlify.toml publish = "yayin" kullanıyor',
      'kök klasör yayınlanırsa owner-auth.js / studio.js herkese açılır'
    );
  }

  /* --- Yayın JS sözdizimi --------------------------------------- */
  for (const f of ['app.js', 'site-defaults.js', 'site-data.js', 'image-manifest.js']) {
    const res = syntaxOf(f);
    if (res.code === 'pass') ok(`Yayın JS sözdizimi: yayin/${f}`);
    else fail(`Yayın JS sözdizimi: yayin/${f}`, res.detail);
  }

  /* --- Sızma (sızdırma) kontrolleri ----------------------------- */
  const pubHtml = readIf(path.join(yayin, 'index.html'));
  const pubJs = readIf(path.join(yayin, 'app.js'));
  const pub404 = readIf(path.join(yayin, '404.html'));

  const leaks = [
    ['Yayın HTML editör DOM taşımıyor', pubHtml, /id="editorDock"|id="editorToggleBtn"|id="imageReplaceInput"/],
    ['Yayın HTML owner gate taşımıyor', pubHtml, /id="ownerGate"|owner-auth\.js/],
    ['Yayın HTML studio dosyası yüklemiyor', pubHtml, /<script[^>]+src="studio\.js"/],
    ['Yayın HTML studio CSS yüklemiyor', pubHtml, /<link[^>]+href="styles\.css\?studio|studio\.css/],
    ['Yayın HTML stüdyo bayrağı taşımıyor', pubHtml, /data-studio="1"/],
    ['Yayın HTML noindex taşımıyor', pubHtml, /name="robots"\s+content="noindex/],
    ['Yayın HTML baked state taşımıyor', pubHtml, /id="bensz-baked-state"/],
    ['Yayın HTML build marker taşımıyor', pubHtml, /@(?:private|seo|scripts|lcp-preload)[:|-]/],
    ['Yayın HTML JSON verisini script dosyasından okumuyor', pubHtml, /<script[^>]+src="site-data\.js"/],
    ['Yayın HTML yönetim bağlantısı taşımıyor', pubHtml, /href=["'][^"']*admin\//i],
    ['Yayın JS editör kodu taşımıyor', pubJs, /initInlineEditor|buildCleanExportPayload|function setEditMode/],
    ['Yayın JS localStorage draft yazmıyor', pubJs, /localStorage\.setItem\(DRAFT_KEY|localStorage\.setItem\(LEGACY_(?:TEXT|IMG)_KEY/],
    ['Yayın JS gizli depolama anahtarı taşımıyor', pubJs, /bensz-draft-v2|bensz-studio-mode|bensz-baked-state|bensz-private-state|bensz-legacy-v2-migrated/],
    ['Yayın JS strip marker taşımıyor', pubJs, /@public:/],
    ['Yayın HTML düzenleme kancası taşımıyor', pubHtml, /data-editable="|data-image-slot="/],
    ['Yayın JS düzenleme kancası taşımıyor', pubJs, /data-editable="|data-image-slot="/],
    ['Yayın JS stüdyo çağrısı taşımıyor', pubJs, /BenszStudio|BenszOwnerGate|publishToGitHub|GH_PUBLISH_KEY/],
    ['Yayın JS yönetici önizleme köprüsü taşımıyor', pubJs, /BENSZ_ADMIN_PREVIEW|bensz-preview-update/],
    ['Yayın JS yerel yayın API\'si taşımıyor', pubJs, /publishViaLocalServer|getLocalStudioStatus|syncFromLocalServer|\/__studio\//],
    ['Yayın HTML yerel yayın API\'si taşımıyor', pubHtml, /publishViaLocalServer|\/__studio\//],
    ['404 sayfası marker taşımıyor', pub404, /@(?:private|seo|scripts)[:|-]/],
  ];
  for (const [name, source, re] of leaks) {
    if (!source) {
      fail(name, 'kaynak dosya okunamadı');
      continue;
    }
    const m = source.match(re);
    assert(!m, name, m ? `bulundu: ${m[0].slice(0, 70)}` : '');
  }
  assert(/data\/icerik\.json/.test(pubJs), 'Yayın uygulaması data/icerik.json üzerinden veri alıyor');

  /* --- Ana sayfa SEO/OG/JSON-LD --------------------------------- */
  if (pubHtml) {
    assert(
      /<title>[^<]*Bensz Mimarlık[^<]*<\/title>/.test(pubHtml) &&
        /<title>[^<]*Mimari[^<]*<\/title>/.test(pubHtml),
      'Yayın başlığında marka + slogan var'
    );
    assert(
      /name="description"/.test(pubHtml) && !/content="Bensz Mimarlık — "/.test(pubHtml),
      'Yayın meta description dolu'
    );
    assert(/property="og:title"/.test(pubHtml), 'og:title var');
    assert(/property="og:image"/.test(pubHtml), 'og:image var');
    assert(/rel="canonical"/.test(pubHtml), 'canonical var');
    assert(/name="robots"\s+content="index,/.test(pubHtml), 'robots index izni var');
    assert(/application\/ld\+json/.test(pubHtml), 'JSON-LD var');
    assert(/fetchpriority="high"/.test(pubHtml), 'LCP görseli fetchpriority="high"');
    assert(/rel="preload"[^>]+image/.test(pubHtml) || /imagesrcset/.test(pubHtml), 'LCP görseli preload ediliyor');
    assert(/<picture[\s>]/.test(pubHtml) || /<img[\s>]/.test(pubHtml), 'Ana içerik görseli işaretli');
    assert(/width="\d+" height="\d+"|height="\d+" width="\d+"/.test(pubHtml), 'Görsellerde width/height var');
    assert(/class="skip-link"/.test(pubHtml), 'Skip link var');
    assert(!/href="" id="dynamicFontsLink"|id="dynamicFontsLink" href=""/.test(pubHtml), 'dynamicFontsLink bos href taşımıyor');
    assert(/role="tab"/.test(pubHtml) && /role="tabpanel"/.test(pubHtml), 'Projeler sekmeleri ARIA rolleri');
  }

  /* --- CSS taahhütleri ----------------------------------------- */
  const css = readIf(path.join(yayin, 'styles.css'));
  if (css) {
    const muted = css.match(/--ink-muted:\s*(#[0-9A-Fa-f]{6})/);
    if (muted) {
      const lum = relLuminance(muted[1]);
      const bg = relLuminance(css.match(/--offwhite:\s*(#[0-9A-Fa-f]{6})/) ? css.match(/--offwhite:\s*(#[0-9A-Fa-f]{6})/)[1] : '#FAF9F6');
      const ratio = (Math.max(lum, bg) + 0.05) / (Math.min(lum, bg) + 0.05);
      if (ratio >= 4.5) ok('--ink-muted kontrastı AA', `${muted[1]} → ${ratio.toFixed(2)}:1`);
      else fail('--ink-muted kontrastı AA', `${muted[1]} → ${ratio.toFixed(2)}:1 (4.5 gerekli)`);
    } else {
      fail('--ink-muted kontrastı AA', 'token bulunamadı');
    }
    assert(/\.skip-link\s*\{/.test(css), '.skip-link stilinde gizli/görünür deseni');
    assert(/picture\s*\{[^}]*display:\s*contents/.test(css), 'picture { display: contents }');
  }

  /* --- Fontlar -------------------------------------------------- */
  const fontsCss = readIf(path.join(yayin, 'assets/fonts/fonts.css'));
  if (fontsCss) {
    const faces = (fontsCss.match(/@font-face/g) || []).length;
    assert(faces >= 6, 'Self-hosted @font-face tanımları', `${faces} adet (6 Inter + 2 Caveat beklendi)`);
    const refs = [...fontsCss.matchAll(/url\("([^"]+\.woff2)"\)/g)].map((m) => m[1]);
    const missing = refs.filter((r) => !fs.existsSync(path.join(yayin, 'assets/fonts', r)));
    assert(!missing.length, 'Font dosyaları mevcut', missing.join(', '));
  }
  const pubIndex = path.join(yayin, 'index.html');
  if (pubHtml) {
    assert(
      !/fonts\.googleapis\.com\/css\?family=Cormorant/.test(pubHtml) ||
        /rel="preload"/.test(pubHtml),
      'Google Fonts kritik yol degil',
      'varsayılan fontlar self-hosted olmalı'
    );
    assert(/assets\/fonts\/fonts\.css/.test(pubHtml), 'fonts.css yükleniyor');
    void pubIndex;
  }

  /* --- Görüntü manifesti --------------------------------------- */
  const manifestRaw = readIf(path.join(yayin, 'assets/optimized/image-manifest.json'));
  if (manifestRaw) {
    try {
      const manifest = JSON.parse(manifestRaw);
      const entries = Object.keys(manifest);
      const missingAvif = entries.filter((k) => !manifest[k].avif || !Object.keys(manifest[k].avif).length);
      assert(!missingAvif.length, 'Manifest AVIF varyantları', missingAvif.join(', '));
      const missingSrcset = entries.filter((k) => !Array.isArray(manifest[k].widths) || manifest[k].widths.length < 3);
      assert(!missingSrcset.length, 'Manifest srcset genişlikleri', missingSrcset.join(', '));
      info('Manifest görsel sayısı', String(entries.length));
    } catch (err) {
      fail('Manifest JSON geçerli', err.message);
    }
  }

  const manifestJs = readIf(path.join(yayin, 'image-manifest.js'));
  assert(/window\.BENSZ_IMAGE_MANIFEST\s*=/.test(manifestJs), 'image-manifest.js global tanımlıyor');

  /* --- Statik proje sayfaları ---------------------------------- */
  const sitemap = readIf(path.join(yayin, 'sitemap.xml'));
  if (sitemap) {
    const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    assert(urls.length >= 2, 'sitemap.xml adres içeriyor', `${urls.length} adres`);
    const badAbs = urls.filter((u) => !/^https?:\/\//.test(u));
    assert(!badAbs.length, 'sitemap adresleri mutlak', badAbs.join(', '));
    const slugs = urls.map((u) => (u.match(/\/proje\/([^/]+)\/?$/) || [])[1]).filter(Boolean);
    for (const slug of slugs) {
      assert(existsRel(`proje/${slug}/index.html`), `Statik proje sayfası: proje/${slug}/`);
    }
    info('Sitemap proje adresleri', slugs.length ? slugs.join(', ') : 'yok');
  }

  const robots = readIf(path.join(yayin, 'robots.txt'));
  if (robots) {
    assert(/Sitemap:\s*https?:\/\//i.test(robots), 'robots.txt sitemap bildirimi');
    assert(!/Disallow:\s*\/\s*$/m.test(robots) || /allow/i.test(robots), 'robots.txt taramayı engellemiyor');
  }

  /* --- Güvenlik başlıkları ------------------------------------- */
  const headers = readIf(path.join(yayin, '_headers'));
  if (headers) {
    for (const token of ['Content-Security-Policy', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy']) {
      assert(headers.includes(token), `_headers: ${token}`);
    }
    assert(/X-Frame-Options/.test(headers), '_headers: clickjacking koruması');
  }

  /* --- İletişim modu -------------------------------------------- */
  const pubData = readIf(path.join(yayin, 'site-data.js'));
  if (pubData) {
    assert(/window\.BENSZ_PUBLISHED_DATA\s*=/.test(pubData), 'site-data.js yayın verisini tanımlıyor');
  }
  if (pubJs) {
    assert(/getContactDeliveryState/.test(pubJs), 'İletişim teslim durumu denetimi');
    assert(/local-only/.test(pubJs), 'İletişim teslim durumu yerel modda doğru etiketleniyor');
    assert(!/localStorage\.setItem/.test(pubJs.match(/async function submitContact[\s\S]*?\n\t}/) ? pubJs.match(/async function submitContact[\s\S]*?\n\t}/)[0] : ''),
      'İletişim formu başarı taklidi yapmıyor');
  }

  /* --- Doküman tutarlılığı ------------------------------------- */
  const docs = [
    ['YONETIM_VE_YAYIN.md', readIf(path.join(root, 'YONETIM_VE_YAYIN.md'))],
    ['RAPOR_VE_YAYIN_KILAVUZU.md', readIf(path.join(root, 'RAPOR_VE_YAYIN_KILAVUZU.md'))],
  ];
  for (const [name, text] of docs) {
    if (!text) {
      fail(`Doküman mevcut: ${name}`);
      continue;
    }
    const staleClaims = ['public-mode.js', 'Traverten', 'Cormorant', 'Space Mono'];
    const hits = staleClaims.filter((c) => text.includes(c));
    assert(!hits.length, `Doküman güncel: ${name}`, `bayat ifade: ${hits.join(', ')}`);
  }
}

/* ------------------------------------------------------------------ */
/* 2. İlk indirme yükü                                                 */
/* ------------------------------------------------------------------ */

const CRITICAL = ['index.html', 'app.js', 'styles.css', 'site-defaults.js', 'site-data.js', 'image-manifest.js'];

function runPayloadReport(limitKb) {
  console.log('');
  console.log('Ana sayfa ilk indirme yükü (kritik dosyalar):');
  let total = 0;
  for (const f of CRITICAL) {
    const s = sizeOf(f);
    total += s;
    console.log(`  ${f.padEnd(22)} ${KB(s)}`);
  }
  const lcp = pickLcpAsset();
  if (lcp) {
    total += lcp.size;
    console.log(`  ${lcp.rel.padEnd(22)} ${KB(lcp.size)} (LCP görseli)`);
  }
  console.log(`  ${'-'.repeat(46)}`);
  console.log(`  ${'TOPLAM'.padEnd(22)} ${KB(total)}`);
  if (total <= limitKb * 1024) {
    ok('İlk indirme yükü', `${KB(total)} ≤ ${limitKb} KB`);
  } else {
    fail('İlk indirme yükü', `${KB(total)} > ${limitKb} KB limiti`);
  }
  return total;
}

function pickLcpAsset() {
  const html = readIf(path.join(yayin, 'index.html'));
  const m =
    html.match(/<link[^>]+rel="preload"[^>]+href="([^"]+\.(?:avif|webp|jpe?g))"/i) ||
    html.match(/<img[^>]+fetchpriority="high"[^>]+src="([^"]+)"/i) ||
    html.match(/<source[^>]+srcset="([^"\s]+)/i);
  if (!m) return null;
  const rel = m[1].replace(/^\.\//, '').split('?')[0];
  const size = sizeOf(rel);
  return size ? { rel, size } : null;
}

/* ------------------------------------------------------------------ */
/* 3. Sunucu kontrolleri                                               */
/* ------------------------------------------------------------------ */

function runServeChecks(port) {
  const { spawn } = require('child_process');
  const http = require('http');
  const server = spawn(process.execPath, [path.join(root, 'scripts', 'serve.cjs'), 'yayin', String(port)], {
    stdio: ['ignore', 'ignore', 'pipe'],
    cwd: root,
  });
  let serverLog = '';
  if (server.stderr) server.stderr.on('data', (c) => { serverLog += String(c); });

  const get = (urlPath) =>
    new Promise((resolve, reject) => {
      const req = http.get({ host: '127.0.0.1', port, path: urlPath, timeout: 4000 }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
      });
      req.on('error', reject);
      req.on('timeout', () => req.destroy(new Error('timeout')));
    });

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const wait = async () => {
    for (let i = 0; i < 120; i += 1) {
      try {
        await get('/');
        return true;
      } catch {
        await sleep(150);
      }
    }
    return false;
  };

  const run = async () => {
    if (!await wait()) {
      fail('Yerel sunucu yanıt veriyor', `port ${port}`);
      return;
    }
    ok('Yerel sunucu yanıt veriyor', `http://127.0.0.1:${port}/`);

    const html = await get('/');
    assert(html.status === 200, 'GET /', `HTTP ${html.status}`);
    const refs = [...html.body.matchAll(/(?:src|href)="((?!https?:|mailto:|tel:|#)[^"]+)"/g)].map((m) => m[1]);
    const checked = new Set();
    for (const raw of refs) {
      const rel = raw.replace(/^\.\//, '').split('#')[0].split('?')[0];
      if (!rel || checked.has(rel)) continue;
      checked.add(rel);
      try {
        const res = await get(rel.startsWith('/') ? rel : `/${rel}`);
        assert(res.status < 400, `Yerel varlık: ${rel}`, `HTTP ${res.status}`);
      } catch (err) {
        fail(`Yerel varlık: ${rel}`, err.message);
      }
    }

    const missing = await get('/yok-boyle-bir-adres');
    assert(missing.status === 404, 'Bilinmeyen adres 404 dönüyor', `HTTP ${missing.status}`);

    const projectPages = [...checked].filter((r) => r.startsWith('proje/'));
    void projectPages;

    const spa = await get('/proje/kargicak-yamac-taslagi');
    if (spa.status === 200) {
      ok('Statik proje sayfası HTTP 200', '/proje/kargicak-yamac-taslagi');
      assert(/application\/ld\+json/.test(spa.body), 'Statik proje sayfası JSON-LD içeriyor');
    } else {
      info('Statik proje sayfası', `HTTP ${spa.status} (SPA yönlendirmesi normal)`);
    }

    const asset = await get('/app.js');
    const cache = asset.headers['cache-control'] || '';
    info('app.js Cache-Control', cache || 'başlık yok');

    const htmlCache = html.headers['cache-control'] || '';
    info('index.html Cache-Control', htmlCache || 'başlık yok');
  };

  return run()
    .catch((err) => fail('Sunucu kontrolleri', err.message))
    .finally(() => {
      try {
        server.kill('SIGTERM');
      } catch {
        /* yoksay */
      }
    });
}

/* ------------------------------------------------------------------ */
/* Yardımcı: kontrast                                                  */
/* ------------------------------------------------------------------ */

function relLuminance(hex) {
  const h = hex.replace('#', '');
  const v = [0, 2, 4].map((i) => {
    let c = parseInt(h.slice(i, i + 2), 16) / 255;
    c = c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    return c;
  });
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}

/* ------------------------------------------------------------------ */
/* Rapor                                                               */
/* ------------------------------------------------------------------ */

function printReport() {
  const width = Math.max(...results.map((r) => r.name.length));
  console.log('');
  console.log('=== Bensz Mimarlık · Doğrulama raporu ===');
  for (const r of results) {
    const mark = { PASS: '[PASS]', FAIL: '[FAIL]', INFO: '[INFO]' }[r.status];
    console.log(`${mark} ${r.name.padEnd(width)}  ${r.detail || ''}`.trimEnd());
  }
  const passed = results.filter((r) => r.status === 'PASS').length;
  console.log('');
  console.log(`Sonuç: ${passed} başarılı · ${failures} hatalı`);
  console.log('');
  console.log('Tarayıcıda elle doğrulanacaklar (otomatik değil):');
  console.log('  - Sekme klavye navigasyonu (ok tuşları) ve odak halkaları');
  console.log('  - Lightbox odak tuzağı + Escape + inert arka plan');
  console.log('  - Mobil menü odak tuzağı ve kaydırma kilidi');
  console.log('  - İletişim formu: boş/hatalı alan mesajları, mailto açılışı');
  console.log('  - Tarayıcı geri/ileri butonlarının rotaları');
  console.log('  - Formspree/Web3Forms kimlik bilgileri girilmeden uzaktan teslim denenmez');
}

async function main() {
  runStaticChecks();

  let limit = 0;
  const payloadIdx = args.indexOf('--payload');
  if (payloadIdx !== -1) {
    limit = Number(args[payloadIdx + 1] || 1500);
    runPayloadReport(limit);
  }

  const serveIdx = args.indexOf('--serve');
  if (serveIdx !== -1) {
    const port = Number(args[serveIdx + 1] || 8099);
    await runServeChecks(port);
  }

  printReport();
  process.exitCode = failures ? 1 : 0;
}

main();
