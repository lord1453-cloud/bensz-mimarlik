<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/content.php';
require_once __DIR__ . '/../includes/github-publisher.php';

ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
ini_set('session.cookie_httponly', '1');
ini_set('session.cookie_samesite', 'Lax');

$isSecure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
session_name('BENSZ_ADMIN');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $isSecure,
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: DENY');

function cms_admin_config(): array
{
    static $config;
    if ($config === null) {
        $config = require __DIR__ . '/config.php';
    }
    return $config;
}

function cms_admin_is_authenticated(): bool
{
    return !empty($_SESSION['admin_authenticated']) && $_SESSION['admin_authenticated'] === true;
}

function cms_admin_require_auth(): void
{
    if (!cms_admin_is_authenticated()) {
        $requested = rawurlencode($_SERVER['REQUEST_URI'] ?? '/admin/');
        header('Location: login.php?next=' . $requested, true, 302);
        exit;
    }
}

function cms_admin_password_configured(): bool
{
    $hash = (string) (cms_admin_config()['password_hash'] ?? '');
    return (bool) preg_match('/^\$(2[aby]|argon2(id|i))\$/', $hash);
}
