<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
cms_admin_require_auth();
header('Content-Type: application/json; charset=UTF-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !cms_verify_csrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Oturum doğrulaması başarısız.']);
    exit;
}

$raw = file_get_contents('php://input');
if (!is_string($raw) || strlen($raw) > 2_000_000) {
    http_response_code(413);
    echo json_encode(['ok' => false, 'error' => 'Önizleme verisi çok büyük.']);
    exit;
}

try {
    $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
} catch (JsonException) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'JSON biçimi geçersiz.']);
    exit;
}

if (!is_array($data) || !isset($data['site'], $data['projects']) || !is_array($data['projects'])) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Site veya proje verisi eksik.']);
    exit;
}

$_SESSION['bensz_studio_preview'] = $data;
echo json_encode(['ok' => true]);
