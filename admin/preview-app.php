<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
cms_admin_require_auth();
header('Content-Type: application/javascript; charset=UTF-8');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');

$script = file_get_contents(__DIR__ . '/../app.js');
if ($script === false) {
    http_response_code(500);
    exit;
}
echo $script;
