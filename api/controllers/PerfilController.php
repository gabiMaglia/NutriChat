<?php
// ============================================================
// NutriChat — PerfilController
// ============================================================
// GET  /perfil          → usuario + perfil físico + objetivo activo
// PUT  /perfil          → guarda datos, objetivo y metas
// GET  /perfil/peso     → historial de peso (últimos 90 registros)
//
// Viene del PerfilController de ACTIVA2, sin fotos de progreso ni medidas de
// gimnasio (pecho, bíceps, etc.) y sin modo gestión.

class PerfilController {

    /** Campos del perfil físico que se pueden escribir. */
    public const CAMPOS_PERFIL = [
        'sexo_biologico', 'fecha_nacimiento', 'altura_cm', 'peso_kg', 'peso_objetivo_kg',
        'grasa_corporal_pct', 'cintura_cm', 'cadera_cm', 'nivel_actividad',
    ];

    public const OBJETIVOS = ['bajar_grasa','ganar_masa','mantenimiento','recomposicion','rendimiento','salud_general'];

    public const CAMPOS_METAS = ['calorias_meta','proteinas_g','carbohidratos_g','grasas_g','agua_ml'];

    public function __construct(private array $user) {}

    private function uid(): int { return (int)$this->user['sub']; }

    public function show(): void {
        sendSuccess(self::leer(getDB(), $this->uid()));
    }

    public function update(): void {
        $db = getDB();
        self::guardar($db, $this->uid(), getBody());
        sendSuccess(self::leer($db, $this->uid()), 'Perfil actualizado');
    }

    /** PUT /perfil/bienvenida — ya leyó el mensaje de bienvenida: no se muestra más. */
    public function bienvenidaLeida(): void {
        getDB()->prepare("UPDATE usuarios SET bienvenida = NULL WHERE id = ?")->execute([$this->uid()]);
        sendSuccess(null, 'Listo');
    }

    /** PUT /perfil/clave — { actual, nueva }. Con clave inicial no pide la actual. */
    public function cambiarClave(): void {
        $b = getBody();
        $nueva = (string)($b['nueva'] ?? '');
        if (strlen($nueva) < 8) sendError('La clave nueva debe tener al menos 8 caracteres', 422);

        $db = getDB();
        $st = $db->prepare("SELECT password_hash, cambiar_clave FROM usuarios WHERE id = ?");
        $st->execute([$this->uid()]);
        $u = $st->fetch();
        if (!$u['cambiar_clave'] && !password_verify((string)($b['actual'] ?? ''), (string)$u['password_hash'])) {
            sendError('La clave actual no es correcta', 422);
        }
        if (password_verify($nueva, (string)$u['password_hash'])) sendError('Elegí una clave distinta de la anterior', 422);

        $db->prepare("UPDATE usuarios SET password_hash = ?, cambiar_clave = 0 WHERE id = ?")
           ->execute([password_hash($nueva, PASSWORD_BCRYPT), $this->uid()]);
        sendSuccess(self::leer($db, $this->uid()), 'Clave cambiada');
    }

