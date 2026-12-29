<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

fwrite(STDOUT, "Yeni yönetici parolasını yazıp Enter'a basın: ");
$password = fgets(STDIN);
if (!is_string($password)) {
    fwrite(STDERR, "Parola okunamadı.\n");
    exit(1);
}
$password = rtrim($password, "\r\n");
if (strlen($password) < 12 || trim($password) === '') {
    fwrite(STDERR, "Parola en az 12 karakter olmalı.\n");
    exit(1);
}

echo password_hash($password, PASSWORD_DEFAULT), PHP_EOL;
