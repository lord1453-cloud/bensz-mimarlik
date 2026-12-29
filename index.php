<?php
declare(strict_types=1);

$projectRoot = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
if ($projectRoot === '.' || $projectRoot === '/') {
    $projectRoot = '';
}
header('Location: ' . $projectRoot . '/yayin/', true, 302);
exit;
