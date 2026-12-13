<?php
// ============================================================
// NutriChat — asistente de instalación (como el de Victory Club)
// ============================================================
// La primera vez que se abre el sitio pide los datos de la base de Hostinger:
//   · base vacía  → crea las tablas, carga los alimentos y tu usuario admin;
//   · base con datos (se perdió la config) → solo reconecta, sin tocar nada.
// Guarda la configuración en nutrichat-config.php afuera de public_html.
// Una vez instalado, esta página no deja hacer nada más: para reinstalar
// hay que borrar ese archivo a mano.
// ============================================================

declare(strict_types=1);
require_once __DIR__ . '/api/config/rutas.php';
require_once __DIR__ . '/api/helpers/migraciones.php';

header('Content-Type: text/html; charset=utf-8');
header('X-Frame-Options: DENY');
header('Cache-Control: no-store');

$ya = nutrichat_config_actual();
$errores = [];
$hecho = null;
$v = fn(string $k, string $def = '') => htmlspecialchars(trim((string)($_POST[$k] ?? $def)), ENT_QUOTES, 'UTF-8');

/** Dónde se puede escribir la configuración (afuera primero). */
function ruta_escribible(): ?string {
    foreach (nutrichat_rutas_config() as $r) if (@is_writable(dirname($r))) return $r;
    return null;
}

/** Corre un .sql de db/ separado en sentencias. */
function correr_sql(PDO $pdo, string $archivo): void {
    foreach (sql_sentencias(file_get_contents(__DIR__ . '/db/' . $archivo)) as $s) $pdo->exec($s);
}

