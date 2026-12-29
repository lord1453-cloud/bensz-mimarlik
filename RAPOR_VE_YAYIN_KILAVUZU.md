# Bensz Mimarlık — 30 Mimarlık Sitesi Analizi ve Renk Raporu

> Bu dosyanın eski statik yayın talimatları artık geçerli değildir. Güncel PHP yönetim + GitHub Pages yayın akışı için `YONETIM_VE_YAYIN.md` dosyasını izleyin. GitHub Pages yalnızca `yayin/` içeriğini yayımlar; PHP yönetimi ayrı bir PHP sunucusunda çalışır.

**Hazırlanma Tarihi:** 2026  
**Proje Klasörü:** `bensz mimarlık`  
**Özel yönetim sayfası:** kökteki `index.html` (yalnızca site sahibinin bilgisayarında)  
**Herkese açık yayın paketi:** `yayin/` (sunucuya yalnızca bu klasör yüklenir)  
**İnteraktif Rapor:** `rapor.html`  
**Yönetim ve yayın talimatları:** `YONETIM_VE_YAYIN.md`

---

## 1. Yönetici Özeti: En Çok Rağbet Gören Mimarlık Web Tasarımı Nedir?

Küresel çapta en çok ödül alan (Awwwards SOTD, CSS Design Awards, ArchDaily), Pritzker ödüllü uluslararası devlerin ve Türkiye’nin önde gelen mimarlık ofislerinin web siteleri incelendiğinde ortak bir gerçek ortaya çıkmaktadır: **Mimarlık sitelerinde web arayüzü bir "vitrin süsü" değil, mimari fotoğrafı ve mekân hissini taşıyan sessiz bir galeri duvarıdır.**

