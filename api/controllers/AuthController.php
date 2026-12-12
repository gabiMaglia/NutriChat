<?php
// ============================================================
// NutriChat — AuthController
// POST /api/auth/login
// POST /api/auth/register   (cerrado: las cuentas las crean los admins)
// ============================================================
// El login es el de ACTIVA2 (con el freno a la fuerza bruta por email y por
// IP). No hay registro público: las cuentas las crean los admins y la
// persona completa sus datos la primera vez que entra.
//
// Pendiente respecto de ACTIVA2: "olvidé mi contraseña" (necesita mail) y
// entrar con Google.

class AuthController {

    private const LOGIN_MAX_POR_EMAIL = 6;
    private const LOGIN_MAX_POR_IP    = 30;
    private const LOGIN_VENTANA_MIN   = 15;

    public function login(): void {
        $body  = getBody();
        $email = strtolower(trim($body['email'] ?? ''));
        $pass  = (string)($body['password'] ?? '');
        if (!$email || !$pass) sendError('Email y contraseña son requeridos');

        $db = getDB();
        $this->frenarSiHayDemasiadosIntentos($db, $email);

        $stmt = $db->prepare("
            SELECT u.id, u.nombre, u.email, u.password_hash, u.activo, u.rol_id, r.nombre AS rol
            FROM usuarios u JOIN roles r ON r.id = u.rol_id
            WHERE u.email = ? LIMIT 1
        ");
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        if (!$user || !$user['password_hash'] || !password_verify($pass, $user['password_hash'])) {
            $this->anotarIntentoFallido($db, $email);
            $espera = min(3, max(0, $this->contarIntentos($db, 'email', $email) - 2));
            if ($espera > 0) sleep($espera);
            sendError('Email o contraseña incorrectos', 401);
        }
        if (!$user['activo']) sendError('Cuenta desactivada', 403);

        $this->limpiarIntentos($db, $email);
        $db->prepare("UPDATE usuarios SET ultimo_login = NOW() WHERE id = ?")->execute([$user['id']]);

        sendSuccess($this->sesion($user), 'Login exitoso');
    }

    /** El registro público está cerrado: las cuentas las crean los admins (AdminController). */
    public function register(): void {
        sendError('Las cuentas las crea un administrador. Pedile la tuya a quien te invitó.', 403);
    }

    /** Alta de una cuenta (lo usa AdminController). Devuelve el id nuevo. */
    public static function crearCuenta(PDO $db, string $nombre, string $email, string $pass, bool $admin, bool $cambiarClave, ?string $bienvenida = null): int {
        $db->prepare("INSERT INTO usuarios (nombre, email, password_hash, rol_id, cambiar_clave, bienvenida) VALUES (?,?,?,?,?,?)")
           ->execute([mb_substr($nombre, 0, 100), $email, password_hash($pass, PASSWORD_BCRYPT), $admin ? 1 : 3, $cambiarClave ? 1 : 0, $bienvenida ?: null]);
        return (int)$db->lastInsertId();
    }

    private function sesion(array $u): array {
        $token = jwtEncode([
            'sub'    => (int)$u['id'],
            'email'  => $u['email'],
            'nombre' => $u['nombre'],
            'rol_id' => (int)$u['rol_id'],
        ]);
        return [
            'token' => $token,
            'user'  => [
                'id'     => (int)$u['id'],
                'nombre' => $u['nombre'],
                'email'  => $u['email'],
                'rol'    => $u['rol'],
                'rol_id' => (int)$u['rol_id'],
            ],
        ];
    }

    // ── Freno a la fuerza bruta (igual que ACTIVA2) ─────────

    private function ipCliente(): string {
        return substr((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 45);
    }

    private function contarIntentos(PDO $db, string $campo, string $valor): int {
        if (!in_array($campo, ['email','ip'], true)) return 0;
        $st = $db->prepare("
            SELECT COUNT(*) FROM intentos_login
            WHERE {$campo} = ? AND created_at > (NOW() - INTERVAL " . self::LOGIN_VENTANA_MIN . " MINUTE)
        ");
        $st->execute([$valor]);
        return (int)$st->fetchColumn();
    }

    private function frenarSiHayDemasiadosIntentos(PDO $db, string $email): void {
        if ($this->contarIntentos($db, 'email', $email) < self::LOGIN_MAX_POR_EMAIL
            && $this->contarIntentos($db, 'ip', $this->ipCliente()) < self::LOGIN_MAX_POR_IP) return;
        sendError('Demasiados intentos fallidos. Esperá ' . self::LOGIN_VENTANA_MIN . ' minutos y volvé a probar.', 429);
    }

    private function anotarIntentoFallido(PDO $db, string $email): void {
        $db->prepare("INSERT INTO intentos_login (email, ip) VALUES (?, ?)")
           ->execute([substr($email, 0, 190), $this->ipCliente()]);
        $db->exec("DELETE FROM intentos_login WHERE created_at < (NOW() - INTERVAL 1 DAY)");
    }

    private function limpiarIntentos(PDO $db, string $email): void {
        $db->prepare("DELETE FROM intentos_login WHERE email = ?")->execute([$email]);
    }
}
