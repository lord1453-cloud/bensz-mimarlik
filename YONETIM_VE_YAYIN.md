# Bensz Mimarlık — GitHub Pages ve Statik Mini CMS

## Yapı

- Ziyaretçi sayfası `yayin/index.html`, içerikleri `data/icerik.json` dosyasından tarayıcıda `fetch` ile okur. Yayın katmanında düzenleme düğmesi, yönetim bağlantısı veya editör scripti bulunmaz.
- Yönetim ekranı `admin/index.html`, `admin/admin.js` ve `admin/admin.css` dosyalarından oluşur. PHP, veritabanı veya sunucu oturumu gerekmez.
- Panel, GitHub REST API ile `data/icerik.json` dosyasını doğrudan `main` dalına commit eder. Görseller `images/` klasörüne Base64 olarak yüklenir.
- GitHub Actions her push sonrası statik yayın paketini oluşturur ve GitHub Pages'e dağıtır. Yayın güncellemesi genellikle 10–30 saniye sürer.

## GitHub Pages adresleri

Yayın açıldıktan sonra:

- Site: `https://lord1453-cloud.github.io/bensz-mimarlik/`
- Yönetim: `https://lord1453-cloud.github.io/bensz-mimarlik/admin/`

Depo ayarlarında **Settings → Pages → Build and deployment → Source: GitHub Actions** seçili olmalıdır.

## Yönetim paneline giriş

1. GitHub'da **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token** bölümüne gidin.
2. **Resource owner:** `lord1453-cloud`; **Repository access:** yalnızca `bensz-mimarlik` seçin.
3. **Repository permissions → Contents:** `Read and write` verin. Metadata izni otomatik olarak Read-only kalır.
4. Tokenı oluşturup kopyalayın; `/admin/` ekranındaki giriş alanına yapıştırın.
5. Token yalnızca `sessionStorage` içinde saklanır. Kaynak dosyalara, `localStorage`'a veya yayına yazılmaz.
6. **Çıkış** düğmesi tokenı ve otomatik kayıt tercihini oturumdan siler. Sekmeyi kapatmak da oturumu temizler. Şüpheli durumda tokenı GitHub ayarlarından iptal edin.
7. Tokenı sohbet, ekran görüntüsü veya commit içine koymayın.

## Görsel mini CMS kullanımı

Yönetim ekranı iki bölümlüdür: solda sitenin canlı önizlemesi, sağda seçili öğenin düzenleme formu bulunur.

- **Doğrudan düzenleme:** **Düzenleme Modu** açıkken önizlemede bir fotoğrafa, başlığa, açıklamaya, proje kartına, galeri görseline, moodboard kartına veya menü öğesine tıklayın. İlgili form sağda açılır.
- **Canlı önizleme:** Formda yaptığınız değişiklikler kaydetmeyi beklemeden önizlemeye anında yansır. Üstteki sayfa sekmeleriyle Ana Sayfa, Projeler, Visual, Atölye, Hakkında ve Ön Görüşme sayfaları arasında geçebilirsiniz.
- **Gezinme modu:** Düzenleme Modu kapatıldığında önizleme ziyaretçi gibi kullanılabilir; bağlantılar ve galeri çalışır.
- **Proje detayı:** Proje formundaki **Proje detay sayfasını aç** düğmesiyle moodboard kartlarını ve teknik bilgileri önizleyip düzenleyebilirsiniz.
- **Görsel alanı:** Formdaki alana JPG, JPEG, PNG veya WebP dosyalarını sürükleyip bırakın ya da tıklayıp seçin. Dosya `images/` klasörüne yüklenir, yolu karta otomatik yazılır ve önizlemede hemen görünür. Sınır 5 MB'tır.
- **Yapı & Sıralama sekmesi:** Bölüm, içerik bloğu ve proje kartlarını sürükleyerek sıralayın. **Yeni Blok/Proje Ekle** düğmesiyle yeni içerik ekleyin; eklenen blok ana sayfada, proje kartı projeler bölümünde görünür. Blok ve projeler silinebilir; bölümler sabit menü yapısını korur.
- **Otomatik Kayıt** açıkken değişiklikten kısa süre sonra GitHub'a commit atılır. Kapalıyken **Kaydet ve Yayınla** düğmesini kullanın.
- Durum çubuğu `Kaydediliyor…`, `GitHub'a gönderildi, yayın 10–30 saniye içinde güncellenir.` ve hata mesajlarını gösterir.

## İçerik alanları

- `site.htmlTitle`, `site.metaDescription`: sayfa başlığı ve açıklaması
- `home.conceptTitle`, `home.conceptBody`: ana sayfa tanıtımı
- `site.navItems`: üst menü sırası ve görünürlüğü
- `blocks`: ana sayfada yayınlanan serbest içerik blokları
- `projects`: proje kartları; sıralama proje dizininde ve kolajda kullanılır
- `assets`, `visual`, `atolye`: galeri içerikleri
- `design`: renk ve tipografi değerleri

## Yayın paketi ve güvenlik

- Pages workflow'u `data/icerik.json`, `admin/index.html`, `admin/admin.js`, `admin/admin.css` ve `images/` klasörünü statik pakete ekler.
- Yayın paketinde PHP dosyaları, `.htaccess` dosyaları ve eski `site-data.js` bulunmaz.
- Görsel yükleme uzantı ve MIME kontrolünden geçer. İçerik GitHub'a gönderilmeden önce paneldeki veri doğrulanır.
- Token yalnızca GitHub API yetkisine sahip olduğu depoya yazabilir. Fine-grained token kullanın ve yalnızca gerekli izni verin.

## Yerel deneme

Statik dosyaları herhangi bir yerel web sunucusuyla açabilirsiniz:

- XAMPP: proje `C:\xampp\htdocs\bensz-mimarlik` içindeyse site `http://localhost/bensz-mimarlik/yayin/`, yönetim `http://localhost/bensz-mimarlik/admin/` adresinde açılır.
- PHP gerekmez; yönetim ekranı da GitHub API'ye tarayıcıdan bağlanır.

`npm run build` yayın paketini üretir, `npm run verify` statik güvenlik ve içerik kontrollerini çalıştırır.
