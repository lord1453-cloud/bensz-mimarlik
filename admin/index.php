<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
cms_admin_require_auth();

$message = '';
$error = '';
if (($_GET['sync'] ?? '') === 'failed') {
    $error = 'Dosya yerel PHP sunucusuna yüklendi ancak GitHub Pages deposuna gönderilemedi. GitHub token izinlerini kontrol edin.';
} elseif (($_GET['sync'] ?? '') === 'local') {
    $message = 'Görsel yerel PHP sunucusuna yüklendi. GitHub ayarları olmadığı için Pages yayınına gönderilmedi.';
} elseif (($_GET['sync'] ?? '') === 'ok') {
    $message = 'Görsel GitHub deposuna eklendi; Pages Actions tamamlandığında yayına çıkacak.';
}
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!cms_verify_csrf($_POST['csrf_token'] ?? null)) {
        $error = 'Oturum doğrulaması başarısız. Sayfayı yenileyip tekrar deneyin.';
    } else {
        $raw = (string) ($_POST['content'] ?? '');
        if (strlen($raw) > 2_000_000) {
            $error = 'İçerik dosyası 2 MB sınırını aşıyor.';
        } else {
            try {
                $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
                if (!is_array($data) || !isset($data['site'], $data['projects']) || !is_array($data['projects'])) {
                    throw new RuntimeException('JSON içinde site ve projects alanları bulunmalı.');
                }
                unset($data['migrationPending']);
                $data['updatedAt'] = gmdate('c');
                cms_save_content($data);
                $action = ($_POST['action'] ?? 'save') === 'publish' ? 'publish' : 'save';
                if ($action === 'publish' && cms_github_is_configured()) {
                    try {
                        $commit = cms_github_publish_content($data);
                        $message = 'İçerik GitHub deposuna pushlandı. Pages Actions yayınlamayı tamamladığında site güncellenecek. Commit: ' . substr($commit, 0, 7);
                    } catch (Throwable $exception) {
                        $error = 'İçerik bu sunucuya kaydedildi ancak GitHub’a pushlanamadı: ' . $exception->getMessage();
                    }
                } elseif ($action === 'publish') {
                    $error = 'İçerik yerel olarak kaydedildi; GitHub’a pushlamak için admin/config.local.php içindeki GitHub token ayarını yapın.';
                } else {
                    $message = 'İçerik bu sunucuda kaydedildi. Canlı GitHub Pages sitesine göndermek için “GitHub’a pushla ve yayınla” düğmesine basın.';
                }
            } catch (JsonException $exception) {
                $error = 'JSON biçimi geçersiz: ' . $exception->getMessage();
            } catch (Throwable $exception) {
                $error = $exception->getMessage();
            }
        }
    }
}