if (!$ya && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $host = trim($_POST['host'] ?? 'localhost') ?: 'localhost';
    $base = trim($_POST['base'] ?? '');
    $usu  = trim($_POST['usuario'] ?? '');
    $pass = (string)($_POST['clave_base'] ?? '');
    $nombre = trim($_POST['nombre'] ?? '');
    $email  = strtolower(trim($_POST['email'] ?? ''));
    $clave  = (string)($_POST['clave'] ?? '');

    if ($base === '' || $usu === '') $errores[] = 'Completá el nombre de la base y el usuario.';

    $pdo = null;
    if (!$errores) {
        try {
            $pdo = new PDO("mysql:host=$host;dbname=$base;charset=utf8mb4", $usu, $pass, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ]);
        } catch (PDOException $e) {
            $errores[] = 'No se pudo conectar a la base. Revisá nombre, usuario y clave (en Hostinger empiezan con u y números).';
        }
    }

    $destino = $errores ? null : ruta_escribible();
    if (!$errores && !$destino) $errores[] = 'No tengo permiso para guardar la configuración en el servidor.';

    if (!$errores) {
        $tablas = (int)$pdo->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'usuarios'")->fetchColumn();
        $nueva = $tablas === 0;

        if ($nueva) {
            if ($nombre === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($clave) < 8) {
                $errores[] = 'Para una instalación nueva completá tu nombre, un mail válido y una clave de al menos 8 caracteres.';
            } else {
                try {
                    correr_sql($pdo, '01_estructura.sql');
                    correr_sql($pdo, '02_alimentos.sql');
                    migraciones_marcar_todas($pdo);   // la estructura ya trae todo
                    // …menos los datos iniciales (cuentas, etc.): esos se corren igual.
                    foreach (migraciones_archivos() as $f) {
                        if (str_ends_with($f, '_datos.sql')) correr_sql($pdo, "migraciones/$f");
                    }
                    $pdo->prepare("INSERT INTO usuarios (nombre, email, password_hash, rol_id) VALUES (?,?,?,1)")
                        ->execute([mb_substr($nombre, 0, 100), $email, password_hash($clave, PASSWORD_BCRYPT)]);
                } catch (PDOException $e) {
                    $errores[] = 'Falló la creación de las tablas: ' . ($e->errorInfo[2] ?? $e->getMessage())
                        . '. Usá una base vacía y probá de nuevo.';
                }
            }
        }

        if (!$errores) {
            $exp = fn($x) => var_export($x, true);
            $config = "<?php\n// NutriChat — configuración del servidor. La escribió instalar.php el " . date('Y-m-d H:i') . ".\n"
                . "// No se versiona ni se comparte. Para reinstalar, borrá este archivo.\n"
                . "define('ENV', 'production');\n"
                . "define('DB_HOST', {$exp($host)});\n"
                . "define('DB_NAME', {$exp($base)});\n"
                . "define('DB_USER', {$exp($usu)});\n"
                . "define('DB_PASS', {$exp($pass)});\n"
                . "define('JWT_SECRET', {$exp(bin2hex(random_bytes(32)))});\n"
                . "// Opcional, reconocimiento de comidas por foto (Google AI Studio):\n"
                . "// define('VISION_API_KEY', 'LA_CLAVE');\n"
                . "// Opcional, mail para 'Olvidé mi clave' (una casilla de Hostinger):\n"
                . "// define('SMTP_USER', 'nutrichat@tudominio.com');\n"
                . "// define('SMTP_PASS', 'LA_CLAVE_DE_LA_CASILLA');\n";
            if (@file_put_contents($destino, $config, LOCK_EX) === false) {
                $errores[] = 'No se pudo guardar la configuración.';
            } else {
                @chmod($destino, 0600);
                $hecho = $nueva ? 'instalada' : 'reconectada';
            }
        }
    }
}
?><!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Instalar NutriChat</title>
<link rel="icon" href="/favicon.svg">
<style>
  :root { --bg:#F5F7FA; --s:#fff; --t:#0F1720; --t2:#4B5563; --t3:#636C78; --p:#2F4763; --hair:rgba(15,23,42,.08); --ok:#2E7A5F; --okS:#E4F2EB; --err:#B23A2C; --errS:#FBE7E3; }
  @media (prefers-color-scheme: dark) { :root { --bg:#121110; --s:#1E1C1A; --t:#EEEAE4; --t2:#B3ACA3; --t3:#958E85; --p:#A9BCD2; --hair:rgba(255,245,230,.09); --ok:#7DBB98; --okS:rgba(125,187,152,.14); --err:#DD6553; --errS:rgba(221,101,83,.18); } }
  * { box-sizing:border-box; margin:0; }
  body { font-family:Inter,-apple-system,system-ui,sans-serif; background:radial-gradient(40rem 28rem at -10% -5%, rgba(232,150,90,.18), transparent 70%), radial-gradient(36rem 28rem at 115% 10%, rgba(139,124,196,.18), transparent 70%), var(--bg); color:var(--t); min-height:100vh; padding:32px 16px; }
  main { max-width:460px; margin:0 auto; display:flex; flex-direction:column; gap:16px; }
  .marca { text-align:center; padding:24px; border-radius:24px; background:url('/marmol-claro.jpg') center/cover, var(--s); box-shadow:0 1px 2px rgba(15,23,32,.06),0 12px 32px -8px rgba(33,52,73,.18); }
  .marca img { width:56px; height:56px; border-radius:16px; }
  h1 { font-size:26px; letter-spacing:-.4px; margin-top:8px; color:#0F1720; }
  .marca p { color:#4B5563; margin-top:4px; }
  form, .caja { background:var(--s); border-radius:24px; padding:20px; box-shadow:0 1px 2px rgba(15,23,32,.06),0 12px 32px -8px rgba(33,52,73,.18); display:flex; flex-direction:column; gap:12px; }
  h2 { font-size:11px; font-weight:600; letter-spacing:1px; text-transform:uppercase; color:var(--t3); margin-top:6px; }
  label { display:flex; flex-direction:column; gap:6px; font-size:14px; color:var(--t2); }
  input { font:inherit; font-size:16px; padding:12px 14px; border-radius:14px; border:1px solid var(--hair); background:var(--bg); color:var(--t); }
  small { color:var(--t3); font-size:12.5px; line-height:1.4; }
  button, .btn { font:inherit; font-weight:600; font-size:16px; padding:14px; border:0; border-radius:20px; background:linear-gradient(135deg,#2F4763,#4A4F86); color:#fff; cursor:pointer; text-align:center; text-decoration:none; margin-top:6px; }
  .error { background:var(--errS); color:var(--err); padding:12px 14px; border-radius:14px; font-size:14px; }
  .ok { background:var(--okS); color:var(--ok); padding:12px 14px; border-radius:14px; }
</style>
</head>
<body>
<main>
  <div class="marca">
    <img src="/icon-192.png" alt="">
    <h1>NutriChat</h1>
    <p>Instalación</p>
  </div>

<?php if ($hecho): ?>
  <div class="caja">
    <div class="ok"><b><?= $hecho === 'instalada' ? '¡Listo, NutriChat quedó instalada!' : 'Conexión recuperada.' ?></b><br>
      <?= $hecho === 'instalada' ? 'Ya podés entrar con el mail y la clave que pusiste. Tu usuario es administrador.' : 'Tus datos siguen ahí: entrá con tu usuario de siempre.' ?></div>
    <a class="btn" href="/">Entrar a NutriChat</a>
  </div>
<?php elseif ($ya): ?>
  <div class="caja">
    <div class="ok"><b>NutriChat ya está instalada.</b><br>Esta página ya no hace nada.</div>
    <small>Para reinstalar o cambiar la base, borrá el archivo <code>nutrichat-config.php</code> desde el Administrador de archivos de Hostinger (está una carpeta más arriba de <code>public_html</code>) y volvé a abrir esta página.</small>
    <a class="btn" href="/">Ir a NutriChat</a>
  </div>
<?php else: ?>
  <form method="post" autocomplete="off">
    <?php foreach ($errores as $e): ?><div class="error"><?= htmlspecialchars($e, ENT_QUOTES, 'UTF-8') ?></div><?php endforeach; ?>

    <h2>1 · La base de datos</h2>
    <small>Creala en hPanel → Bases de datos → MySQL y copiá acá los datos.</small>
    <label>Nombre de la base<input name="base" value="<?= $v('base') ?>" placeholder="u123456789_nutrichat" required></label>
    <label>Usuario<input name="usuario" value="<?= $v('usuario') ?>" placeholder="u123456789_nutrichat" required></label>
    <label>Clave de la base<input type="password" name="clave_base"></label>
    <label>Servidor<input name="host" value="<?= $v('host', 'localhost') ?>"><small>En Hostinger es <b>localhost</b>.</small></label>

    <h2>2 · Tu usuario</h2>
    <small>Sos el administrador. Si la base ya tenía NutriChat (se perdió la configuración), dejá esto vacío y solo se reconecta.</small>
    <label>Tu nombre<input name="nombre" value="<?= $v('nombre') ?>" autocomplete="given-name"></label>
    <label>Mail<input type="email" name="email" value="<?= $v('email') ?>" autocomplete="email"></label>
    <label>Clave para entrar<input type="password" name="clave" minlength="8" autocomplete="new-password"><small>Mínimo 8 caracteres.</small></label>

    <button>Instalar o reconectar</button>
  </form>
<?php endif; ?>
</main>
</body>
</html>
