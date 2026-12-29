<?php
declare(strict_types=1);

const BENSZ_CONTENT_FILE = __DIR__ . '/../data/icerik.json';
const BENSZ_LEGACY_DATA_FILE = __DIR__ . '/../yayin/site-data.js';

function cms_json_encode(array $data): string
{
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    return $json . PHP_EOL;
}

function cms_save_content(array $data): void
{
    $directory = dirname(BENSZ_CONTENT_FILE);
    if (!is_dir($directory) && !mkdir($directory, 0750, true) && !is_dir($directory)) {
        throw new RuntimeException('İçerik klasörü oluşturulamadı.');
    }

    $json = cms_json_encode($data);
    $temporaryFile = BENSZ_CONTENT_FILE . '.tmp';
    if (file_put_contents($temporaryFile, $json, LOCK_EX) === false) {
        throw new RuntimeException('İçerik geçici dosyaya yazılamadı.');
    }

    if (!rename($temporaryFile, BENSZ_CONTENT_FILE)) {
        if (file_put_contents(BENSZ_CONTENT_FILE, $json, LOCK_EX) === false) {
            @unlink($temporaryFile);
            throw new RuntimeException('İçerik kaydedilemedi. data klasörünün yazma iznini kontrol edin.');
        }
        @unlink($temporaryFile);
    }
}

function cms_import_legacy_content(): ?array
{
    if (!is_file(BENSZ_LEGACY_DATA_FILE)) {
        return null;
    }

    $legacy = file_get_contents(BENSZ_LEGACY_DATA_FILE);
    if ($legacy === false || !preg_match('/window\.BENSZ_PUBLISHED_DATA\s*=\s*(\{[\s\S]*\})\s*;\s*$/', $legacy, $matches)) {
        return null;
    }

    try {
        $data = json_decode($matches[1], true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        return null;
    }

    if (!is_array($data) || !isset($data['site'], $data['projects'])) {
        return null;
    }

    $data['updatedAt'] = gmdate('c');
    return $data;
}

function cms_load_content(): array
{
    if (is_file(BENSZ_CONTENT_FILE)) {
        $raw = file_get_contents(BENSZ_CONTENT_FILE);
        if ($raw !== false) {
            try {
                $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
                if (is_array($data) && empty($data['migrationPending'])) {
                    return $data;
                }
            } catch (JsonException) {
            }
        }
    }

    $imported = cms_import_legacy_content();
    if ($imported !== null) {
        cms_save_content($imported);
        return $imported;
    }

    $fallback = [
        'schemaVersion' => 3,
        'updatedAt' => gmdate('c'),
        'site' => ['brandName' => 'bensz mimarlık', 'htmlTitle' => 'Bensz Mimarlık'],
        'projects' => [],
    ];
    cms_save_content($fallback);
    return $fallback;
}

function cms_escape(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function cms_csrf_token(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function cms_verify_csrf(?string $token): bool
{
    return is_string($token)
        && isset($_SESSION['csrf_token'])
        && hash_equals($_SESSION['csrf_token'], $token);
}
