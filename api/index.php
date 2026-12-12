<?php
// ============================================================
// NutriChat API — punto de entrada
// ============================================================
// Todas las rutas pasan por acá (ver .htaccess). Respuestas siempre en JSON:
//   { success: true,  message, data }
//   { success: false, message, errors? }
//
// Públicas:   POST /auth/login · POST /auth/olvide · POST /auth/restablecer
// Con sesión: /perfil · /admin (solo admins) · /alimentos · /categorias · /registro · /combos · /nutricion
// ============================================================

error_reporting(0);
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');

// CORS: mismo dominio y localhost (desarrollo con Vite).
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '') {
    $originHost = parse_url($origin, PHP_URL_HOST) ?? '';
    $serverHost = parse_url('//' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST) ?? '';
    if (in_array($originHost, ['localhost', '127.0.0.1'], true) || ($originHost !== '' && $originHost === $serverHost)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Vary: Origin');
    }
}
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit(); }

require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/helpers/response.php';
require_once __DIR__ . '/helpers/jwt.php';
require_once __DIR__ . '/helpers/metas.php';
require_once __DIR__ . '/helpers/migraciones.php';
require_once __DIR__ . '/helpers/mail.php';
require_once __DIR__ . '/middleware/auth.php';
require_once __DIR__ . '/controllers/AuthController.php';
require_once __DIR__ . '/controllers/PerfilController.php';
require_once __DIR__ . '/controllers/AlimentosController.php';
require_once __DIR__ . '/controllers/NutricionController.php';
require_once __DIR__ . '/controllers/VisionController.php';
require_once __DIR__ . '/controllers/AdminController.php';

// Sin configuración todavía: la app manda a la persona al asistente.
if (!NUTRICHAT_INSTALADO) {
    http_response_code(503);
    echo json_encode(['success' => false, 'instalar' => true, 'message' => 'NutriChat todavía no está instalado. Abrí /instalar.php']);
    exit();
}

