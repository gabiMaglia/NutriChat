<?php
// ============================================================
// NutriChat — sesión
// ============================================================
// El token es un JWT con sub (id de usuario), email, nombre y rol_id.
// Roles: 1 = admin (crea usuarios y administra el catálogo), 3 = usuario.

function requireAuth(): array {
    $headers = function_exists('getallheaders') ? getallheaders() : [];
    $auth    = $headers['Authorization'] ?? $headers['authorization']
            ?? ($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');

    if (!$auth || !str_starts_with($auth, 'Bearer ')) {
        sendError('Token no proporcionado', 401);
    }

    $payload = jwtDecode(substr($auth, 7));
    if (!$payload) sendError('Token inválido o expirado', 401);

    // El rol y si la cuenta sigue activa se leen de la base en cada pedido:
    // así quitar un admin o desactivar a alguien vale al instante, sin
    // esperar a que venza su sesión.
    $st = getDB()->prepare("SELECT rol_id, activo FROM usuarios WHERE id = ?");
    $st->execute([(int)($payload['sub'] ?? 0)]);
    $u = $st->fetch();
    if (!$u || !$u['activo']) sendError('Cuenta desactivada', 401);
    $payload['rol_id'] = (int)$u['rol_id'];

    return $payload;
}

function requireAdmin(array $user): void {
    if ((int)($user['rol_id'] ?? 0) !== 1) {
        sendError('Sin permisos para esta acción', 403);
    }
}
