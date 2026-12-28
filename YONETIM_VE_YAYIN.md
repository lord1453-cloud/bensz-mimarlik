# bensz mimarlık — Site Yönetimi ve Yayın Kılavuzu

İki klasör var ve işlevleri tamamen ayrı:

- **Proje kökü** (bu klasör) = sadece senin kullandığın **özel stüdyo**.
  Tasarımı, renkları, yazıları ve içerikleri değiştirdiğin yer.
- **`yayin/`** = internete çıkan **genel site**. Ziyaretçi sadece bu klasördeki
  dosyaları görür. İçinde yönetim/panel kodu bulunmaz.

> ⚠️ Bu proje tarayıcıda çalışan statik bir sitedir; **sunucu tarafı şifre/oturum
> açmaz**. Yönetim ekranı, dosyalarını internete koymadığın sürece gizlidir.
> Asıl koruma: `yayin/` dışındaki hiçbir dosyayı yayınlamamak.

## 1. Özel stüdyoyu açmak
En kolay yol: kök klasörde terminal açıp **`npm run studio`** çalıştır, tarayıcıda
`http://localhost:8788` adresini aç (tek tıkla yayın bu sunucuyla çalışır; ayrıntı §9).
Sunucu olmadan da `index.html` dosyasını çift tıklayarak açabilirsin. Sağ alttaki
**Stüdyo** panelinden düzenle; üstteki **👁 Önizle** anahtarı paneli kapatıp gerçek
siteyi gösterir; **⬆ Yayınla** ise doğrudan yayına kaydetme bölümünü açar.

Ayrıca klavye kısayolu: `Ctrl/⌘ + Shift + E` yönetimi açar/kapatır.

Düzenleme sırasında tarayıcının `localStorage` belleği kullanılır — sekmeyi
kapatsan bile yazdıkların kaybolmaz. **İndirmediğin sürece değişiklikler
yalnızca senin bilgisayarındadır.**

## 2. Değişiklikleri kaydetme (tek önemli adım)
Stüdyoda **JSON kaydet** / **İndir** anahtarını kullan; iki dosya indirilir:

1. `site-defaults.js` — fabrika ayarları (değişmez; olduğu gibi bırak).
2. `site-data.js` — senin içerik + tema + yazı tiplerin.

İndirilen `site-data.js`'i **`yayin/` klasörüne** koy (üzerine yaz).
Site o dosyayı okur. `site-defaults.js` `yayin/` içinde zaten mevcut.

Sıfırlamak için: **Verileri sıfırla** → **JSON kaydet** → **İndir** →
`site-data.js`'i `yayin/` içine bırak.

Tümüyle boş bir belge indirirsen hiçbir şey değişmez; yayınlanmış veri
okunamadığında genel site fabrika ayarlarını gösterir.

