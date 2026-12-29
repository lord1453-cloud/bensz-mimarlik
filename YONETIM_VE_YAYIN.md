# Bensz Mimarlık — GitHub Pages + PHP Yönetim

## Katmanlar ve çalışma akışı

- Ziyaretçilerin gördüğü site GitHub Pages'te kalır. Pages yalnızca statik HTML/CSS/JS sunar; PHP çalıştırmaz.
- Yönetim paneli `/admin/` PHP ile çalışır. Yerel denemede Laragon, çevrimiçi yönetimde PHP destekli ayrı bir hosting kullanılır.
- İçerik tek kaynak olarak `data/icerik.json` dosyasına kaydedilir.
- Yönetici hesabı ve GitHub erişim anahtarı yalnızca PHP sunucusundaki `admin/config.local.php` dosyasında tutulur; bu dosya Git'e girmez.
- **Kaydet** yalnızca PHP sunucusundaki `data/icerik.json` dosyasını günceller. **GitHub’a pushla ve yayınla** düğmesi içeriği JSON’a kaydeder ve `data/icerik.json` ile GitHub Pages'in kullandığı `yayin/site-data.js` dosyalarını tek commit ile gönderir. `pages.yml` workflow'u `npm run build` çalıştırır ve yalnızca statik `yayin/` içeriğini Pages'e dağıtır.
- Yüklenen fotoğraflar hem PHP sunucusunun `yayin/assets/uploads/` klasörüne hem GitHub deposuna eklenir. Actions build'i tamamlanınca Pages'te kullanılabilir.

## İlk kurulum — XAMPP veya Laragon

1. XAMPP için depoyu `C:\xampp\htdocs\bensz-mimarlik` içine alın; Laragon için `www` altına koyun. Apache'yi başlatın; PHP 8+ ve `curl`, `fileinfo`, JSON eklentileri etkin olmalı. `upload_max_filesize=6M`, `post_max_size=7M` ayarlayın ve Apache'yi yeniden başlatın. `.htaccess`/`mod_rewrite` desteği açık olmalı.
2. Güçlü, benzersiz ve en az 8 karakterli yönetici parolası için proje terminalinde hash aracını çalıştırın; parolayı komut satırına koymayın:

   ```sh
   php scripts/generate-password-hash.php
   ```

3. `admin/config.local.php` oluşturun ve hash'i buraya koyun:

   ```php
   <?php
   return [
       'username' => 'admin',
       'password_hash' => 'HASH_CIKTISINI_BURAYA_YAPISTIRIN',
       'github_owner' => 'lord1453-cloud',
       'github_repo' => 'bensz-mimarlik',
       'github_branch' => 'main',
       'github_token' => 'GITHUB_FINE_GRAINED_TOKEN',
   ];
   ```

4. GitHub'da bu depo için fine-grained Personal Access Token oluşturun. Repository access yalnızca `bensz-mimarlik` olsun ve **Contents: Read and write** izni verin. Token'ı koda, tarayıcıya veya `yayin/` içine koymayın; sadece yukarıdaki yerel/hosting yapılandırmasında saklayın. Token üretmeden önce depo ayarlarının bu yetkiyi desteklediğini kontrol edin.
5. Yerel site: `http://localhost/bensz-mimarlik/`. Yönetim paneli: `http://localhost/bensz-mimarlik/admin/`. Klasör adınız farklıysa URL'yi ona göre değiştirin.
6. İlk PHP isteği, mevcut `yayin/site-data.js` içindeki mevcut metinleri, altı proje kartını, galerileri ve görsel yollarını `data/icerik.json` dosyasına bir kere aktarır. Bundan sonra JSON yönetim kaynağıdır.

## Studio paneli

`/admin/` artık iki bölmeli görsel stüdyodur: bir tarafta oturumunuza özel çalışan site önizlemesi, diğer tarafta tüm JSON şemasından oluşturulan ayar denetçisi bulunur. Önizlemede desteklenen başlık, proje kartı, galeri, Visual ve Atölye öğelerine tıklayınca karşılık gelen ayar seçilir. Arama kutusu; metin, renk, görsel yolu, tasarım, menü, proje ve galeri alanlarını bulur. Listelerde öğe ekleme, silme ve sıralama kontrolleri vardır. Masaüstü/mobil önizleme düğmeleri de bulunur.

