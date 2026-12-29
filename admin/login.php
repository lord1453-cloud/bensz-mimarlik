<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

if (cms_admin_is_authenticated()) {
    header('Location: index.php');
    exit;
}

$configured = cms_admin_password_configured();
$error = '';
$attempts = (int) ($_SESSION['login_attempts'] ?? 0);
$lockedUntil = (int) ($_SESSION['login_locked_until'] ?? 0);
$next = (string) ($_GET['next'] ?? 'index.php');
if (!str_starts_with($next, '/admin/') && !str_starts_with($next, 'index.php')) {
    $next = 'index.php';
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!cms_verify_csrf($_POST['csrf_token'] ?? null)) {
        $error = 'Oturum doğrulaması başarısız. Sayfayı yenileyip tekrar deneyin.';
    } elseif (!$configured) {
        $error = 'Yönetici şifresi henüz ayarlanmamış. Kurulum adımları için YONETIM_VE_YAYIN.md dosyasına bakın.';
    } elseif ($lockedUntil > time()) {
        $error = 'Çok sayıda hatalı deneme yapıldı. Bir dakika sonra tekrar deneyin.';
    } else {
        $config = cms_admin_config();
        $username = (string) ($_POST['username'] ?? '');
        $password = (string) ($_POST['password'] ?? '');
        if (hash_equals((string) $config['username'], $username) && password_verify($password, (string) $config['password_hash'])) {
            session_regenerate_id(true);
            $_SESSION['admin_authenticated'] = true;
            $_SESSION['login_attempts'] = 0;
            $_SESSION['login_locked_until'] = 0;
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
            header('Location: ' . $next);
            exit;
        }

        $attempts++;
        $_SESSION['login_attempts'] = $attempts;
        if ($attempts >= 5) {
            $_SESSION['login_attempts'] = 0;
            $_SESSION['login_locked_until'] = time() + 60;
        }
        $error = 'Kullanıcı adı veya şifre hatalı.';
    }
}

$csrf = cms_csrf_token();
?>
<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>Yönetici girişi · Bensz Mimarlık</title>
  <style>
    :root{font-family:Inter,"Segoe UI",sans-serif;color:#181715;background:#f5f2eb}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:linear-gradient(90deg,transparent 49.9%,#1817150b 50%,transparent 50.1%),linear-gradient(transparent 49.9%,#1817150b 50%,transparent 50.1%);background-size:64px 64px}.card{width:min(100%,440px);padding:clamp(28px,6vw,52px);background:#faf9f6;border:1px solid #18171524}.brand{font-size:.72rem;letter-spacing:.2em;text-transform:uppercase;color:#8c6a4a}h1{font-size:2rem;font-weight:400;margin:16px 0 8px}p{line-height:1.6;color:#57534d}.field{display:grid;gap:8px;margin:18px 0}label{font-size:.75rem;letter-spacing:.1em;text-transform:uppercase}input{font:inherit;width:100%;height:48px;padding:0 12px;border:1px solid #18171540;background:white}button{width:100%;height:48px;border:0;background:#181715;color:#faf9f6;font:inherit;letter-spacing:.1em;text-transform:uppercase;cursor:pointer}.error{padding:12px;border:1px solid #a63a2e55;color:#8d2d23;background:#fbf4f2}.hint{font-size:.82rem}.hint code{overflow-wrap:anywhere}
  </style>
</head>
<body>
  <main class="card">
    <div class="brand">Bensz Mimarlık · Özel alan</div>
    <h1>Yönetici girişi</h1>
    <p>İçerik ve yayın ayarlarını yönetmek için oturum açın.</p>
    <?php if ($error !== ''): ?><p class="error" role="alert"><?= cms_escape($error) ?></p><?php endif; ?>
    <?php if (!$configured): ?><p class="hint">Giriş açılmadan önce `admin/config.local.php` dosyasına kullanıcı adınızı ve <code>password_hash()</code> çıktısını ekleyin. Kurulum kılavuzu: <code>YONETIM_VE_YAYIN.md</code>.</p><?php endif; ?>
    <form method="post" action="login.php?next=<?= rawurlencode($next) ?>">
      <input type="hidden" name="csrf_token" value="<?= cms_escape($csrf) ?>">
      <div class="field"><label for="username">Kullanıcı adı</label><input id="username" name="username" autocomplete="username" required></div>
      <div class="field"><label for="password">Şifre</label><input id="password" name="password" type="password" autocomplete="current-password" required></div>
      <button type="submit">Giriş yap</button>
    </form>
  </main>
</body>
</html>
