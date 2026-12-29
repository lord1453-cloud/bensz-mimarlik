<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
cms_admin_require_auth();
header('Location: index.html', true, 302);
exit;
