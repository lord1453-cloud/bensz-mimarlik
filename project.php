<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/content.php';

$slug = (string) ($_GET['slug'] ?? '');
if (!preg_match('/^[a-z0-9-]{1,100}$/', $slug)) {
    http_response_code(404);
    exit('Proje bulunamadı.');
}

$data = cms_load_content();
$exists = false;
foreach ($data['projects'] ?? [] as $project) {
    if (($project['id'] ?? '') === $slug && !empty($project['visible'])) {
        $exists = true;
        break;
    }
}
if (!$exists) {
    http_response_code(404);
    exit('Proje bulunamadı.');
}

header('Location: ./#proje/' . rawurlencode($slug), true, 302);
exit;
