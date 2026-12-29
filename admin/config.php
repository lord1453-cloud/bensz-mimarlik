<?php
declare(strict_types=1);

$localConfig = __DIR__ . '/config.local.php';
$local = is_file($localConfig) ? require $localConfig : [];

return array_merge([
    'username' => 'admin',
    'password_hash' => getenv('BENSZ_ADMIN_PASSWORD_HASH') ?: '',
    'github_owner' => 'lord1453-cloud',
    'github_repo' => 'bensz-mimarlik',
    'github_branch' => 'main',
    'github_token' => getenv('BENSZ_GITHUB_TOKEN') ?: '',
], is_array($local) ? $local : []);