2025–2026 döneminde müşterilerden en çok rağbet gören ve dönüşüm (randevu/proje talebi) oranı en yüksek tasarım dili **“Sıcak Organik Minimalizm (Warm Editorial Minimalism)”** olmuştur:
1. **Yapısal Izgara Disiplini (`1px` Çizgiler):** Yumuşatılmış balon kartlar, neon butonlar ve ağır gölgeler yerine mimari paftalardan esinlenen `1px` ince ızgara çizgileri (`hairline grid`) ve keskin köşeler (`0px radius`).
2. **Çift Modlu Proje Deneyimi:** Kullanıcıların projeleri hem dergi estetiğinde **Asimetrik Galeri** olarak gezebilmesi hem de tek tıkla **İnteraktif Arşiv Dizini** (satır üzerine gelince önizleme açan teknik tablo) görünümüne geçebilmesi.
3. **Editoryal Başlık + Teknik Etiket Tipografi:** Büyük ölçekli editoryal başlıklar ile m², yıl, konum gibi teknik verileri taşıyan küçük, harf aralıklı etiketlerin birleşimi. *(Bensz Mimarlık'ta gövde metni Inter, el yazısı vurgular Caveat; ikisi de siteyle birlikte kendi sunucumuzda barındırılır.)*
4. **Hızlı Monografi Çekmecesi:** Sayfa değiştirip kullanıcıyı kaybetmek yerine, tıklanan projenin sağdan açılan monografi penceresinde künyesi ve hikâyesiyle sunulması.

---

## 2. Analiz Edilen 30 Mimarlık Web Sitesi (Küresel + Butik + Türkiye)

### Grup A — Küresel İkonik ve Büyük Ölçekli Stüdyolar (10 Site)

| # | Stüdyo | Web Adresi | Yerleşim & UX Yaklaşımı | Baskın Renk Sistemi | Tipografi |
|---|--------|------------|-------------------------|---------------------|-----------|
| 1 | **BIG (Bjarke Ingels Group)** | `big.dk` | Veritabanı matrisi, çoklu proje indeksleme | Açık nötr zemin (`#FFF`/`#F5F5F5`), siyah UI + renkli proje ikonları | Çağdaş geometrik sans (*Everett*) |
| 2 | **Foster + Partners** | `fosterandpartners.com` | Kurumsal, modüler uzmanlık ve haber ızgarası | Porselen beyazı, gece mavisi, seçici çelik/turuncu vurgular | Mühendislik groteski (*Akzidenz-Grotesk*) |
| 3 | **Snøhetta** | `snohetta.com` | Fotoğraf odaklı, akışkan yatay/dikey anlatım | İskandinav toprak tonları, yumuşak gri, kömür | Özel hümanist grotesk (*Dovre Social*) |
| 4 | **Zaha Hadid Architects** | `zha.com` | Tam ekran parametrik görsel arşivi | Yüksek kontrast monokrom (siyah, koyu gri, beyaz) | Özel kesimli sans (*Zaha Hadid Sans*) |
| 5 | **Herzog & de Meuron** | `herzogdemeuron.com` | Etiket tabanlı açık araştırma ve çizim matrisi | İsviçre grisi skalası, beyaz ve siyah | Keskin İsviçre ızgara tipografisi |
| 6 | **OMA** | `oma.eu` | Çift modlu: sıkı filtreleme + çağrışımsal akış | Tamamen nötr gri/siyah/beyaz (sıfır süs rengi) | İşlevsel, ham veri odaklı sans-serif |
| 7 | **David Chipperfield** | `davidchipperfield.com` | Katı editoryal arşiv ızgarası | Saf monokrom (`#FFFFFF` & `#000000`) | Özel *DCA Monument Grotesk* |
| 8 | **Renzo Piano (RPBW)** | `rpbw.com` | Işık ve eskiz odaklı "atölye" modülerliği | Havadar kırık beyazlar, nötr griler, kömür | Teknik neo-grotesk (*IBM Plex Sans* çizgisi) |
| 9 | **SANAA** | `sanaa.co.jp` | Ağırlıksız, çok geniş negatif boşluklu dizin | Ultra sade beyaz ve soluk gri | İnce, geniş harf aralıklı sans-serif |
| 10 | **MAD Architects** | `i-mad.com` | Akışkan fütüristik video ve tam ekran sahneler | Derin koyu zemin + parlak beyaz + terakota/mercan vurgu | Geniş ölçekli modern sans-serif |

### Grup B — Ödüllü Minimalist, Dokunsal & Editoryal Butik Ofisler (12 Site)

| # | Stüdyo | Web Adresi | Yerleşim & UX Yaklaşımı | Baskın Renk Sistemi | Tipografi |
|---|--------|------------|-------------------------|---------------------|-----------|
| 11 | **Kengo Kuma (KKAA)** | `kkaa.co.jp` | Galeri duvarı hissi veren negatif boşluk | Saf beyaz zemin, kömür metin, ahşap/taş fotoğraf | Sessiz minimal sans-serif |
| 12 | **John Pawson** | `johnpawson.com` | Manastır sadeliğinde oran ve ışık vurgusu | "Whitescale" kireç, parşömen (`#F7F6F2`), taş grisi (`#E5E5E3`) | Çok sade, nefes alan tipografi |
| 13 | **Selldorf Architects** | `selldorf.com` | Referans noktası editoryal beyaz alan indeksi | Temiz galeri beyazı, zarif koyu gri | Rafine, sakin editoryal tipografi |
| 14 | **Studio Mumbai** | `studiomumbai.com` | Zanaat ve yapım sürecini anlatan organik akış | Toprak, kil, kireç sıva ve ham ahşap tonları | Editoryal serif ve sans dengesi |
| 15 | **Olson Kundig** | `olsonkundig.com` | Sinematik endüstriyel & kırsal editoryal | Soluk sıva (`#EFECE6`), meşe (`#C8B195`), paslı çelik (`#3A2E2B`) | Güçlü editoryal başlık + takip aralıklı meta |
| 16 | **Norm Architects** | `normcph.com` | Sakin tempolu İskandinav lüks portfolyosu | Sıcak taş, kum, kil, koyu ceviz ve kömür | İnce ağırlıklı serif + temiz sans |
| 17 | **Vincent Van Duysen** | `vincentvanduysen.com` | Anıtsal ve yalın görsel günlük akışı | Kemik, sıva, sıcak çamur, arduvaz, zeytin | Zarif küçük harf/izli sans + serif |
| 18 | **Dorte Mandrup** | `dortemandrup.dk` | İskandinav keskinliği, `1px` ince ızgara hatları | Nötr taş/beyaz zemin + dramatik peyzaj kontrastı | Keskin grotesk sans-serif |
| 19 | **Kéré Architecture** | `kerearchitecture.com` | Malzeme + eskiz katmanlı topluluk anlatımı | Doğal toprak tonları, sıcak bej ve kömür | Modern okunaklı sans-serif |
| 20 | **Valerio Olgiati** | `olgiati.ch` | Monolitik, sert brütalist boşluk | Keskin siyah-beyaz yüksek kontrast | Sert minimalist sans-serif |
| 21 | **RCR Arquitectes** | `rcrarquitectes.es` | Atmosferik gölge ve saydam katmanlar | Derin gölge tonları, sıcak corten/toprak geçişleri | Şiirsel editoryal minimalizm |
| 22 | **Sou Fujimoto** | `sou-fujimoto.net` | Şeffaf ve havadar "aradalık" yerleşimi | Saf beyaz ve soluk gri zemin, maket/cam beyazları | Çok ince, ferah sans-serif |

### Grup C — Türkiye’nin Önde Gelen Mimarlık Ofisleri (8 Site)

| # | Stüdyo | Web Adresi | Yerleşim & UX Yaklaşımı | Baskın Renk Sistemi | Tipografi |
|---|--------|------------|-------------------------|---------------------|-----------|
| 23 | **Tabanlıoğlu Mimarlık** | `tabanlioglu.com` | Tipoloji/konum filtreli kurumsal arşiv | Saf beyaz zemin, keskin siyah UI monokromu | Temiz geometrik sans-serif |
| 24 | **EAA — Emre Arolat** | `emrearolat.com` | Ödüllü, müze atmosferinde tam ekran anlatım | Koyu antrasit/kömür ile net beyaz geçişleri | Karakterli editoryal neo-grotesk |
| 25 | **GAD Architecture** | `gadarchitecture.com` | Deneysel strüktür ve kentsel proje vitrini | Yüksek kontrast siyah/beyaz + güçlü medya | Çağdaş modern sans-serif |
| 26 | **Erginoğlu & Çalışlar** | `e-c.com.tr` | Restorasyon ve kurumsal yapı arşivi | Beyaz küp galeri zemini, orta gri ayrıcılar (`#777`) | Net, işlevsel teknik sans |
| 27 | **Autoban** | `autoban212.com` | Deneyimsel iç mekân ve hikâye odaklı vitrin | Sıcak beyazlar, zengin kömür, yumuşak taş grisi | Moda ve editoryal çizgide sans |
| 28 | **DB Architects** | `dbarchitects.com.tr` | Yarışma ve büyük ölçekli kent arşivi | Klasik beyaz, koyu gri ve siyah | Okunaklı tablo/künye odaklı sans |
| 29 | **Salon Alper Derinboğaz** | `alperderinbogaz.com` | Avangard mekânsal deney ve dijital üretim | Minimal açık/koyu yapısal çerçeveleme | Fütüristik yalın sans-serif |
| 30 | **Yazgan Tasarım Mimarlık** | `yazgandesign.com` | Esnek matris ızgara sistemi | Beyaz/açık gri/siyah + projeden gelen renk vurgusu | Modern yapısal sans-serif |

---

## 3. Renk Analizi ve Bensz Mimarlık Renk Kararı

30 sitenin renk dağılımı incelendiğinde 4 ana küme ortaya çıkmaktadır:

1. **Saf Monokrom / "White Cube" (%40 — 12/30 site):** `#FFFFFF` ve `#000000`. *(Chipperfield, Tabanlıoğlu, Olgiati, SANAA, OMA, Erginoğlu & Çalışlar vb.)* Büyük ölçekli kamusal ve kurumsal arşivler için çok güçlüdür ancak özel konut/villa müşterileri için bazen fazla soğuk kalabilir.
2. **Sıcak Organik Minimalizm / "Kireç & Kömür" (%37 — 11/30 site):** `#F5F2EB`, `#E8DDCF`, `#EFECE6`, `#181715`, `#A66E4E`. *(Olson Kundig, Norm Architects, Vincent Van Duysen, Studio Mumbai, John Pawson, Autoban, Kengo Kuma vb.)* **2025–2026 Awwwards ve lüks konut/butik ofis projelerinde en çok rağbet gören ve göz yormayan birincil trenddir.**
3. **Koyu Sinematik Galeri / "Yanık Bazalt" (%13 — 4/30 site):** `#141311`, `#1A1A1A`, `#F2EFE9`. *(ZHA, EAA koyu sunumları, MAD, RCR)* Fotoğraflardaki mimari aydınlatmayı ve akşam sahnelerini tiyatral biçimde öne çıkarır.
4. **Veri Matrisi + Tek Sinyal Rengi (%10 — 3/30 site):** `#FAFAFA` + seçici turuncu/mavi/proje rengi. *(BIG, Foster+Partners, Yazgan)*

### Bensz Mimarlık İçin Seçilen Çift Kişilikli Renk Sistemi
Bensz Mimarlık web sitesi, müşterinin hem **Sıcak Organik Minimalizm** huzurunu hem de **Koyu Galeri** dramatik etkisini deneyimleyebilmesi için çift temalı tasarlandı:

- **Gündüz Teması (Varsayılan — Kırık Beyaz & Sıcak Taş):** (`styles.css` içindeki güncel değerler)
  - Ana Zemin: `#FAF9F6` *(Kırık Beyaz — parlama yapmayan müze kâğıdı hissi)*
  - İkincil Yüzey: `#F3F1EB` *(Yumuşak Taş)*, `#F4F2EC` *(Sahne Zemini)* ve plan zemininde `#F5F2EB`
  - Ana Metin: `#181715` *(Obsidyen Kömür)*
  - İkincil Metin: `#57534D` *(Koyu Taş Grisi)* & `#6B655C` *(Soluk Metin — WCAG AA kontrastı)*
  - Mimari Vurgu: `#8C6A4A` *(Sıcak Ceviz / Tunç)*
  - Izgara Çizgisi: `rgba(24, 23, 21, 0.11)` *(1px teknik çizim çizgisi)*
- **Gece Teması (Üst Menüden Tek Tıkla — Yanık Bazalt & Bakır):**
  - Ana Zemin: `#141311` *(Derin Bazalt)*
  - İkincil Yüzey: `#1B1A17` *(Koyu Kömür)*
  - Metin: `#F2EFE9` *(Sıcak Tebeşir)*
  - Vurgu: `#C98A63` *(Sıcak Bakır / Tunç)*

---

## 4. Siteyi Nasıl Ücretsiz Yayınlarsınız? (Adım Adım)

Proje ikiye ayrılmıştır: **özel yönetim arayüzü** proje klasörünün kökündeki `index.html` dosyasıdır; **ziyaretçilere açık, düzenleme araçları içermeyen site** ise `yayin/` klasöründe hazırlanır. Her değişiklikten sonra yönetim stüdyosunda **Medya & Yayın → site-data.js Kaydet / İndir** seçeneğini kullanın. Yayına çıkarken yalnızca `yayin/` klasörünü yükleyin; proje kökünü, `owner-auth.js` dosyasını veya yönetim `index.html` dosyasını hiçbir zaman web sunucusuna koymayın.

Gerekirse public paketi proje klasöründe `node build-public-site.cjs` komutuyla yeniden oluşturun. Komut `app.js`, `styles.css` ve `assets/` dosyalarını günceller; var olan `yayin/site-data.js` özelleştirmelerinizi korur.

### Yöntem 1: En Hızlı Yol — Netlify Drop
1. [app.netlify.com/drop](https://app.netlify.com/drop) adresine gidin.
2. Proje klasörünün içindeki **`yayin` klasörünü** sürükleyip bırakın (üstteki `bensz mimarlık` kök klasörünü değil).
3. Netlify size HTTPS adresi verir. Ziyaretçiler bu yayında yalnızca siteyi gezebilir; düzenleme araçları ve yönetim girişi bu pakete dahil değildir.

### Yöntem 2: Cloudflare Pages
1. [dash.cloudflare.com](https://dash.cloudflare.com) üzerinden **Workers & Pages → Create → Pages → Direct Upload** yolunu izleyin.
2. Yükleme kaynağı olarak yalnızca `yayin/` klasörünü seçin.
3. Güncelleme yayımlarken yeni `yayin/` içeriğini yükleyin; yönetim klasörünü yüklemeyin.

### Yöntem 3: GitHub Pages
1. Site için ayrı bir depo oluşturun; depoya yalnızca `yayin/` klasörünün **içeriğini** (index.html, app.js, styles.css, site-data.js ve assets/) koyun.
2. Pages'i deponun kök klasörüne bağlayın.
3. Özel yönetim proje klasörünü veya `owner-auth.js` dosyasını halka açık depoya eklemeyin.

### İletişim Formunu Ücretsiz E-postaya Bağlama (İsteğe Bağlı)
Form varsayılan olarak site ziyaretçisinin tarayıcısında çalışır. İstekleri e-postaya iletmek için Formspree/Web3Forms gibi bir servis yapılandırın ve yönetim stüdyosundan ilgili ayarları yapın. HTML üzerinde manuel değişiklik yapacaksanız şablon olan kök `index.html` dosyasını düzenleyin, `node build-public-site.cjs` çalıştırın ve yalnızca güncel `yayin/` klasörünü yayımlayın.

---

## 5. Nasıl Ücretsiz Domain (Alan Adı) Alırsınız? (2026 Güncel Gerçekler)

Eskiden ücretsiz `.tk`, `.ml`, `.ga` veren Freenom kapandığı için 2026 yılında geçerli **gerçek ve güvenilir yöntemler** şunlardır:

### A. %100 Ücretsiz Alt Alan Adları (Kredi Kartı Gerekmez)
1. **Cloudflare / Vercel / Netlify / GitHub Alt Alan Adları:**
   - `benszmimarlik.pages.dev`
   - `benszmimarlik.vercel.app`
   - `benszmimarlik.netlify.app`
   - `benszmimarlik.github.io`
   - *Avantajı:* Hiçbir zaman sürpriz şekilde kapanmaz, ücretsiz SSL ile gelir, kurumsal görünümlüdür ve arama motorlarında sorunsuz çalışır.
2. **`eu.org` (Ücretsiz Süresiz Alan Adı):**
   - [nic.eu.org](https://nic.eu.org) adresinden `benszmimarlik.eu.org` gibi bir alan adına ücretsiz başvurabilirsiniz.
   - *Not:* 1996’dan beri çalışan güvenilir bir sistemdir ancak başvurular manuel incelendiği için onay süreci **birkaç haftadan birkaç aya kadar** sürebilir ve başvuru öncesi DNS sunucularını (örn. Cloudflare veya Hurricane Electric Free DNS) tanımlamanız gerekir.
3. **`is-a.dev` / `js.org`:**
   - GitHub üzerinden Pull Request açarak ücretsiz `bensz.is-a.dev` alınabilir; ancak teknik olarak geliştirici portfolyoları için tasarlanmıştır.
4. **`pp.ua` (`nic.ua` üzerinden):**
   - Telegram/SMS doğrulaması ile 1 yıllık ücretsiz (yenilenebilir) alt alan adı sağlar. Ancak bu tür ücretsiz uzantılar spam nedeniyle zaman zaman politika değişikliğine uğrayabilir.

### B. Üniversite Öğrencisiyseniz: %100 Ücretsiz `.me` veya `.tech` Domain (1 Yıl)
1. **GitHub Student Developer Pack** (`education.github.com/pack`) sayfasına `.edu.tr` uzantılı üniversite e-postanız veya öğrenci belgenizle başvurun.
2. Onaylandıktan sonra paketteki **Namecheap** kuponuyla 1 yıl boyunca **tamamen ücretsiz `.me`** (örn. `benszmimarlik.me`) veya **`.tech`** alan adı alabilirsiniz. *(Not: 1. yıl ücretsizdir; 2. yıldan itibaren yenileme ücreti ödenir, istemezseniz yenilemezsiniz.)*

### C. Kurumsal Mimarlık Ofisi İçin En Mantıklı Gerçek Domain: `.com.tr` (TRABİS)
Eğer **Bensz Mimarlık** gerçek müşteri ve müteahhit/villa sahibi kazanacaksa, `eu.org` veya ücretsiz alt alan adları yerine **`.com.tr`** almak en yüksek güveni verir:
- **TRABİS** sistemi sayesinde artık `.com.tr` almak için şirket evrakı veya marka tescili **gerekmemektedir** (ilk gelen alır kuralı).
- Yetkili Türk kayıt firmalarında (METUnic, Turhost, Güzel Hosting, İsim Kayıt vb.) `.com.tr` yıllık ücreti ortalama **100 – 350 TL** bandındadır.
- Bu domaini alıp DNS’ini ücretsiz **Cloudflare Pages** veya **Netlify** hesabınıza bağlarsanız, **hosting için 0 TL** ödeyerek tamamen profesyonel bir `benszmimarlik.com.tr` sitesine sahip olursunuz!
