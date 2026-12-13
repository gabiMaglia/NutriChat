<?php
// ============================================================
// NutriChat — AdminController (solo administradores)
// GET  /api/admin/usuarios          lista
// POST /api/admin/usuarios          { nombre, email, clave, admin, bienvenida? }
// PUT  /api/admin/usuarios/{id}     { admin?, activo?, clave? }
// ============================================================
// No hay registro público: los admins dan de alta a cada persona con una
// clave inicial, que la persona cambia la primera vez que entra. Un admin
// no puede quitarse el rol ni desactivarse a sí mismo, y siempre queda al
// menos un admin activo.

class AdminController {

    public function __construct(private array $user) {}

    private function uid(): int { return (int)$this->user['sub']; }

    public function usuarios(): void {
        $rows = getDB()->query("
            SELECT u.id, u.nombre, u.email, u.rol_id, u.activo, u.cambiar_clave, u.ultimo_login, u.created_at, u.plan, u.fotos_por_dia,
                   (pf.peso_kg IS NOT NULL AND pf.altura_cm IS NOT NULL) AS con_datos,
                   (SELECT MAX(rd.fecha) FROM registro_diario rd WHERE rd.usuario_id = u.id) AS ultimo_registro
            FROM usuarios u
            LEFT JOIN perfiles_fisicos pf ON pf.usuario_id = u.id
            ORDER BY u.activo DESC, u.rol_id ASC, u.nombre ASC
        ")->fetchAll();
        foreach ($rows as &$r) {
            $r['id'] = (int)$r['id'];
            $r['admin'] = (int)$r['rol_id'] === 1;
            foreach (['activo', 'cambiar_clave', 'con_datos'] as $k) $r[$k] = (bool)$r[$k];
            $r['soy_yo'] = $r['id'] === $this->uid();
            $r['fotos_por_dia'] = $r['fotos_por_dia'] === null ? null : (int)$r['fotos_por_dia'];
            unset($r['rol_id']);
        }
        sendSuccess($rows);
    }

    public function crear(): void {
        $b      = getBody();
        $nombre = trim((string)($b['nombre'] ?? ''));
        $email  = strtolower(trim((string)($b['email'] ?? '')));
        $clave  = (string)($b['clave'] ?? '');

        $errores = [];
        if ($nombre === '') $errores[] = 'Poné el nombre';
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $errores[] = 'El mail no es válido';
        if (strlen($clave) < 8) $errores[] = 'La clave inicial debe tener al menos 8 caracteres';
        if ($errores) sendError(implode('. ', $errores), 422, $errores);

        $db = getDB();
        $st = $db->prepare("SELECT id FROM usuarios WHERE email = ?");
        $st->execute([$email]);
        if ($st->fetch()) sendError('Ese mail ya tiene una cuenta', 409);

        $bienvenida = mb_substr(trim((string)($b['bienvenida'] ?? '')), 0, 4000);
        $id = AuthController::crearCuenta($db, $nombre, $email, $clave, !empty($b['admin']), true, $bienvenida);
        sendSuccess(['id' => $id], 'Cuenta creada', 201);
    }

    public function editar(int $id): void {
        $b  = getBody();
        $db = getDB();
        $st = $db->prepare("SELECT id, rol_id, activo FROM usuarios WHERE id = ?");
        $st->execute([$id]);
        $u = $st->fetch();
        if (!$u) sendError('Usuario no encontrado', 404);

        $esYo = $id === $this->uid();
        $sets = []; $params = [];

        if (array_key_exists('admin', $b)) {
            $admin = (bool)$b['admin'];
            if ($esYo && !$admin) sendError('No te podés quitar el rol de admin a vos mismo', 422);
            if (!$admin && (int)$u['rol_id'] === 1) $this->quedaOtroAdmin($db, $id);
            $sets[] = 'rol_id = ?'; $params[] = $admin ? 1 : 3;
        }
        if (array_key_exists('activo', $b)) {
            $activo = (bool)$b['activo'];
            if ($esYo && !$activo) sendError('No te podés desactivar a vos mismo', 422);
            if (!$activo && (int)$u['rol_id'] === 1) $this->quedaOtroAdmin($db, $id);
            $sets[] = 'activo = ?'; $params[] = $activo ? 1 : 0;
        }
        if (isset($b['clave'])) {
            $clave = (string)$b['clave'];
            if (strlen($clave) < 8) sendError('La clave nueva debe tener al menos 8 caracteres', 422);
            // Una clave puesta por un admin es provisoria: la persona la cambia al entrar.
            $sets[] = 'password_hash = ?'; $params[] = password_hash($clave, PASSWORD_BCRYPT);
            $sets[] = 'cambiar_clave = 1';
        }
        // Fotos por día con la cámara: un número propio, o null para usar el del plan.
        if (array_key_exists('fotos_por_dia', $b)) {
            $v = $b['fotos_por_dia'];
            if ($v === null || $v === '') { $sets[] = 'fotos_por_dia = NULL'; }
            else {
                $n = (int)$v;
                if ($n < 0 || $n > 500) sendError('Las fotos por día van de 0 a 500', 422);
                $sets[] = 'fotos_por_dia = ?'; $params[] = $n;
            }
        }
        if (!$sets) sendError('No hay nada para cambiar', 422);

        $params[] = $id;
        $db->prepare('UPDATE usuarios SET ' . implode(', ', $sets) . ' WHERE id = ?')->execute($params);
        sendSuccess(null, 'Guardado');
    }

    /** Corta si sacar a este admin dejaría el sistema sin ningún admin activo. */
    private function quedaOtroAdmin(PDO $db, int $id): void {
        $st = $db->prepare("SELECT COUNT(*) FROM usuarios WHERE rol_id = 1 AND activo = 1 AND id <> ?");
        $st->execute([$id]);
        if ((int)$st->fetchColumn() === 0) sendError('Tiene que quedar al menos un admin', 422);
    }
}