try {

// La base se pone al día sola con los archivos nuevos de db/migraciones/.
migraciones_aplicar(getDB());

$method = $_SERVER['REQUEST_METHOD'];
$uri    = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$uri    = preg_replace('#^.*?/api(?=/|$)#', '', $uri);
$seg    = array_values(array_filter(explode('/', $uri), fn($s) => $s !== ''));

$resource = $seg[0] ?? '';
$s1       = $seg[1] ?? null;                       // id o sub-recurso
$id       = ctype_digit((string)$s1) ? (int)$s1 : null;
$s2       = $seg[2] ?? null;
$s3       = isset($seg[3]) && ctype_digit($seg[3]) ? (int)$seg[3] : null;

$noEncontrada = fn() => sendError('Ruta no encontrada', 404);

// ── Públicas ────────────────────────────────────────────────
if ($resource === '' && $method === 'GET') {
    sendSuccess(['app' => 'NutriChat', 'ok' => true, 'base_al_dia' => migraciones_error() === null]);
}
if ($resource === 'auth') {
    $ctrl = new AuthController();
    if ($method === 'POST' && $s1 === 'login')        $ctrl->login();
    elseif ($method === 'POST' && $s1 === 'register') $ctrl->register();
    elseif ($method === 'POST' && $s1 === 'olvide')      $ctrl->olvide();
    elseif ($method === 'POST' && $s1 === 'restablecer') $ctrl->restablecer();
    else $noEncontrada();
}

// ── Con sesión ──────────────────────────────────────────────
$user = requireAuth();

switch ($resource) {

    case 'perfil':
        $ctrl = new PerfilController($user);
        if ($method === 'GET' && $s1 === 'peso')  $ctrl->historialPeso();
        elseif ($method === 'GET' && !$s1)        $ctrl->show();
        elseif ($method === 'PUT' && !$s1)        $ctrl->update();
        elseif ($method === 'PUT' && $s1 === 'clave') $ctrl->cambiarClave();
        elseif ($method === 'PUT' && $s1 === 'bienvenida') $ctrl->bienvenidaLeida();
        else $noEncontrada();
        break;

    case 'categorias':
        if ($method === 'GET') (new CategoriasController($user))->index();
        else $noEncontrada();
        break;

    case 'admin':
        requireAdmin($user);
        $ctrl = new AdminController($user);
        if ($s1 !== 'usuarios') $noEncontrada();
        if ($method === 'GET' && !$s2 && !$id)       $ctrl->usuarios();
        elseif ($method === 'POST' && !$s2)          $ctrl->crear();
        elseif ($method === 'PUT' && ctype_digit((string)$s2)) $ctrl->editar((int)$s2);
        else $noEncontrada();
        break;

    case 'alimentos':
        // Cualquiera puede cargar un alimento propio: queda privado
        // (publicado = 0) hasta que el admin lo aprueba para todos.
        $ctrl = new AlimentosController($user);
        if ($s1 === 'pendientes' && $method === 'GET')           { requireAdmin($user); $ctrl->pendientes(); }
        elseif ($method === 'POST' && $id && $s2 === 'aprobar')  { requireAdmin($user); $ctrl->aprobar($id); }
        elseif ($method === 'POST' && $id && $s2 === 'rechazar') { requireAdmin($user); $ctrl->rechazar($id); }
        elseif ($method === 'GET'    && !$s1) $ctrl->index();
        elseif ($method === 'GET'    && $id)  $ctrl->show($id);
        elseif ($method === 'POST'   && !$s1) $ctrl->store();
        elseif ($method === 'PUT'    && $id)  $ctrl->update($id);
        elseif ($method === 'DELETE' && $id)  $ctrl->destroy($id);
        else $noEncontrada();
        break;

    case 'registro':
        // /registro?fecha=  ·  /registro/{id}/alimentos/{id}  ·  /registro/{id}/combos/{id}
        $ctrl = new RegistroController($user);
        if ($method === 'GET'    && !$s1)                         $ctrl->index();
        elseif ($method === 'GET'    && $id && !$s2)              $ctrl->show($id);
        elseif ($method === 'POST'   && !$s1)                     $ctrl->store();
        elseif ($method === 'PUT'    && $id && !$s2)              $ctrl->update($id);
        elseif ($method === 'DELETE' && $id && $s2 === 'alimentos' && $s3) $ctrl->removeAlimento($id, $s3);
        elseif ($method === 'DELETE' && $id && $s2 === 'combos'    && $s3) $ctrl->removeCombo($id, $s3);
        else $noEncontrada();
        break;

    case 'combos':
        $ctrl = new CombosController($user);
        if ($method === 'GET'    && !$s1) $ctrl->index();
        elseif ($method === 'GET'    && $id) $ctrl->show($id);
        elseif ($method === 'POST'   && !$s1) $ctrl->store();
        elseif ($method === 'PUT'    && $id) $ctrl->update($id);
        elseif ($method === 'DELETE' && $id) $ctrl->destroy($id);
        else $noEncontrada();
        break;

    case 'nutricion':
        $ctrl = new NutricionController($user);
        if ($method === 'GET' && $s1 === 'resumen')            $ctrl->resumen();
        elseif ($method === 'GET' && $s1 === 'frecuentes')     $ctrl->frecuentes();
        elseif ($method === 'GET' && $s1 === 'historial')      $ctrl->historial();
        elseif ($method === 'POST' && $s1 === 'sugerir-grupo') $ctrl->sugerirGrupo();
        elseif ($s1 === 'reconocer') {
            $vis = new VisionController($user);
            if ($method === 'GET' && $s2 === 'estado')  $vis->estado();
            elseif ($method === 'POST' && !$s2)         $vis->reconocer();
            else $noEncontrada();
        }
        else $noEncontrada();
        break;

    default:
        $noEncontrada();
}

} catch (Throwable $e) {
    $payload = ['success' => false, 'message' => 'Error interno del servidor'];
    if (defined('ENV') && ENV === 'development') $payload['detail'] = $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine();
    http_response_code(500);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
}
