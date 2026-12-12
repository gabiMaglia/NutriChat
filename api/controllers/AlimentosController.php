<?php
// ============================================================
// NutriChat — AlimentosController v2 simplificado
// ============================================================

class AlimentosController {

    // Campos numéricos nutricionales por 100 g (macros + micros)
    const CAMPOS_NUTRI = [
        'proteinas_g','carbohidratos_g','azucares_g','grasas_g','grasas_sat_g','grasas_trans_g',
        'grasas_mono_g','grasas_poli_g','colesterol_mg','fibra_g','sodio_mg','alcohol_g','agua_g',
        'potasio_mg','calcio_mg','hierro_mg','magnesio_mg','fosforo_mg','zinc_mg',
        'vit_a_ug','vit_c_mg','vit_d_ug','vit_e_mg','vit_k_ug',
        'vit_b1_mg','vit_b2_mg','vit_b3_mg','vit_b6_mg','vit_b9_ug','vit_b12_ug',
    ];

    public function __construct(private array $user) {}

    // Detecta (una vez) si la migración de "medida por unidad" ya se corrió.
    // Permite subir el código antes o después de la migración sin romper nada.
    private static ?bool $unidad = null;
    private function tieneUnidad(PDO $db): bool {
        if (self::$unidad === null) {
            try { self::$unidad = (bool)$db->query("SHOW COLUMNS FROM alimentos LIKE 'gramos_por_unidad'")->fetch(); }
            catch (\Throwable $e) { self::$unidad = false; }
        }
        return self::$unidad;
    }

