<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
cms_admin_require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !cms_verify_csrf($_POST['csrf_token'] ?? null)) {
    http_response_code(403);
    exit('İstek doğrulanamadı.');
}

$file = $_FILES['image'] ?? null;
if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    header('Location: index.php?error=upload');
    exit;
}

$maximumBytes = 5 * 1024 * 1024;
if (!is_uploaded_file($file['tmp_name']) || (int) $file['size'] < 1 || (int) $file['size'] > $maximumBytes) {
    http_response_code(400);
    exit('Dosya boş, geçersiz veya 5 MB sınırını aşıyor.');
}

$extension = strtolower(pathinfo((string) $file['name'], PATHINFO_EXTENSION));
$extensions = [
    'jpg' => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'png' => 'image/png',
    'webp' => 'image/webp',
];
if (!isset($extensions[$extension])) {
    http_response_code(415);
    exit('Yalnızca JPG, JPEG, PNG ve WebP yüklenebilir.');
}

$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = $finfo->file($file['tmp_name']);
$imageInfo = @getimagesize($file['tmp_name']);
if ($mime !== $extensions[$extension] || !is_array($imageInfo) || ($imageInfo['mime'] ?? '') !== $mime) {
    http_response_code(415);
    exit('Dosyanın gerçek görsel türü uzantısıyla eşleşmiyor.');
}

$width = (int) ($imageInfo[0] ?? 0);
$height = (int) ($imageInfo[1] ?? 0);
if ($width < 1 || $height < 1 || $width > 12000 || $height > 12000 || $width * $height > 40000000) {
    http_response_code(400);
    exit('Görsel boyutları desteklenen sınırı aşıyor.');
}

$directory = __DIR__ . '/../yayin/assets/uploads';
if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) {
    http_response_code(500);
    exit('Yükleme klasörü oluşturulamadı.');
}

$name = bin2hex(random_bytes(16)) . '.' . $extension;
$destination = $directory . '/' . $name;
if (!move_uploaded_file($file['tmp_name'], $destination)) {
    http_response_code(500);
    exit('Görsel sunucuya taşınamadı.');
}

$sync = 'local';
if (cms_github_is_configured()) {
    try {
        cms_github_publish_files([
            'yayin/assets/uploads/' . $name => file_get_contents($destination),
        ], 'CMS görseli eklendi');
        $sync = 'ok';
    } catch (Throwable) {
        $sync = 'failed';
    }
}

header('Location: index.php?sync=' . $sync . '&uploaded=' . rawurlencode('assets/uploads/' . $name), true, 303);