Değişiklikler önce yalnızca yönetici oturumundaki önizlemeye gider; ziyaretçilere veya GitHub Pages'e otomatik yayın yapılmaz. **Taslağı kaydet** sunucudaki JSON'ı kaydeder; **GitHub'a pushla ve yayınla** ayrı bir commit ile canlı yayını başlatır.

## Yönetim ve yayın

1. `/admin/` adresinde `config.local.php` içindeki kullanıcı adı ve parola ile oturum açın. Kayıt sayfası yoktur.
2. Önizlemeyi tıklayarak ya da ayar denetçisi/arama alanlarını kullanarak içerik ve tasarımı düzenleyin. İstenirse gelişmiş JSON görünümünü açın; form gönderilirken JSON doğrulanır.
3. **Kaydet** yalnızca PHP sunucusundaki taslağı günceller. Canlıya göndermeye hazır olduğunuzda **GitHub’a pushla ve yayınla** düğmesine basın; güncel formu kaydeder ve `data/icerik.json` ile `yayin/site-data.js` dosyalarını tek commit ile GitHub'a yollar.
4. Görsel yüklemesi JPG, JPEG, PNG veya WebP ve en fazla 5 MB kabul eder. GitHub ayarları varsa görsel de depoya gönderilir. Panelin gösterdiği `assets/uploads/...` yolunu JSON'daki ilgili `src`/`portraitSrc` alanına ekleyip ardından **GitHub’a pushla ve yayınla** düğmesine basın.
5. GitHub Actions başarılı olduğunda Pages yayını genellikle 1–2 dakika içinde yenilenir. Depodaki **Actions** sekmesinden `GitHub Pages'e herkese acik siteyi dagit` workflow'unun durumunu kontrol edin.

Yaygın JSON alanları:

- Başlık: `site.htmlTitle`
- Ana sayfa: `home.conceptTitle`, `home.conceptBody`
- Renkler: `design.bg`, `design.ink`, `design.accent`
- Proje kartları: `projects` dizisi
- Hakkında: `about.headline`, `about.paragraphs`
- Galeriler: `assets`, `visual`, `atolye`

GitHub token ayarlanmamışsa panel yalnızca o PHP sunucusuna kaydeder ve bunu açıkça bildirir; GitHub Pages değişmez. PHP panelini çevrimiçi kullanacaksanız PHP dosyalarını PHP destekli bir hosting/subdomain'e kurun, `config.local.php` ve `data/` klasörünü koruyun. GitHub Pages üzerindeki `/admin/` URL'si çalışmaz; Pages PHP çalıştırmadığı için yönetim adresi PHP hostunuzun adresidir.

## Güvenlik ve yedek

- Oturum sunucu tarafındadır; parola `password_hash()`/`password_verify()` ile denetlenir. Oturum yenilenir, hatalı giriş denemeleri sınırlandırılır.
- Yönetim formları CSRF token kullanır. PHP çıktıları `htmlspecialchars()` ile kaçışlanır; içerik script içine güvenli JSON kodlamasıyla eklenir.
- `data/`, yönetici yapılandırması ve PHP yardımcı dosyaları HTTP'den korunur. Yükleme klasöründe PHP çalıştırılmaz.
- `data/icerik.json`, `yayin/assets/uploads/` ve GitHub commit geçmişini yedekleyin. Üretimde HTTPS kullanın.

## Eski yerel editör ve statik araçlar

Eski `studio.js`/`owner-auth.js` editörü artık yayın veya PHP CMS akışında kullanılmaz. Eski Node build hattı Pages'in statik paketini üretmek içindir; yönetim verisinin kaynağı `data/icerik.json`, Pages'in build girdisi ise CMS'in GitHub'a eşitlediği `yayin/site-data.js` dosyasıdır.
