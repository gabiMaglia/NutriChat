<?php
// ============================================================
// NutriChat — AuthController
// POST /api/auth/login
// POST /api/auth/register   (cerrado: las cuentas las crean los admins)
// POST /api/auth/olvide      { email }            → manda el enlace por mail
// POST /api/auth/restablecer { token, password }  → elige la clave nueva
// ============================================================
// El login es el de ACTIVA2 (con el freno a la fuerza bruta por email y por
// IP). No hay registro público: las cuentas las crean los admins y la
// persona completa sus datos la primera vez que entra.
//
// "Olvidé mi contraseña" es el de ACTIVA2: enlace por mail que vence en una
// hora y sirve una sola vez. Pendiente: entrar con Google.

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

    // ── Olvidé mi contraseña (como en ACTIVA2) ───────────────
    private const RESET_VALIDEZ_MIN  = 60;  // el enlace es una llave temporal
    private const RESET_MAX_POR_HORA = 4;   // para que nadie lo use para spamear un buzón

    // POST /auth/olvide { email }
    // Responde siempre lo mismo, exista o no la cuenta: así no sirve para
    // averiguar qué mails están registrados.
    public function olvide(): void {
        $email = strtolower(trim((string)(getBody()['email'] ?? '')));
        $respuesta = 'Si ese mail tiene una cuenta, te mandamos un correo con los pasos.';
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) sendSuccess(null, $respuesta);

        $db = getDB();
        $enlace = null;
        try {
            $db->exec("DELETE FROM password_resets WHERE expira_en < NOW() - INTERVAL 1 DAY");
            $st = $db->prepare("SELECT id, nombre, email FROM usuarios WHERE email = ? AND activo = 1");
            $st->execute([$email]);
            $u = $st->fetch(PDO::FETCH_ASSOC);
            if ($u) {
                $c = $db->prepare("SELECT COUNT(*) FROM password_resets WHERE usuario_id = ? AND created_at > NOW() - INTERVAL 1 HOUR");
                $c->execute([$u['id']]);
                if ((int)$c->fetchColumn() < self::RESET_MAX_POR_HORA) {
                    $token = bin2hex(random_bytes(32));   // en la base queda solo el hash
                    $db->prepare("INSERT INTO password_resets (usuario_id, token_hash, expira_en, ip) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), ?)")
                       ->execute([$u['id'], hash('sha256', $token), self::RESET_VALIDEZ_MIN, $this->ipCliente()]);
                    $enlace = $this->urlApp() . '/restablecer?token=' . $token;
                    enviar_mail($u['email'], 'Elegí una clave nueva para NutriChat', $this->mailRecuperacion($u['nombre'], $enlace));
                }
            }
        } catch (\Throwable $e) {
            // Un error acá no se le muestra a la persona: la respuesta es siempre la misma.
        }
        // En la compu de desarrollo no hay mail: el enlace vuelve en la respuesta.
        sendSuccess($enlace && $this->esLocal() ? ['enlace_solo_local' => $enlace] : null, $respuesta);
    }

    // POST /auth/restablecer { token, password }
    public function restablecer(): void {
        $b     = getBody();
        $token = trim((string)($b['token'] ?? ''));
        $pass  = (string)($b['password'] ?? '');
        if ($token === '')     sendError('Falta el enlace de recuperación', 422);
        if (strlen($pass) < 8) sendError('La clave necesita al menos 8 caracteres', 422);

        $db = getDB();
        $st = $db->prepare("SELECT pr.id, pr.usuario_id, u.email FROM password_resets pr JOIN usuarios u ON u.id = pr.usuario_id
                            WHERE pr.token_hash = ? AND pr.usado_en IS NULL AND pr.expira_en > NOW() AND u.activo = 1");
        $st->execute([hash('sha256', $token)]);
        $fila = $st->fetch(PDO::FETCH_ASSOC);
        if (!$fila) sendError('Este enlace ya no sirve. Pedí uno nuevo desde la pantalla de entrar.', 400);

        $db->beginTransaction();
        try {
            // La clave la eligió la persona: ya no hace falta que la cambie al entrar.
            $db->prepare("UPDATE usuarios SET password_hash = ?, cambiar_clave = 0 WHERE id = ?")
               ->execute([password_hash($pass, PASSWORD_BCRYPT), $fila['usuario_id']]);
            // Se usa este enlace y se anulan los demás que haya pedido.
            $db->prepare("UPDATE password_resets SET usado_en = NOW() WHERE usuario_id = ? AND usado_en IS NULL")->execute([$fila['usuario_id']]);
            $db->prepare("DELETE FROM intentos_login WHERE email = ?")->execute([$fila['email']]);
            $db->commit();
        } catch (\Throwable $e) {
            if ($db->inTransaction()) $db->rollBack();
            sendError('No se pudo cambiar la clave', 500);
        }
        sendSuccess(null, 'Listo, ya podés entrar con tu clave nueva.');
    }

    private function esLocal(): bool {
        $h = strtolower((string)($_SERVER['HTTP_HOST'] ?? ''));
        return str_starts_with($h, 'localhost') || str_starts_with($h, '127.0.0.1');
    }

    private function urlApp(): string {
        $host = preg_replace('/[^a-zA-Z0-9.\-:]/', '', (string)($_SERVER['HTTP_HOST'] ?? 'localhost'));
        return ($this->esLocal() ? 'http://' : 'https://') . $host;
    }

    private function mailRecuperacion(string $nombre, string $enlace): string {
        $nom = htmlspecialchars($nombre, ENT_QUOTES, 'UTF-8');
        $url = htmlspecialchars($enlace, ENT_QUOTES, 'UTF-8');
        return '<div style="font-family:Inter,Arial,Helvetica,sans-serif;background:#F5F7FA;padding:28px 12px">'
             . '<div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #E3E8EF;border-radius:20px;overflow:hidden">'
             . '<div style="padding:20px 28px;background:#2F4763;color:#ffffff;font-size:22px;font-weight:700;letter-spacing:.3px">NutriChat</div>'
             . '<div style="padding:26px 28px;color:#1C2733">'
             . '<h1 style="font-size:20px;margin:0 0 10px">Hola, ' . $nom . '</h1>'
             . '<p style="font-size:15px;line-height:1.6;color:#4A5868;margin:0 0 20px">Pediste volver a entrar a tu cuenta. Tocá el botón y elegí una clave nueva.</p>'
             . '<div style="text-align:center;margin:24px 0">'
             . '<a href="' . $url . '" style="display:inline-block;background:#2F4763;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 30px;border-radius:14px">Elegir clave nueva</a>'
             . '</div>'
             . '<p style="font-size:13px;line-height:1.6;color:#7A8796;margin:0">El enlace vence en una hora y sirve una sola vez.</p>'
             . '<p style="font-size:13px;line-height:1.6;color:#7A8796;margin:8px 0 0"><b>Si no lo pediste, no hagas nada:</b> tu clave sigue siendo la misma.</p>'
             . '</div></div></div>';
    }
}
