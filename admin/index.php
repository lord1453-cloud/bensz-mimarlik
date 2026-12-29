<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
cms_admin_require_auth();

$message = '';
$error = '';
if (($_GET['sync'] ?? '') === 'failed') {
    $error = 'Görsel GitHub Pages deposuna gönderilemedi. GitHub token izinlerini kontrol edin.';
} elseif (($_GET['sync'] ?? '') === 'local') {
    $message = 'Görsel yerel sunucuya yüklendi. GitHub’a göndermek için içerikle birlikte pushlayın.';
} elseif (($_GET['sync'] ?? '') === 'ok') {
    $message = 'Görsel GitHub deposuna eklendi.';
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
                if (($_POST['action'] ?? 'save') === 'publish' && cms_github_is_configured()) {
                    try {
                        $commit = cms_github_publish_content($data);
                        $message = 'İçerik GitHub’a gönderildi. Pages Actions tamamlanınca yayın güncellenecek. Commit: ' . substr($commit, 0, 7);
                    } catch (Throwable $exception) {
                        $error = 'Yerel kayıt yapıldı ancak GitHub push başarısız: ' . $exception->getMessage();
                    }
                } elseif (($_POST['action'] ?? 'save') === 'publish') {
                    $error = 'Yerel kayıt yapıldı. GitHub push için admin/config.local.php içindeki tokenı ayarlayın.';
                } else {
                    $message = 'Taslak bu sunucuya kaydedildi. Canlıya göndermek için GitHub’a pushla düğmesini kullanın.';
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
$studioData = json_encode($data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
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
  <title>Studio · Bensz Mimarlık</title>
  <link rel="stylesheet" href="studio.css">
</head>
<body>
  <header class="studio-topbar">
    <a class="wordmark" href="../yayin/" target="_blank" rel="noopener"><span class="brand-mark">B</span><span><b>BENSZ</b><small>MİMARLIK · STUDIO</small></span></a>
    <div class="top-meta"><span class="status-dot"></span><span><?= $githubReady ? 'GitHub bağlantısı hazır' : 'Yerel çalışma' ?></span><span class="separator"></span><span><?= (int) $projectCount ?> proje</span></div>
    <form method="post" action="logout.php"><input type="hidden" name="csrf_token" value="<?= cms_escape($csrf) ?>"><button class="quiet-btn" type="submit">Çıkış</button></form>
  </header>
  <main class="studio-main">
    <div class="studio-heading"><div><p class="eyebrow">YÖNETİM STÜDYOSU</p><h1>Siteyi tasarla</h1><p class="subhead">Önizlemede bir öğeye tıklayın veya sağdaki ayrıntı listesinden düzenleyin.</p></div><div class="save-state" id="saveState"><?= cms_escape((string) ($data['updatedAt'] ?? '')) ?></div></div>
    <?php if ($message !== ''): ?><div class="notice" role="status"><?= cms_escape($message) ?></div><?php endif; ?>
    <?php if ($error !== ''): ?><div class="error" role="alert"><?= cms_escape($error) ?></div><?php endif; ?>
    <form method="post" action="index.php" id="studioForm">
      <input type="hidden" name="csrf_token" id="csrfToken" value="<?= cms_escape($csrf) ?>">
      <textarea name="content" id="contentJson" hidden><?= cms_escape((string) $editorValue) ?></textarea>
      <div class="action-row">
        <div class="draft-label"><span class="draft-indicator" id="draftIndicator"></span><span id="draftLabel">Taslak hazır</span></div>
        <div class="action-buttons">
          <button type="submit" name="action" value="save" class="btn btn-light">Taslağı kaydet</button>
          <button type="submit" name="action" value="publish" class="btn btn-publish">↗ GitHub’a pushla ve yayınla</button>
        </div>
      </div>
      <div class="studio-layout">
        <section class="preview-panel">
          <div class="panel-head"><div><span class="eyebrow">CANLI ÖNİZLEME</span><strong>Değişiklikler taslakta görünür</strong></div><div class="device-switch"><button type="button" class="is-active" data-device="desktop" aria-label="Masaüstü önizleme">▰</button><button type="button" data-device="mobile" aria-label="Mobil önizleme">▯</button><button type="button" id="refreshPreview" aria-label="Önizlemeyi yenile">↻</button></div></div>
          <div class="preview-stage" id="previewStage"><iframe id="previewFrame" src="preview.php" title="Bensz Mimarlık site önizlemesi" referrerpolicy="same-origin"></iframe></div>
          <div class="preview-foot"><span>Önizleme yalnızca sizin oturumunuzda görünür.</span><span id="previewStatus">Hazır</span></div>
        </section>
        <aside class="inspector-panel">
          <div class="inspector-head"><div><span class="eyebrow">AYARLAR</span><strong id="selectedLabel">Tüm site ayarları</strong></div><button type="button" id="expandAll" class="text-btn">Tümünü aç</button></div>
          <label class="search-box"><span>⌕</span><input type="search" id="fieldSearch" placeholder="Metin, renk, görsel veya ayar ara…"></label>
          <div id="inspector" class="inspector"></div>
          <details class="advanced-panel"><summary>Gelişmiş JSON görünümü</summary><p>JSON’u elle düzenlerseniz önizleme de güncellenir.</p><textarea id="advancedJson" spellcheck="false" aria-label="Tüm site içerik JSON verisi"><?= cms_escape((string) $editorValue) ?></textarea></details>
        </aside>
      </div>
    </form>
    <section class="media-panel">
      <div><span class="eyebrow">MEDYA KÜTÜPHANESİ</span><h2>Görsel ekle</h2><p>JPG, JPEG, PNG veya WebP · en fazla 5 MB. Yüklenen yolu görsel alanına yapıştırın.</p></div>
      <form method="post" action="upload.php" enctype="multipart/form-data" class="upload-form"><input type="hidden" name="csrf_token" value="<?= cms_escape($csrf) ?>"><input type="file" name="image" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" required><button class="btn btn-light" type="submit">Görsel yükle</button></form>
      <?php if (isset($_GET['uploaded'])): ?><div class="uploaded-path"><code id="uploadedPath"><?= cms_escape((string) $_GET['uploaded']) ?></code><button type="button" id="copyPath" class="text-btn">Yolu kopyala</button></div><?php endif; ?>
    </section>
  </main>
  <script type="application/json" id="studioData"><?= $studioData ?></script>
  <script src="studio.js" defer></script>
</body>
</html>