$data = cms_load_content();
$editorValue = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
$csrf = cms_csrf_token();
$projectCount = count($data['projects'] ?? []);
$githubReady = cms_github_is_configured();
?>
<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>Yönetim · Bensz Mimarlık</title>
  <style>
    :root{font-family:Inter,"Segoe UI",sans-serif;color:#181715;background:#f5f2eb}*{box-sizing:border-box}body{margin:0}.top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px clamp(18px,4vw,56px);background:#faf9f6;border-bottom:1px solid #18171520}.brand{font-size:.72rem;letter-spacing:.18em;text-transform:uppercase;color:#8c6a4a}.top a{color:inherit}.wrap{width:min(1200px,100%);margin:0 auto;padding:32px 20px 70px}h1{font-size:clamp(1.8rem,4vw,2.7rem);font-weight:400;margin:8px 0}p{line-height:1.6;color:#57534d}.grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(260px,.7fr);gap:22px;align-items:start}.panel{padding:22px;background:#faf9f6;border:1px solid #18171520;margin:20px 0}textarea{width:100%;min-height:68vh;resize:vertical;padding:14px;border:1px solid #18171540;background:#fff;color:#181715;font:13px/1.5 Consolas,"Courier New",monospace;tab-size:2}.quick-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.quick-field{display:grid;gap:6px;margin:10px 0}.quick-field label{font-size:.75rem;color:#57534d}.quick-field input,.quick-field textarea{width:100%;min-height:42px;padding:10px;border:1px solid #18171535;background:white;font:inherit}.quick-field textarea{min-height:90px;resize:vertical}.project-fields{padding:16px 0;border-top:1px solid #18171520}.advanced{margin-top:24px}.advanced summary{cursor:pointer;color:#8c6a4a}.buttons{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}button,.button{display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:0 16px;border:1px solid #181715;background:#181715;color:#faf9f6;font:inherit;text-decoration:none;cursor:pointer}.button.secondary{color:#181715;background:transparent}.publish-btn{background:#8c6a4a;border-color:#8c6a4a}.notice{padding:12px 14px;border:1px solid #2e6b4750;background:#f1f7f1;color:#245538}.error{padding:12px 14px;border:1px solid #a63a2e55;background:#fbf4f2;color:#8d2d23}.small{font-size:.82rem}.upload input{max-width:100%;margin:12px 0}.pathbox{width:100%;padding:10px;border:1px solid #18171530;background:white;overflow-wrap:anywhere}.stats{display:flex;gap:20px;flex-wrap:wrap;font-size:.8rem;color:#57534d}.tip{padding-left:18px;line-height:1.7;color:#57534d}.logout{margin:0}.logout button{min-height:36px}@media(max-width:850px){.grid{grid-template-columns:1fr}textarea{min-height:55vh}}@media(max-width:600px){.quick-grid{grid-template-columns:1fr}}
  </style>
</head>
<body>
  <header class="top">
    <div><div class="brand">Bensz Mimarlık · Yönetim</div><div class="small">Oturum açık</div></div>
    <form class="logout" method="post" action="logout.php"><input type="hidden" name="csrf_token" value="<?= cms_escape($csrf) ?>"><button type="submit">Çıkış</button></form>
  </header>
  <main class="wrap">
    <h1>Site içeriğini düzenle</h1>
    <p>Bu ekranda yayımlanmış metinler, tasarım ayarları, galeriler, görsel yolları ve <?= (int) $projectCount ?> proje kartı tek bir JSON dosyasında saklanır.</p>
    <div class="stats"><span>Kaynak: <code>data/icerik.json</code></span><span>Son kayıt: <?= cms_escape((string) ($data['updatedAt'] ?? 'henüz yok')) ?></span><span>GitHub Pages eşitlemesi: <?= $githubReady ? 'hazır' : 'ayarlanmamış' ?></span></div>
    <?php if ($message !== ''): ?><p class="notice" role="status"><?= cms_escape($message) ?></p><?php endif; ?>
    <?php if ($error !== ''): ?><p class="error" role="alert"><?= cms_escape($error) ?></p><?php endif; ?>
    <div class="grid">
      <section class="panel">
        <h2>İçerik ve tasarım verisi</h2>
        <p class="small">Yaygın metinleri, tema renklerini ve proje kartlarını buradan değiştirin; diğer tüm alanlar gelişmiş JSON bölümünde düzenlenebilir.</p>
        <form method="post" action="index.php" id="contentForm">
          <input type="hidden" name="csrf_token" value="<?= cms_escape($csrf) ?>">
          <h3>Temel site bilgileri</h3>
          <div class="quick-grid">
            <div class="quick-field"><label for="quickTitle">Tarayıcı / site başlığı</label><input id="quickTitle" data-json-path="site.htmlTitle" data-original="<?= cms_escape((string) ($data['site']['htmlTitle'] ?? '')) ?>" value="<?= cms_escape((string) ($data['site']['htmlTitle'] ?? '')) ?>"></div>
            <div class="quick-field"><label for="quickDescription">Arama açıklaması</label><input id="quickDescription" data-json-path="site.metaDescription" data-original="<?= cms_escape((string) ($data['site']['metaDescription'] ?? '')) ?>" value="<?= cms_escape((string) ($data['site']['metaDescription'] ?? '')) ?>"></div>
            <div class="quick-field"><label for="quickConceptTitle">Ana sayfa başlığı</label><input id="quickConceptTitle" data-json-path="home.conceptTitle" data-original="<?= cms_escape((string) ($data['home']['conceptTitle'] ?? '')) ?>" value="<?= cms_escape((string) ($data['home']['conceptTitle'] ?? '')) ?>"></div>
            <div class="quick-field"><label for="quickAbout">Hakkında başlığı</label><input id="quickAbout" data-json-path="about.headline" data-original="<?= cms_escape((string) ($data['about']['headline'] ?? '')) ?>" value="<?= cms_escape((string) ($data['about']['headline'] ?? '')) ?>"></div>
            <div class="quick-field"><label for="quickVisual">Visual alt başlığı</label><input id="quickVisual" data-json-path="visual.subtitle" data-original="<?= cms_escape((string) ($data['visual']['subtitle'] ?? '')) ?>" value="<?= cms_escape((string) ($data['visual']['subtitle'] ?? '')) ?>"></div>
            <div class="quick-field"><label for="quickAtolye">Atölye alt başlığı</label><input id="quickAtolye" data-json-path="atolye.subtitle" data-original="<?= cms_escape((string) ($data['atolye']['subtitle'] ?? '')) ?>" value="<?= cms_escape((string) ($data['atolye']['subtitle'] ?? '')) ?>"></div>
            <div class="quick-field"><label for="quickBg">Zemin rengi</label><input id="quickBg" type="color" data-json-path="design.bg" data-original="<?= cms_escape((string) ($data['design']['bg'] ?? '#FAF9F6')) ?>" value="<?= cms_escape((string) ($data['design']['bg'] ?? '#FAF9F6')) ?>"></div>
            <div class="quick-field"><label for="quickAccent">Vurgu rengi</label><input id="quickAccent" type="color" data-json-path="design.accent" data-original="<?= cms_escape((string) ($data['design']['accent'] ?? '#8C6A4A')) ?>" value="<?= cms_escape((string) ($data['design']['accent'] ?? '#8C6A4A')) ?>"></div>
          </div>
          <div class="quick-field"><label for="quickConceptBody">Ana sayfa tanıtım metni</label><textarea id="quickConceptBody" data-json-path="home.conceptBody" data-original="<?= cms_escape((string) ($data['home']['conceptBody'] ?? '')) ?>"><?= cms_escape((string) ($data['home']['conceptBody'] ?? '')) ?></textarea></div>
          <h3>Projeler (<?= (int) $projectCount ?>)</h3>
          <?php foreach (($data['projects'] ?? []) as $projectIndex => $project): ?>
            <div class="project-fields"><strong><?= cms_escape((string) ($project['code'] ?? ('Proje ' . ($projectIndex + 1)))) ?></strong><div class="quick-grid">
              <?php foreach (['title' => 'Proje adı', 'category' => 'Kategori', 'location' => 'Konum', 'year' => 'Yıl'] as $projectField => $projectLabel): $projectValue = (string) ($project[$projectField] ?? ''); ?>
                <div class="quick-field"><label><?= cms_escape($projectLabel) ?></label><input data-json-path="projects.<?= (int) $projectIndex ?>.<?= cms_escape($projectField) ?>" data-original="<?= cms_escape($projectValue) ?>" value="<?= cms_escape($projectValue) ?>"></div>
              <?php endforeach; ?>
            </div><div class="quick-field"><label>Proje açıklaması</label><textarea data-json-path="projects.<?= (int) $projectIndex ?>.summary" data-original="<?= cms_escape((string) ($project['summary'] ?? '')) ?>"><?= cms_escape((string) ($project['summary'] ?? '')) ?></textarea></div></div>
          <?php endforeach; ?>
          <details class="advanced"><summary>Gelişmiş düzenleme — tüm JSON'u aç</summary><p class="small">Görsel yolları, galeriler ve diğer tüm içerik alanları bu veride bulunur.</p><textarea name="content" id="contentJson" spellcheck="false" aria-label="Site içerik JSON verisi"><?= cms_escape((string) $editorValue) ?></textarea></details>
          <div class="buttons"><button type="submit" name="action" value="save">Kaydet</button><button class="publish-btn" type="submit" name="action" value="publish">GitHub’a pushla ve yayınla</button><a class="button secondary" href="../yayin/" target="_blank" rel="noopener">Önizlemeyi aç</a></div>
        </form>
      </section>
      <aside>
        <section class="panel upload">
          <h2>Görsel yükle</h2>
          <p class="small">JPG, JPEG, PNG veya WebP · en fazla 5 MB. Dosyalar yayın görselleri klasörüne eklenir.</p>
          <form method="post" action="upload.php" enctype="multipart/form-data">
            <input type="hidden" name="csrf_token" value="<?= cms_escape($csrf) ?>">
            <input type="file" name="image" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" required>
            <button type="submit">Görseli yükle</button>
          </form>
          <?php if (isset($_GET['uploaded'])): $uploaded = (string) $_GET['uploaded']; ?>
            <p class="small">Yükleme tamamlandı. Bu yolu JSON içindeki ilgili <code>src</code> veya <code>portraitSrc</code> alanına ekleyin:</p>
            <div class="pathbox" id="uploadedPath"><?= cms_escape($uploaded) ?></div>
            <button class="button secondary" id="copyPath" type="button">Yolu kopyala</button>
          <?php endif; ?>
        </section>
        <section class="panel">
          <h2>Hızlı alan rehberi</h2>
          <ul class="tip">
            <li>Site başlığı: <code>site.htmlTitle</code></li>
            <li>Ana sayfa metni: <code>home.conceptTitle</code>, <code>home.conceptBody</code></li>
            <li>Tema: <code>design.bg</code>, <code>design.ink</code>, <code>design.accent</code></li>
            <li>Projeler: <code>projects</code> dizisi; görsel yolları <code>assets/...</code> biçiminde</li>
            <li>Hakkında: <code>about.headline</code> ve <code>about.paragraphs</code></li>
          </ul>
          <p class="small">Görseli yükledikten sonra çıkan <code>assets/uploads/...</code> yolunu uygun görsel alanına yazın ve JSON'u kaydedin.</p>
        </section>
      </aside>
    </div>
  </main>
  <script>
    document.getElementById('contentForm')?.addEventListener('submit', () => {
      const editor = document.getElementById('contentJson');
      if (!editor) return;
      let data;
      try { data = JSON.parse(editor.value); } catch (_) { return; }
      document.querySelectorAll('[data-json-path]').forEach((field) => {
        if (field.value === field.dataset.original) return;
        const parts = field.dataset.jsonPath.split('.');
        let target = data;
        parts.slice(0, -1).forEach((part, index) => {
          const key = /^\d+$/.test(part) ? Number(part) : part;
          const next = parts[index + 1];
          if (target[key] == null) target[key] = /^\d+$/.test(next) ? [] : {};
          target = target[key];
        });
        const last = parts[parts.length - 1];
        target[/^\d+$/.test(last) ? Number(last) : last] = field.value;
      });
      editor.value = JSON.stringify(data, null, 2);
    });
    document.getElementById('copyPath')?.addEventListener('click', async () => {
      const path = document.getElementById('uploadedPath')?.textContent?.trim() || '';
      try { await navigator.clipboard.writeText(path); } catch (_) {}
    });
  </script>
</body>
</html>