    public function index(): void {
        $db      = getDB();
        $q       = trim($_GET['q'] ?? '');
        $catId   = (isset($_GET['categoria_id']) && $_GET['categoria_id'] !== '') ? (int)$_GET['categoria_id'] : null;
        $perPage = min(80, (int)($_GET['per_page'] ?? 20));
        $page    = max(1,  (int)($_GET['page'] ?? 1));
        $offset  = ($page - 1) * $perPage;
        $uid     = (int)$this->user['sub'];

        // Condiciones dinámicas: visibilidad + (nombre) + (categoría)
        $cond   = ['(a.publicado=1 OR a.creado_por=?)'];
        $params = [$uid];
        if ($q !== '')  { $cond[] = 'a.nombre LIKE ?';     $params[] = "%{$q}%"; }
        if ($catId)     { $cond[] = 'a.categoria_id = ?';  $params[] = $catId; }
        $where = implode(' AND ', $cond);

        $cStmt = $db->prepare("SELECT COUNT(*) FROM alimentos a WHERE $where");
        $cStmt->execute($params);
        $total = (int)$cStmt->fetchColumn();

        // Primero lo que empieza con lo buscado ("pan" → Pan francés antes que Empanada),
        // después lo que tiene una palabra que empieza así, y al final el resto.
        $orden = 'a.nombre ASC'; $ordenParams = [];
        if ($q !== '') {
            $orden = "CASE WHEN a.nombre LIKE ? THEN 0 WHEN a.nombre LIKE ? THEN 1 ELSE 2 END, CHAR_LENGTH(a.nombre), a.nombre";
            $ordenParams = ["{$q}%", "% {$q}%"];
        }

        $colUnidad = $this->tieneUnidad($db) ? 'a.gramos_por_unidad, a.nombre_unidad,' : '';
        $stmt = $db->prepare("
            SELECT a.id, a.nombre, a.calorias,
                   a.proteinas_g, a.carbohidratos_g, a.grasas_g,
                   a.fibra_g, a.sodio_mg, a.coccion,
                   {$colUnidad}
                   COALESCE(a.tipo_procesamiento,'procesado') AS tipo_procesamiento,
                   c.nombre AS categoria, c.icono AS categoria_icono
            FROM alimentos a
            LEFT JOIN categorias_alimento c ON c.id = a.categoria_id
            WHERE $where
            ORDER BY {$orden}
            LIMIT ? OFFSET ?
        ");
        $stmt->execute(array_merge($params, $ordenParams, [$perPage, $offset]));
        sendPaginated($stmt->fetchAll() ?: [], $total, $page, $perPage);
    }

    public function show(int $id): void {
        $db   = getDB();
        $uid  = (int)$this->user['sub'];
        $stmt = $db->prepare("
            SELECT a.*, c.nombre AS categoria, c.icono AS categoria_icono,
                   u.nombre AS creado_por_nombre
            FROM alimentos a
            LEFT JOIN categorias_alimento c ON c.id = a.categoria_id
            LEFT JOIN usuarios u            ON u.id = a.creado_por
            WHERE a.id=? AND (a.publicado=1 OR a.creado_por=? OR ? = 1)
        ");
        // Igual que en ejercicios: el admin ve cualquier ficha para poder
        // revisarla antes de aprobarla.
        $stmt->execute([$id, $uid, (int)($this->user['rol_id'] ?? 0)]);
        $row = $stmt->fetch();
        if (!$row) sendError('Alimento no encontrado', 404);
        sendSuccess($row);
    }

    public function store(): void {
        $body = getBody();
        $db   = getDB();
        if (empty($body['nombre']))    sendError('nombre es requerido', 422);
        if (!isset($body['calorias'])) sendError('calorias es requerido', 422);
        // N7: `categoria_id` es NOT NULL en la base, pero acá no se validaba y
        // más abajo se insertaba null si no venía. Resultado: un 500 con el
        // error de MySQL en vez de un 422 que diga qué falta. Y si viene un id
        // que no existe, la foránea tira otro 500: por eso se comprueba.
        if (empty($body['categoria_id'])) sendError('categoria_id es requerido', 422);
        $catOk = $db->prepare("SELECT id FROM categorias_alimento WHERE id = ?");
        $catOk->execute([(int)$body['categoria_id']]);
        if (!$catOk->fetch()) sendError('La categoría no existe', 422);

        // N6: acá se leía $user['rol'] === 'admin' (el NOMBRE del rol), mientras
        // update(), destroy() y todo el middleware miran rol_id === 1. Hoy las dos
        // formas coinciden, así que no hay bug visible; el problema es que una
        // depende de una cadena de texto de la tabla `roles`. Si algún día ese
        // nombre cambia, esta línea empieza a devolver false para un admin real y
        // los alimentos que cargue quedan sin publicar, en silencio. Una sola
        // forma de preguntar por el rol en todo el proyecto.
        $publicado = (int)($this->user['rol_id'] ?? 0) === 1 ? 1 : 0;

        // Base obligatoria
        $campos = [
            'nombre'             => $body['nombre'],
            'categoria_id'       => !empty($body['categoria_id']) ? (int)$body['categoria_id'] : null,
            'calorias'           => (float)$body['calorias'],
            'tipo_procesamiento' => $body['tipo_procesamiento'] ?? 'procesado',
            'coccion'            => !empty($body['coccion']) ? $body['coccion'] : null,
            'gramos_por_unidad'  => (isset($body['gramos_por_unidad']) && $body['gramos_por_unidad'] !== '' && $body['gramos_por_unidad'] !== null) ? (float)$body['gramos_por_unidad'] : null,
            'nombre_unidad'      => !empty($body['nombre_unidad']) ? trim($body['nombre_unidad']) : null,
            'publicado'          => $publicado,
            'revisado'           => $publicado,
            'creado_por'         => (int)$this->user['sub'],
        ];
        // Campos numéricos por 100 g (solo se guardan los que vienen con valor)
        foreach (self::CAMPOS_NUTRI as $f) {
            if (array_key_exists($f, $body) && $body[$f] !== '' && $body[$f] !== null) {
                $campos[$f] = (float)$body[$f];
            }
        }
        if (!$this->tieneUnidad($db)) { unset($campos['gramos_por_unidad'], $campos['nombre_unidad']); }
        $cols    = array_keys($campos);
        $holders = array_fill(0, count($cols), '?');
        $db->prepare("INSERT INTO alimentos (".implode(',', $cols).") VALUES (".implode(',', $holders).")")
           ->execute(array_values($campos));
        sendSuccess(['id' => (int)$db->lastInsertId()], 'Alimento creado', 201);
    }

    // ── Aprobación de lo que cargan los Pro ─────────────────
    // Modelo: la base de alimentos es UNA y es global. El Pro puede cargar
    // (si tiene el permiso `crear_alimentos`), y mientras espera lo ve solo él,
    // así puede probarlo con sus clientes antes de que exista para todos.
    // Recién cuando el admin lo aprueba pasa a la base general, y ahí queda
    // registrado quién lo creó.

    // GET /alimentos/pendientes  (solo admin)
    public function pendientes(): void {
        $db = getDB();
        $stmt = $db->query("
            SELECT a.id, a.nombre, a.calorias, a.proteinas_g, a.carbohidratos_g, a.grasas_g,
                   a.created_at, a.creado_por,
                   u.nombre AS creado_por_nombre, u.email AS creado_por_email,
                   c.nombre AS categoria
            FROM alimentos a
            LEFT JOIN usuarios u            ON u.id = a.creado_por
            LEFT JOIN categorias_alimento c ON c.id = a.categoria_id
            WHERE a.publicado = 0 AND a.revisado = 0
            ORDER BY a.created_at DESC
        ");
        sendSuccess($stmt->fetchAll() ?: []);
    }

    // POST /alimentos/{id}/aprobar  (solo admin)
    public function aprobar(int $id): void {
        $db = getDB();
        $st = $db->prepare("UPDATE alimentos SET publicado = 1, revisado = 1 WHERE id = ? AND publicado = 0");
        $st->execute([$id]);
        // rowCount 0 = o no existe, o ya estaba aprobado. No distinguimos:
        // en los dos casos el resultado que el admin quería ya está dado.
        if ($st->rowCount() === 0) {
            $ex = $db->prepare("SELECT publicado FROM alimentos WHERE id = ?");
            $ex->execute([$id]);
            if ($ex->fetchColumn() === false) sendError('Alimento no encontrado', 404);
        }
        sendSuccess(['id' => $id], 'Alimento aprobado');
    }

    // POST /alimentos/{id}/rechazar  (solo admin)
    // NO borra: el alimento queda como privado de quien lo creó. Si el Pro ya
    // lo usó en comidas de sus clientes, borrarlo rompería esos registros.
    public function rechazar(int $id): void {
        $db = getDB();
        $st = $db->prepare("SELECT publicado FROM alimentos WHERE id = ?");
        $st->execute([$id]);
        $pub = $st->fetchColumn();
        if ($pub === false) sendError('Alimento no encontrado', 404);
        // revisado = 1: ya no aparece en la lista de pendientes.
        $db->prepare("UPDATE alimentos SET publicado = 0, revisado = 1 WHERE id = ?")->execute([$id]);
        sendSuccess(['id' => $id], 'Alimento rechazado: queda privado de quien lo creó');
    }

    public function update(int $id): void {
        $body    = getBody();
        $db      = getDB();
        $uid     = (int)$this->user['sub'];
        $esAdmin = (int)($this->user['rol_id'] ?? 0) === 1;

        // Solo el admin o el creador del alimento puede editarlo
        $own = $db->prepare("SELECT creado_por FROM alimentos WHERE id=?");
        $own->execute([$id]);
        $creador = $own->fetchColumn();
        if ($creador === false) sendError('Alimento no encontrado', 404);
        if (!$esAdmin && (int)$creador !== $uid) sendError('No podés editar este alimento', 403);

        $allowed = array_merge(
            ['nombre','calorias','categoria_id','tipo_procesamiento','coccion','gramos_por_unidad','nombre_unidad'],
            self::CAMPOS_NUTRI
        );
        if ($esAdmin) $allowed[] = 'publicado'; // la publicación global solo la cambia el admin
        if (!$this->tieneUnidad($db)) { $allowed = array_values(array_diff($allowed, ['gramos_por_unidad','nombre_unidad'])); }
        // Mismo cuidado que en store (N7): la categoría es obligatoria en la base,
        // así que acá no se puede dejar vaciar ni apuntar a una que no existe.
        if (array_key_exists('categoria_id', $body)) {
            if (empty($body['categoria_id'])) sendError('categoria_id no puede quedar vacío', 422);
            $catOk = $db->prepare("SELECT id FROM categorias_alimento WHERE id = ?");
            $catOk->execute([(int)$body['categoria_id']]);
            if (!$catOk->fetch()) sendError('La categoría no existe', 422);
        }
        $sets = []; $params = [];
        foreach ($allowed as $f) {
            if (array_key_exists($f, $body)) {
                $val = $body[$f];
                if (($f === 'gramos_por_unidad' || $f === 'nombre_unidad') && $val === '') $val = null;
                $sets[] = "$f=?"; $params[] = $val;
            }
        }
        if (empty($sets)) sendError('Sin campos');
        $params[] = $id;
        $db->prepare("UPDATE alimentos SET ".implode(',',$sets)." WHERE id=?")->execute($params);
        sendSuccess(['id' => $id]);
    }

    public function destroy(int $id): void {
        $db      = getDB();
        $uid     = (int)$this->user['sub'];
        $esAdmin = (int)($this->user['rol_id'] ?? 0) === 1;

        // Solo el admin o el creador puede borrarlo
        $own = $db->prepare("SELECT creado_por FROM alimentos WHERE id=?");
        $own->execute([$id]);
        $creador = $own->fetchColumn();
        if ($creador === false) sendError('Alimento no encontrado', 404);
        if (!$esAdmin && (int)$creador !== $uid) sendError('No podés eliminar este alimento', 403);

        // No borrar si está en uso (registros de comida o combos) para no romper datos
        $uso1 = $db->prepare("SELECT 1 FROM comida_alimentos WHERE alimento_id=? LIMIT 1");
        $uso1->execute([$id]);
        $uso2 = $db->prepare("SELECT 1 FROM combo_alimentos WHERE alimento_id=? LIMIT 1");
        $uso2->execute([$id]);
        if ($uso1->fetchColumn() || $uso2->fetchColumn()) {
            sendError('No se puede eliminar: el alimento está en uso en comidas o grupos', 409);
        }

        $db->prepare("DELETE FROM alimentos WHERE id=?")->execute([$id]);
        sendSuccess(null, 'Eliminado');
    }
}
