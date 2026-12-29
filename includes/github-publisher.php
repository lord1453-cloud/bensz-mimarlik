<?php
declare(strict_types=1);

function cms_github_config(): array
{
    $config = require __DIR__ . '/../admin/config.php';
    return [
        'token' => trim((string) ($config['github_token'] ?? '')),
        'owner' => trim((string) ($config['github_owner'] ?? 'lord1453-cloud')),
        'repo' => trim((string) ($config['github_repo'] ?? 'bensz-mimarlik')),
        'branch' => trim((string) ($config['github_branch'] ?? 'main')),
    ];
}

function cms_github_is_configured(): bool
{
    $config = cms_github_config();
    return $config['token'] !== ''
        && preg_match('/^[A-Za-z0-9_.-]+$/', $config['owner']) === 1
        && preg_match('/^[A-Za-z0-9_.-]+$/', $config['repo']) === 1
        && $config['branch'] !== '';
}

function cms_github_api(string $method, string $url, ?array $payload = null): array
{
    if (!function_exists('curl_init')) {
        throw new RuntimeException('PHP cURL eklentisi etkin değil.');
    }

    $config = cms_github_config();
    $handle = curl_init($url);
    $headers = [
        'Accept: application/vnd.github+json',
        'Authorization: Bearer ' . $config['token'],
        'X-GitHub-Api-Version: 2022-11-28',
        'User-Agent: Bensz-Mimarlik-CMS',
    ];
    curl_setopt_array($handle, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 35,
        CURLOPT_HTTPHEADER => $headers,
    ]);
    if ($payload !== null) {
        $encoded = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $headers[] = 'Content-Type: application/json';
        curl_setopt($handle, CURLOPT_HTTPHEADER, $headers);
        curl_setopt($handle, CURLOPT_POSTFIELDS, $encoded);
    }

    $response = curl_exec($handle);
    $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
    $curlError = curl_error($handle);
    curl_close($handle);

    if (!is_string($response)) {
        throw new RuntimeException('GitHub API bağlantısı başarısız: ' . ($curlError ?: 'bilinmeyen bağlantı hatası'));
    }

    try {
        $decoded = json_decode($response, true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        throw new RuntimeException('GitHub API beklenmeyen yanıt verdi (HTTP ' . $status . ').');
    }

    if ($status < 200 || $status >= 300 || !is_array($decoded)) {
        $message = is_array($decoded) ? (string) ($decoded['message'] ?? 'istek reddedildi') : 'istek reddedildi';
        throw new RuntimeException('GitHub API hatası (HTTP ' . $status . '): ' . $message);
    }

    return $decoded;
}

function cms_github_publish_files(array $files, string $message): string
{
    if (!cms_github_is_configured()) {
        throw new RuntimeException('GitHub yayını ayarlanmamış. admin/config.local.php içindeki GitHub ayarlarını ekleyin.');
    }

    $config = cms_github_config();
    $base = 'https://api.github.com/repos/' . rawurlencode($config['owner']) . '/' . rawurlencode($config['repo']);
    $branchPath = implode('/', array_map('rawurlencode', explode('/', $config['branch'])));
    $ref = cms_github_api('GET', $base . '/git/ref/heads/' . $branchPath);
    $parentSha = (string) ($ref['object']['sha'] ?? '');
    if ($parentSha === '') {
        throw new RuntimeException('GitHub dalı bulunamadı. Dal adını config.local.php içinde kontrol edin.');
    }

    $parent = cms_github_api('GET', $base . '/git/commits/' . rawurlencode($parentSha));
    $baseTree = (string) ($parent['tree']['sha'] ?? '');
    if ($baseTree === '') {
        throw new RuntimeException('GitHub dalının ağaç bilgisi alınamadı.');
    }

    $tree = [];
    foreach ($files as $path => $content) {
        $path = str_replace('\\', '/', (string) $path);
        if (!preg_match('#^(data/icerik\.json|yayin/site-data\.js|yayin/assets/uploads/[a-f0-9]{32}\.(jpg|jpeg|png|webp))$#', $path)) {
            throw new RuntimeException('GitHub yayını için izin verilmeyen dosya yolu.');
        }
        if (!is_string($content)) {
            throw new RuntimeException('GitHub dosya içeriği metin olmalıdır.');
        }
        $blob = cms_github_api('POST', $base . '/git/blobs', [
            'content' => base64_encode($content),
            'encoding' => 'base64',
        ]);
        $blobSha = (string) ($blob['sha'] ?? '');
        if ($blobSha === '') {
            throw new RuntimeException('GitHub dosya kaydı oluşturulamadı.');
        }
        $tree[] = [
            'path' => $path,
            'mode' => '100644',
            'type' => 'blob',
            'sha' => $blobSha,
        ];
    }

    $newTree = cms_github_api('POST', $base . '/git/trees', [
        'base_tree' => $baseTree,
        'tree' => $tree,
    ]);
    $treeSha = (string) ($newTree['sha'] ?? '');
    if ($treeSha === '') {
        throw new RuntimeException('GitHub içerik ağacı oluşturulamadı.');
    }

    $commit = cms_github_api('POST', $base . '/git/commits', [
        'message' => $message,
        'tree' => $treeSha,
        'parents' => [$parentSha],
    ]);
    $commitSha = (string) ($commit['sha'] ?? '');
    if ($commitSha === '') {
        throw new RuntimeException('GitHub commit oluşturulamadı.');
    }

    cms_github_api('PATCH', $base . '/git/refs/heads/' . $branchPath, [
        'sha' => $commitSha,
        'force' => false,
    ]);

    return $commitSha;
}

function cms_github_publish_content(array $data): string
{
    $json = cms_json_encode($data);
    $javascript = 'window.BENSZ_PUBLISHED_DATA = ' . json_encode(
        $data,
        JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
    ) . ';' . PHP_EOL;

    return cms_github_publish_files([
        'data/icerik.json' => $json,
        'yayin/site-data.js' => $javascript,
    ], 'CMS yayını: site içeriği güncellendi');
}
