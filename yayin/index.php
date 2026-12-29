<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/content.php';

header('Content-Type: text/html; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('X-Frame-Options: DENY');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

$data = cms_load_content();
$serializedData = json_encode(
    $data,
    JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
);
$template = file_get_contents(__DIR__ . '/index.html');
if ($serializedData === false || $template === false) {
    http_response_code(500);
    exit('Yayın içeriği hazırlanamadı.');
}

$dataScript = '<script src="site-data.js"></script>';
if (!str_contains($template, $dataScript)) {
    http_response_code(500);
    exit('Yayın şablonu içerik alanı bulunamadı.');
}

$replacement = '<script>window.BENSZ_PUBLISHED_DATA = ' . $serializedData . ';</script>';
echo str_replace($dataScript, $replacement, $template);