## 3. İnternete verme — İki yöntem
### Yöntem A — Klasörü sürükle (en kolay)
Netlify Drop (https://app.netlify.com/drop) ya da App.netlify.com > **Sites** >
**Deploy manually**. **Klasörü seçerken `yayin` klasörünü göster.**

### Yöntem B — GitHub deposu (otomatik yayın)
Netlify > **Add new site** > **Import an existing project**.
Build command: `npm run build` · Publish directory: `yayin`
(Kök `netlify.toml` bu iki değeri taşır; panelde ayrıca girmene gerek yok.)
Node sürümü `NETLIFY_NEXT_PLUGIN_SKIP` gibi ayarlara bağlı değildir;
`npm run build` sadece dosya üretir, sunucu başlatmaz.

### Yayın paketini tazelemek (önerilir)
İçeriği `yayin/site-data.js` üzerinden güncelledikten sonra, kökte terminal aç:

    npm install       (ilk sefer)
    npm run assets    (görsellerde değişiklik varsa: AVIF/WebP + srcset üretir)
    npm run build     (SEO başlığı, statik proje sayfaları, site haritası, güvenlik başlıkları)

`npm run build` `yayin/` içindekileri **yeniden yazar**:
`index.html`, `app.js` (yalnızca genel kod), `static.css`, `sitemap.xml`,
`robots.txt`, `404.html`, `_headers`, `_redirects`, `netlify.toml`,
`proje/<slug>/index.html`.

**Dokunmadığı tek dosya `yayin/site-data.js`'tir** — senin içeriğin korunur.

Kontrol için: `npm run build -- --check` (yazmadan "bayat mı?" der),
`npm run verify` (tüm otomatik kontroller), `npm run verify -- --payload` (ilk yükleme ağırlığı).

## 4. Yayınlanan sitede neler yok (gizli kalanlar)
Stüdyo paneli (renk/yerleşim/yazı tipi düzenleme), **Yönetim** sekmesi,
kaydet/JSON al-ver anahtarları, sağ alt yönetim butonu, gizli tetikleyiciler
(`Ctrl+Shift+E`, `#studio`, `#admin`, `#panel`), `owner-auth.js`, `studio.js`,
`studio.css`, `rapor.html`, `test-*.html`.

Genel sitenin başlığı `Bensz Mimarlık — …` iken, senin açtığın stüdyonun
sekme başlığında **`Yönetim · `** öneki görünür — hangi pencerede olduğunu
karıştırmamak için.

Ek güvenlik: build sonrası `yayin/` içinde yasaklı ifade taraması çalışır
(owner/stüdyo kod adları, `localStorage`, `BENSZ_EDIT`…), bayat/özel dosyalar
silinir, Netlify panelinde site **şifre koruması** açılması önerilir
(Site configuration → Access & security → Site password).

## 5. Başlık, açıklama ve SEO
Genel sitenin sekme başlığı, arama/preview açıklaması, `canonical`, Open Graph
ve yapılandırılmış veri (JSON-LD) `site-defaults.js` içindeki şu alanlardan
build sırasında üretilir:

- `site.htmlTitle` — sekme/arama başlığı
- `site.metaDescription` — arama sonucu açıklaması ve `og:description`
- `site.brandName` / `site.signatureWord` — marka ve `og:site_name`
- `contact.recipientEmail`, `media.instagram`, `atolye.location` — JSON-LD
  (doldurmadığın alan veri şemasına yazılmaz)

`assets/optimized/og-image.jpg` (1200×630) paylaşım görselidir;
`npm run assets` hero görselinden üretir. Her ayrı proje sayfasının kendi
başlığı/açıklaması olur: `proje/<slug>/`.

## 6. İletişim formu nasıl çalışır?
`contact.deliveryMode` üç moddan birini alır (stüdyoda veya
`yayin/site-data.js` içinde ayarlanır):

- **`mailto`** (varsayılan): formu gönderince e-posta uygulaması, doldurulmuş
  taslakla açılır; kullanıcı kendi gönderir. Sunucu gerektirmez.
- **`remote`**: `contact.endpointUrl` adresine `fetch` ile POST eder
  (Formspree, Web3Forms vb.). 15 saniye zaman aşımı ve gerçek hata mesajı vardır.
- **`local`**: sunucu/uzak servis yoksa başarı **taklidi yapılmaz**; form
  alanlarını doğrular, ne yapılacağını söyler ve stüdyoda uyarı gösterir.

Başarı/hata mesajları `contact.labels.successMessage` /
`contact.labels.errorMessage` ile düzenlenebilir (sen yazarsan o geçerli).

## 7. Sık sorulanlar
**Telefonumda düzenleyebilir miyim?** Hayır — düzenleme sadece masaüstündeki bu
klasörde yapılır. Telefonda `site-data.js`'i okuyan genel siteyi görürsün.

**İnternete çıkan sürümde düzenleme butonu neden yok?** Olmamalı; ziyaretçi
sadece içeriği görür.

**Bir yazıyı değiştirdim, internette neden eski?** Stüdyoda **JSON kaydet →
İndir**, sonra `site-data.js`'i `yayin/` içine kopyala, sonra yayınla
(Yöntem A veya B).

**Görsel ekledim ama sitede bulanık/eksik?** `npm run assets` çalıştır; build
eksik optimizasyon çıktısında uyarı verir. Sonra `npm run build`.

**Kendi sitem (benszmimarlik.com) ne oluyor?** Build, adres tabanını
`https://benszmimarlik.com` kabul eder. Başka alan adı için ortam değişkeni
`BENSZ_SITE_URL=https://…` veya `site.siteUrl` kullan:
`set BENSZ_SITE_URL=https://benszmimarlik.com && npm run build` (Windows cmd).

## 8. Hızlı referans
- **Özel stüdyo:** bu klasördeki `index.html` · **Genel site:** `yayin/index.html`
- **JSON kaydet** → **İndir** → `site-data.js`'i `yayin/` içine bırak
- **Görseller:** `npm run assets` · **Paket:** `npm run build` · **Denetim:** `npm run verify`
- **Çift tıkla önizleme:** `npm run serve` (yalnızca `yayin/`) · `npm run serve:root`
- **Yayın:** Netlify → klasör seçerken **`yayin`** (Yöntem A) veya repo kurulumu (Yöntem B)
- Yayın klasöründeki `netlify.toml`/`_headers`/`_redirects` build tarafından
  üretilir; elle düzenlemeyi (bir sonraki build üzerine yazar).

## 9. Tek tıkla yayın — özel stüdyo → GitHub Pages (depo: `lord1453-cloud/bensz-mimarlik`)

GitHub Pages'te **yalnızca `yayin/` klasörü** yayınlanır. Kök klasördeki özel
yönetim stüdyosu (`index.html`, `studio.js`, `owner-auth.js`, `studio-server.cjs`)
GitHub Pages'e hiçbir zaman çıkmaz. Bunu `.github/workflows/pages.yml` sağlar:
`main` dalına her gönderimde depo alınır, `npm ci` + `npm run build` çalıştırılır
ve `yayin/` klasörü GitHub Pages'e dağıtılır.

### Günlük akış: tek yerden özelleştir, tek tıkla kaydet
1. Kök klasörde terminal açıp **`npm run studio`** çalıştır → `http://localhost:8788`.
2. Yönetici şifrenle stüdyoyu aç, istediğin gibi düzenle (tema, renk, metin,
   görsel, proje, menü, form...). Değişiklikler tarayıcıda taslak olarak saklanır.
3. Sağ üstteki **⬆ Yayınla** düğmesine bas → **Yayına Kaydet ve GitHub'a Gönder**.
4. Stüdyo sırasıyla: yayın verisini doğrular → `yayin/` paketini derler →
   sızıntı/SEO/boyut denetimini çalıştırır → yalnızca `yayin/` (+ `netlify.toml`)
   değişikliklerini GitHub deposuna commit + push eder. GitHub Actions siteyi
   1-2 dakika içinde yayınlar. Bir adım hata verirse yayın otomatik geri alınır.

Her yayın depoya bir commit olarak kaydedilir (`Stüdyo yayını: site içeriği
güncellendi ...`); yani özelleştirmelerin GitHub'da geçmişiyle saklanır.
Başka bir bilgisayarda yayın yaptıysan **"GitHub'daki Son Yayını Bu Bilgisayara
Çek"** düğmesiyle yerel kopyayı eşitleyebilirsin.

`npm run studio` sunucusu yalnızca `127.0.0.1` adresine bağlanır, `Host`/`Origin`
denetimi yapar ve yalnızca `application/json` kabul eder; dışarıdan erişilemez.
Sunucu kapalıysa (ör. `index.html`'e çift tıklayarak açtıysan) paneldeki
"Yayına Kaydet" kartı bunu söyler ve aşağıdaki anahtar yöntemini önerir.

Tek seferlik ayar: GitHub'da depo → **Settings → Pages → Build and deployment →
Source: GitHub Actions** seçili olmalıdır.

### Alternatif: erişim anahtarıyla yayınlama (stüdyo sunucusu olmadan)
1. GitHub'da **Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → Generate new token** ile yeni bir anahtar üret.
   - Repository access: **Only select repositories → `bensz-mimarlik`**
   - Permissions → Repository permissions → **Contents: Read and write**
2. Kökteki `index.html`'i aç → **Medya & Yayın → Yayınla & Yedekle →
   "GitHub Pages'e Yayınla — Erişim Anahtarı Yöntemi (Alternatif)"**
   kartındaki alana anahtarı yapıştır → **Anahtarı Kaydet** → **GitHub'a Yayınla**.
3. Stüdyo `yayin/site-data.js` dosyasını GitHub API ile depoya işler; GitHub
   Actions siteyi 1-2 dakika içinde yeniden derleyip yayınlar.

Anahtar yalnızca **senin tarayıcında** (`localStorage`) tutulur; site verisine,
`yayin/site-data.js` dosyasına ve depoya asla yazılmaz. "Anahtarı Sil"
düğmesiyle tarayıcıdan kaldırabilirsin. Anahtarı olmayan hiç kimse depoya
yazamaz; GitHub Pages yalnızca herkese açık siteyi gösterir.

Not: Yüklediğin görseller `site-data.js` içine gömülüdür (veri URL'si), bu
yüzden tek dosyalık yayınla birlikte otomatik gider. Yeni bir yerleşik görsel
veya tema kod değişikliği yaptıysan önce bilgisayarında `npm run build` çalıştır
(GitHub Actions zaten her yayında derlemeyi tekrar çalıştırır).
