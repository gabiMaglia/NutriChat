<?php
// ============================================================
// NutriChat — configuración
// ============================================================
// Los valores reales (clave de la base, secreto de las sesiones, clave de la
// IA) los escribe el asistente instalar.php en nutrichat-config.php, afuera
// del sitio (ver rutas.php). También sirve api/config/secrets.php a mano.
//
// Sin secrets.php se usan los valores de desarrollo de abajo: base
// `nutrichat` en 127.0.0.1 con root sin contraseña (Laragon / XAMPP).
// ============================================================

require_once __DIR__ . '/rutas.php';
$configFile = nutrichat_config_actual();
if ($configFile) {
    require_once $configFile;   // primero: en PHP gana el primer define()
}

// ¿Hay con qué conectarse? Config del asistente, variables de entorno, o una
// compu local (Laragon / XAMPP / php -S) con los valores de desarrollo.
$hostPedido = strtolower(explode(':', $_SERVER['HTTP_HOST'] ?? 'localhost')[0]);
define('NUTRICHAT_INSTALADO', $configFile !== null
    || getenv('NUTRICHAT_DB_USER') !== false
    || in_array($hostPedido, ['localhost', '127.0.0.1', '::1'], true));

if (!defined('DB_HOST'))    define('DB_HOST', getenv('NUTRICHAT_DB_HOST') ?: '127.0.0.1');
if (!defined('DB_PORT'))    define('DB_PORT', (int)(getenv('NUTRICHAT_DB_PORT') ?: 3306));
if (!defined('DB_NAME'))    define('DB_NAME', getenv('NUTRICHAT_DB_NAME') ?: 'nutrichat');
if (!defined('DB_USER'))    define('DB_USER', getenv('NUTRICHAT_DB_USER') ?: 'root');
if (!defined('DB_PASS'))    define('DB_PASS', getenv('NUTRICHAT_DB_PASS') ?: '');
if (!defined('DB_CHARSET')) define('DB_CHARSET', 'utf8mb4');
if (!defined('ENV'))        define('ENV', getenv('NUTRICHAT_ENV') ?: 'development');

if (!defined('JWT_SECRET')) define('JWT_SECRET', getenv('NUTRICHAT_JWT_SECRET') ?: 'solo-para-desarrollo-cambiar-en-secrets-php');
if (!defined('JWT_EXPIRY')) define('JWT_EXPIRY', 86400 * 30); // 30 días

// En producción no se firma nada con el secreto de desarrollo.
if (ENV === 'production' && JWT_SECRET === 'solo-para-desarrollo-cambiar-en-secrets-php') {
    http_response_code(500);
    die(json_encode(['success' => false, 'message' => 'Falta definir JWT_SECRET en la configuración del servidor']));
}

function getDB(): PDO {
    static $pdo = null;
    if ($pdo !== null) return $pdo;

    try {
        $dsn = 'mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME . ';charset=' . DB_CHARSET;
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    } catch (PDOException $e) {
        http_response_code(500);
        $payload = ['success' => false, 'message' => 'Error de conexión a la base de datos'];
        if (ENV === 'development') $payload['detail'] = $e->getMessage();
        die(json_encode($payload));
    }
    return $pdo;
}
