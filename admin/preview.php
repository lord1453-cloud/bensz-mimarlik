<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
cms_admin_require_auth();
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: same-origin');

$data = is_array($_SESSION['bensz_studio_preview'] ?? null)
    ? $_SESSION['bensz_studio_preview']
    : cms_load_content();
$serializedData = json_encode(
    $data,
    JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
);
$template = file_get_contents(__DIR__ . '/../yayin/index.html');
$dataScript = '<script src="site-data.js"></script>';
if ($serializedData === false || $template === false || !str_contains($template, $dataScript)) {
    http_response_code(500);
    exit('Önizleme hazırlanamadı.');
}

$template = str_replace('</head>', '  <base href="../yayin/">' . PHP_EOL . '</head>', $template);
$replacement = '<script>window.BENSZ_PUBLISHED_DATA = ' . $serializedData . '; window.BENSZ_ADMIN_PREVIEW = true;</script>';
$template = str_replace($dataScript, $replacement, $template);
$appScript = '<script src="app.js" defer></script>';
if (!str_contains($template, $appScript)) {
    http_response_code(500);
    exit('Önizleme motoru bulunamadı.');
}
$template = str_replace($appScript, '<script src="../admin/preview-app.php" defer></script>', $template);
$studioScript = <<<'HTML'
<script>
(() => {
  const style = document.createElement('style');
  style.textContent = '[data-studio-path]{cursor:pointer}[data-studio-path]:hover{outline:1px solid #bc8e52!important;outline-offset:3px!important}';
  document.head.append(style);
  const map = {
    brandNameLink: 'site.brandName', galleryTitle: 'home.galleryTitle', galleryDragHint: 'home.galleryDragHint',
    visualTitle: 'visual.title', visualSubtitle: 'visual.subtitle', atolyeTitle: 'atolye.title',
    atolyeSubtitle: 'atolye.subtitle', aboutMicroLabel: 'about.microLabel', aboutHeadline: 'about.headline',
    aboutMaterialsTitle: 'about.materialsTitle', aboutMaterialsSubtitle: 'about.materialsSubtitle',
    aboutProcessTitle: 'about.processTitle', aboutProcessSubtitle: 'about.processSubtitle',
    contactMicroLabel: 'contact.microLabel', contactHeadline: 'contact.headline', contactBody: 'contact.body',
    footerLeft: 'site.footerLeft', footerCenter: 'site.footerCenter', footerRight: 'site.footerRightLabel'
  };
  function annotate() {
    const app = window.BenszApp;
    if (!app) return;
    Object.entries(map).forEach(([id, path]) => document.getElementById(id)?.setAttribute('data-studio-path', path));
    const state = app.getState();
    document.querySelector('.hc-concept-box .editorial-heading')?.setAttribute('data-studio-path', 'home.conceptTitle');
    document.querySelector('.hc-concept-box .editorial-body')?.setAttribute('data-studio-path', 'home.conceptBody');
    const currentProject = state.projects.findIndex((project) => project.id === app.getCurrentProjectId());
    if (currentProject >= 0) {
      document.getElementById('pdTitle')?.setAttribute('data-studio-path', `projects.${currentProject}.title`);
      document.getElementById('pdSummary')?.setAttribute('data-studio-path', `projects.${currentProject}.summary`);
      document.getElementById('moodboardMaterialNote')?.setAttribute('data-studio-path', `projects.${currentProject}.materialNote`);
    }
    document.querySelectorAll('.project-dir-card[data-go-route]').forEach((card) => {
      const slug = card.dataset.goRoute.replace(/^proje\//, '');
      const index = state.projects.findIndex((project) => project.id === slug);
      if (index >= 0) card.setAttribute('data-studio-path', `projects.${index}.title`);
    });
    document.querySelectorAll('.gallery-card[data-gallery-idx]').forEach((card) => {
      const index = Number(card.dataset.galleryIdx);
      if (state.assets[index]) card.setAttribute('data-studio-path', `assets.${index}.title`);
    });
    document.querySelectorAll('.atolye-card[data-atolye-idx]').forEach((card) => {
      const index = Number(card.dataset.atolyeIdx);
      if (state.atolye.drawings[index]) card.setAttribute('data-studio-path', `atolye.drawings.${index}.label`);
    });
  }
  document.addEventListener('bensz:ready', annotate);
  document.addEventListener('bensz:preview-updated', annotate);
  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-studio-path]');
    if (!target || window.parent === window) return;
    event.preventDefault();
    window.parent.postMessage({ type: 'bensz-studio-select', path: target.dataset.studioPath }, window.location.origin);
  });
})();
</script>
HTML;
$template = str_replace('</body>', $studioScript . PHP_EOL . '</body>', $template);
echo $template;