    public function historialPeso(): void {
        $st = getDB()->prepare("
            SELECT fecha, peso_kg, grasa_pct FROM historial_medidas
            WHERE usuario_id = ? AND peso_kg IS NOT NULL
            ORDER BY fecha DESC LIMIT 90
        ");
        $st->execute([$this->uid()]);
        sendSuccess(array_reverse($st->fetchAll()));
    }

    // ── Compartido con el registro de cuenta ────────────────

    public static function leer(PDO $db, int $uid): array {
        $u = $db->prepare("
            SELECT u.id, u.nombre, u.email, u.created_at, u.rol_id, r.nombre AS rol, u.cambiar_clave, u.bienvenida
            FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = ?
        ");
        $u->execute([$uid]);
        $user = $u->fetch();
        if (!$user) sendError('Usuario no encontrado', 404);

        $p = $db->prepare("SELECT * FROM perfiles_fisicos WHERE usuario_id = ?");
        $p->execute([$uid]);
        $user['perfil_fisico'] = $p->fetch() ?: null;
        $user['cambiar_clave'] = (bool)$user['cambiar_clave'];

        $o = $db->prepare("SELECT * FROM objetivos_usuario WHERE usuario_id = ? AND activo = 1 LIMIT 1");
        $o->execute([$uid]);
        $user['objetivo_activo'] = $o->fetch() ?: null;

        // Lo que la app necesita saber para mandar a la persona a completar datos.
        $pf = $user['perfil_fisico'];
        $user['perfil_completo'] = $pf
            && !empty($pf['peso_kg']) && !empty($pf['altura_cm']) && !empty($pf['fecha_nacimiento'])
            && !empty($user['objetivo_activo']['calorias_meta']);

        return $user;
    }

    /**
     * Guarda lo que venga en $body. Las metas:
     *   - si vienen a mano (calorias_meta, etc.), se respetan;
     *   - si viene recalcular_metas = true, o el objetivo no tiene metas
     *     todavía, se calculan con helpers/metas.php.
     */
    public static function guardar(PDO $db, int $uid, array $body): void {
        if (isset($body['nombre']) && trim((string)$body['nombre']) !== '') {
            $db->prepare("UPDATE usuarios SET nombre = ? WHERE id = ?")
               ->execute([mb_substr(trim($body['nombre']), 0, 100), $uid]);
        }

        // ── Perfil físico ──
        $pf = [];
        foreach (self::CAMPOS_PERFIL as $f) {
            if (array_key_exists($f, $body)) $pf[$f] = ($body[$f] === '' ? null : $body[$f]);
        }
        if (isset($pf['sexo_biologico']) && !in_array($pf['sexo_biologico'], ['masculino','femenino'], true)) {
            unset($pf['sexo_biologico']);
        }
        if (array_key_exists('nivel_actividad', $pf) && $pf['nivel_actividad'] !== null
            && !array_key_exists($pf['nivel_actividad'], FACTOR_ACTIVIDAD)) {
            unset($pf['nivel_actividad']);
        }
        if (array_key_exists('nivel_actividad', $pf)) {
            $pf['multiplicador_actividad'] = FACTOR_ACTIVIDAD[$pf['nivel_actividad'] ?? ''] ?? null;
        }

        if ($pf) {
            $existe = $db->prepare("SELECT id FROM perfiles_fisicos WHERE usuario_id = ?");
            $existe->execute([$uid]);
            if ($existe->fetch()) {
                $sets = implode(', ', array_map(fn($k) => "$k = ?", array_keys($pf)));
                $db->prepare("UPDATE perfiles_fisicos SET $sets WHERE usuario_id = ?")
                   ->execute([...array_values($pf), $uid]);
            } else {
                $pf['usuario_id'] = $uid;
                $cols = implode(',', array_keys($pf));
                $marcas = implode(',', array_fill(0, count($pf), '?'));
                $db->prepare("INSERT INTO perfiles_fisicos ($cols) VALUES ($marcas)")
                   ->execute(array_values($pf));
            }

            if (!empty($pf['peso_kg'])) {
                $db->prepare("
                    INSERT INTO historial_medidas (usuario_id, peso_kg, grasa_pct, fecha) VALUES (?,?,?,?)
                    ON DUPLICATE KEY UPDATE peso_kg = VALUES(peso_kg), grasa_pct = VALUES(grasa_pct)
                ")->execute([$uid, $pf['peso_kg'], $pf['grasa_corporal_pct'] ?? null, date('Y-m-d')]);
            }
        }

        // ── Objetivo ──
        $o = $db->prepare("SELECT * FROM objetivos_usuario WHERE usuario_id = ? AND activo = 1 LIMIT 1");
        $o->execute([$uid]);
        $obj = $o->fetch() ?: null;

        $tipo = $body['objetivo'] ?? null;
        if ($tipo !== null && !in_array($tipo, self::OBJETIVOS, true)) sendError('Objetivo inválido', 422);

        if ($tipo && !$obj) {
            $db->prepare("INSERT INTO objetivos_usuario (usuario_id, tipo, activo, fecha_inicio) VALUES (?,?,1,?)")
               ->execute([$uid, $tipo, date('Y-m-d')]);
            $o->execute([$uid]);
            $obj = $o->fetch();
        } elseif ($tipo && $obj['tipo'] !== $tipo) {
            $db->prepare("UPDATE objetivos_usuario SET tipo = ? WHERE id = ?")->execute([$tipo, $obj['id']]);
            $obj['tipo'] = $tipo;
            $body['recalcular_metas'] ??= true;   // otro objetivo, otras metas
        }
        if (!$obj) return;

        // ── Metas ──
        $manual = [];
        foreach (self::CAMPOS_METAS as $m) {
            if (array_key_exists($m, $body) && $body[$m] !== null && $body[$m] !== '') $manual[$m] = (int)round((float)$body[$m]);
        }

        $metas = $manual;
        if (!$manual && (!empty($body['recalcular_metas']) || empty($obj['calorias_meta']))) {
            $p = $db->prepare("SELECT * FROM perfiles_fisicos WHERE usuario_id = ?");
            $p->execute([$uid]);
            $calc = calcularMetas($p->fetch() ?: [], $obj['tipo']);
            if ($calc) {
                $metas = array_intersect_key($calc, array_flip(self::CAMPOS_METAS));
                $db->prepare("UPDATE perfiles_fisicos SET tmb_kcal = ? WHERE usuario_id = ?")
                   ->execute([$calc['tmb'], $uid]);
            }
        }
        if ($metas) {
            $sets = implode(', ', array_map(fn($k) => "$k = ?", array_keys($metas)));
            $db->prepare("UPDATE objetivos_usuario SET $sets WHERE id = ?")
               ->execute([...array_values($metas), $obj['id']]);
        }
    }
}
