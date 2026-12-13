<?php
// ============================================================
// NutriChat — controladores del registro de alimentación
// ============================================================
// Vienen de ACTIVA2 (api/controllers/Controllers.php). Se les sacó el
// "modo gestión" (un Pro operando sobre su cliente): en NutriChat cada
// persona opera solo sobre lo suyo, así que el usuario sale siempre del
// token.
//
//   RegistroController   → el día: agua, comidas y alimentos cargados
//   NutricionController  → resumen del período, frecuentes, sugerir grupo
//   CombosController     → grupos de alimentos que la persona repite
//   CategoriasController → categorías del catálogo
// ============================================================

class RegistroController {
    public function __construct(private array $user) {}

    public function index(): void {
        $db    = getDB();
        $fecha = $_GET['fecha'] ?? date('Y-m-d');
        $uid   = (int)$this->user['sub'];
        $stmt  = $db->prepare("SELECT * FROM registro_diario WHERE usuario_id = ? AND fecha = ?");
        $stmt->execute([$uid, $fecha]);
        $registro = $stmt->fetch();

        if (!$registro) {
            sendSuccess(null, 'Sin registro para esta fecha');
            return;
        }

        // Comidas del día
        $cStmt = $db->prepare("SELECT id, tipo, hora FROM comidas_del_dia WHERE registro_diario_id = ? ORDER BY hora");
        $cStmt->execute([$registro['id']]);
        $comidas = $cStmt->fetchAll();

        foreach ($comidas as &$comida) {
            $aStmt = $db->prepare("
                SELECT ca.id AS comida_alimento_id, ca.cantidad_g, ca.combo_id,
                       c.nombre AS combo_nombre,
                       a.id AS alimento_id, a.nombre, a.calorias, a.proteinas_g,
                       a.carbohidratos_g, a.grasas_g, a.fibra_g,
                       a.tipo_procesamiento, a.sodio_mg, a.alcohol_g
                FROM comida_alimentos ca
                JOIN alimentos a ON a.id = ca.alimento_id
                LEFT JOIN combos_favoritos c ON c.id = ca.combo_id
                WHERE ca.comida_id = ?
            ");
            $aStmt->execute([$comida['id']]);
            $alimentos = $aStmt->fetchAll();

            // Calcular nutrientes por cantidad real (no 100g)
            foreach ($alimentos as &$al) {
                $factor = $al['cantidad_g'] / 100;
                $al['calorias_real']        = round($al['calorias']        * $factor, 1);
                $al['proteinas_real']       = round($al['proteinas_g']     * $factor, 1);
                $al['carbohidratos_real']   = round($al['carbohidratos_g'] * $factor, 1);
                $al['grasas_real']          = round($al['grasas_g']        * $factor, 1);
            }
            $comida['alimentos'] = $alimentos;
        }
        $registro['comidas'] = $comidas;
        sendSuccess($registro);
    }

    public function show(int $id): void {
        $db   = getDB();
        $uid  = (int)$this->user['sub'];
        $stmt = $db->prepare("SELECT * FROM registro_diario WHERE id = ? AND usuario_id = ?");
        $stmt->execute([$id, $uid]);
        $registro = $stmt->fetch();
        if (!$registro) sendError('Registro no encontrado', 404);
        sendSuccess($registro);
    }

    public const TIPOS_COMIDA = ['desayuno','almuerzo','merienda','cena','snack','pre_entreno','post_entreno','permitidos'];

    /**
     * Valida una lista [{alimento_id, cantidad_g}]: cada alimento tiene que
     * existir y ser visible para esta persona (publicado o creado por ella),
     * y la cantidad tiene que ser razonable. Devuelve la lista limpia.
     * (En ACTIVA2 un id inválido dejaba la comida guardada a medias.)
     */
    public static function validarAlimentos(PDO $db, int $uid, array $lista): array {
        $limpia = [];
        foreach ($lista as $al) {
            $id = (int)($al['alimento_id'] ?? 0);
            $g  = (float)($al['cantidad_g'] ?? 0);
            if ($id <= 0 || $g <= 0 || $g > 5000) sendError('Cantidad o alimento inválido', 422);
            $limpia[] = ['alimento_id' => $id, 'cantidad_g' => round($g, 1)];
        }
        if ($limpia) {
            $ids = array_values(array_unique(array_column($limpia, 'alimento_id')));
            $marcas = implode(',', array_fill(0, count($ids), '?'));
            $st = $db->prepare("SELECT COUNT(*) FROM alimentos WHERE id IN ($marcas) AND (publicado = 1 OR creado_por = ?)");
            $st->execute([...$ids, $uid]);
            if ((int)$st->fetchColumn() !== count($ids)) sendError('Alguno de los alimentos no existe', 422);
        }
        return $limpia;
    }

    // POST /registro  { fecha, agua_ml?, notas?, comida?: { tipo, hora?, combo_id?, alimentos: [...] } }
    // Crea el día si no existe. agua_ml y notas solo se tocan si vienen
    // (en ACTIVA2 cargar una comida sin mandar el agua la ponía en 0).
    public function store(): void {
        $body  = getBody();
        $fecha = (string)($body['fecha'] ?? '');
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $fecha)) sendError('fecha es requerida (AAAA-MM-DD)', 422);

        $db  = getDB();
        $uid = (int)$this->user['sub'];

        $com = $body['comida'] ?? null;
        $alimentos = [];
        if ($com) {
            if (!in_array($com['tipo'] ?? '', self::TIPOS_COMIDA, true)) sendError('Tipo de comida inválido', 422);
            $alimentos = self::validarAlimentos($db, $uid, (array)($com['alimentos'] ?? []));
            if (!$alimentos) sendError('La comida no tiene alimentos', 422);
        }

        $db->beginTransaction();
        try {
            $db->prepare("INSERT IGNORE INTO registro_diario (usuario_id, fecha, agua_ml) VALUES (?, ?, 0)")
               ->execute([$uid, $fecha]);
            $find = $db->prepare("SELECT id FROM registro_diario WHERE usuario_id = ? AND fecha = ?");
            $find->execute([$uid, $fecha]);
            $registroId = (int)$find->fetchColumn();

            if (array_key_exists('agua_ml', $body)) {
                $agua = max(0, min(20000, (int)$body['agua_ml']));
                $db->prepare("UPDATE registro_diario SET agua_ml = ? WHERE id = ?")->execute([$agua, $registroId]);
            }
            if (array_key_exists('notas', $body)) {
                $db->prepare("UPDATE registro_diario SET notas = ? WHERE id = ?")->execute([$body['notas'], $registroId]);
            }

            if ($com) {
                // Una comida por tipo y por día: si ya existe, se le suman los alimentos.
                $fc = $db->prepare("SELECT id FROM comidas_del_dia WHERE registro_diario_id = ? AND tipo = ? LIMIT 1");
                $fc->execute([$registroId, $com['tipo']]);
                $comidaId = (int)$fc->fetchColumn();
                if (!$comidaId) {
                    $db->prepare("INSERT INTO comidas_del_dia (registro_diario_id, tipo, hora) VALUES (?,?,?)")
                       ->execute([$registroId, $com['tipo'], $com['hora'] ?? null]);
                    $comidaId = (int)$db->lastInsertId();
                }

                $comboId = null;
                if (!empty($com['combo_id'])) {
                    $cc = $db->prepare("SELECT id FROM combos_favoritos WHERE id = ? AND usuario_id = ?");
                    $cc->execute([(int)$com['combo_id'], $uid]);
                    $comboId = $cc->fetchColumn() ? (int)$com['combo_id'] : null;
                }
                $ins = $db->prepare("INSERT INTO comida_alimentos (comida_id, alimento_id, cantidad_g, combo_id) VALUES (?,?,?,?)");
                foreach ($alimentos as $al) $ins->execute([$comidaId, $al['alimento_id'], $al['cantidad_g'], $comboId]);
            }
            $db->commit();
        } catch (Throwable $e) {
            $db->rollBack();
            throw $e;
        }

        sendSuccess(['id' => $registroId], 'Registro guardado', 201);
    }

    public function update(int $id): void {
        $body = getBody();
        $db   = getDB();
        $uid  = (int)$this->user['sub'];
        $allowed = ['agua_ml','notas'];
        $sets = []; $params = [];
        foreach ($allowed as $f) {
            if (isset($body[$f])) { $sets[] = "$f = ?"; $params[] = $body[$f]; }
        }
        if (empty($sets)) sendError('Sin campos para actualizar');
        $params[] = $id; $params[] = $uid;
        $db->prepare("UPDATE registro_diario SET " . implode(', ', $sets) . " WHERE id = ? AND usuario_id = ?")->execute($params);
        sendSuccess(['id' => $id], 'Registro actualizado');
    }

    public function removeAlimento(int $registroId, int $alimentoId): void {
        $db = getDB();
        $uid = (int)$this->user['sub'];
        $check = $db->prepare("SELECT id FROM registro_diario WHERE id = ? AND usuario_id = ?");
        $check->execute([$registroId, $uid]);
        if (!$check->fetch()) sendError('Registro no encontrado', 404);

        // La fila tiene que pertenecer a una comida DE ESTE registro. Sin el JOIN,
        // mandando un id ajeno se borraba el alimento de otro usuario (IDOR N1).
        $del = $db->prepare("
            DELETE ca FROM comida_alimentos ca
            JOIN comidas_del_dia cdd ON cdd.id = ca.comida_id
            WHERE ca.id = ? AND cdd.registro_diario_id = ?
        ");
        $del->execute([$alimentoId, $registroId]);
        if ($del->rowCount() === 0) sendError('Alimento no encontrado', 404);

        $db->prepare("
            DELETE FROM comidas_del_dia
            WHERE registro_diario_id = ?
            AND id NOT IN (SELECT DISTINCT comida_id FROM comida_alimentos)
        ")->execute([$registroId]);

        sendSuccess(null, 'Alimento eliminado');
    }

    public function removeCombo(int $registroId, int $comboId): void {
        $db = getDB();
        $uid = (int)$this->user['sub'];
        $check = $db->prepare("SELECT id FROM registro_diario WHERE id = ? AND usuario_id = ?");
        $check->execute([$registroId, $uid]);
        if (!$check->fetch()) sendError('Registro no encontrado', 404);

        // Los alimentos de este grupo en este día; con ?comida_id= solo los de esa
        // comida (el mismo grupo puede estar cargado en el desayuno y en la merienda).
        $comidaId = isset($_GET['comida_id']) && ctype_digit((string)$_GET['comida_id']) ? (int)$_GET['comida_id'] : null;
        $sql = "
            DELETE ca FROM comida_alimentos ca
            JOIN comidas_del_dia cdd ON cdd.id = ca.comida_id
            WHERE cdd.registro_diario_id = ? AND ca.combo_id = ?";
        $params = [$registroId, $comboId];
        if ($comidaId) { $sql .= " AND cdd.id = ?"; $params[] = $comidaId; }
        $db->prepare($sql)->execute($params);

        // Limpiar comidas vacías
        $db->prepare("
            DELETE FROM comidas_del_dia
            WHERE registro_diario_id = ?
            AND id NOT IN (SELECT DISTINCT comida_id FROM comida_alimentos)
        ")->execute([$registroId]);

        sendSuccess(null, 'Grupo eliminado');
    }
}

class NutricionController {
    /** Cuántas veces tiene que repetirse una comida idéntica para ofrecerla como grupo. */
    private const VECES_PARA_SUGERIR = 3;

    public function __construct(private array $user) {}

    // Clasifica un día/promedio por % de calorías de cada macro.
    // Devuelve: keto | low_carb | balanceado | alto_carbo | personalizado | null
    public static function clasificar(float $prot, float $carb, float $gras): ?string {
        $total = $prot * 4 + $carb * 4 + $gras * 9;
        if ($total <= 0) return null;
        $c = ($carb * 4) / $total;
        $p = ($prot * 4) / $total;
        $g = ($gras * 9) / $total;
        if ($c < 0.10 && $g > 0.60) return 'keto';
        if ($c < 0.25) return 'low_carb';
        if ($c > 0.55) return 'alto_carbo';
        if ($c >= 0.45 && $c <= 0.55 && $p >= 0.20 && $p <= 0.35 && $g >= 0.20 && $g <= 0.35) return 'balanceado';
        return 'personalizado';
    }

    // Conclusión automática del período (basada en reglas sobre adherencia/patrón).
    // Devuelve ['texto'=>..., 'tono'=>'bien|ojo|neutro', 'recomendaciones'=>[...]] o null.
    public static function conclusion(array $prom, ?string $patron, ?array $adh, ?array $obj, int $n, ?int $diasObj): ?array {
        if ($n === 0) return null;
        $frases = []; $recos = []; $tono = 'neutro';
        $patronLabel = [
            'keto'=>'cetogénico', 'low_carb'=>'low carb', 'balanceado'=>'balanceado',
            'alto_carbo'=>'alto en carbohidratos', 'personalizado'=>'personalizado',
        ][$patron] ?? null;
        $cal    = number_format($prom['calorias'], 0, ',', '.');
        $adhCal = $adh['calorias_pct']  ?? null;
        $adhPro = $adh['proteinas_pct'] ?? null;
        $tipo   = $obj['tipo'] ?? null;

        if ($adhCal !== null) {
            if ($adhCal < 85) {
                $frases[] = "Promediaste {$cal} kcal por día ({$adhCal}% de tu meta), por debajo del objetivo.";
                if ($tipo === 'ganar_masa') $recos[] = "Para ganar masa sumá una colación con carbohidratos y proteína.";
            } elseif ($adhCal <= 110) {
                $tono = 'bien';
                $frases[] = "Muy bien: promediaste {$cal} kcal, muy cerca de tu meta ({$adhCal}%).";
            } else {
                $tono = 'ojo';
                $frases[] = "Promediaste {$cal} kcal por día ({$adhCal}% de tu meta), por encima del objetivo.";
                if ($tipo === 'bajar_grasa') $recos[] = "Si buscás bajar grasa, achicá un poco las porciones o elegí opciones menos calóricas.";
            }
        } else {
            $frases[] = "Promediaste {$cal} kcal por día.";
        }

        if ($patronLabel) $frases[] = "Tu patrón predominante fue {$patronLabel}.";

        if ($adhPro !== null && $adhPro < 80) {
            $recos[] = "Subí la proteína: vas al {$adhPro}% de tu meta. Sumá carne, huevo, yogur o legumbres.";
        }
        if ($n < 4) {
            $recos[] = "Cargá más días de comida para que el promedio sea más representativo (llevás {$n}).";
        }
        if (!$recos && $tono === 'bien') {
            $recos[] = "Seguí así, la constancia es lo que hace la diferencia.";
        }

        return ['texto'=>implode(' ', $frases), 'tono'=>$tono, 'recomendaciones'=>$recos];
    }

    // Analiza la CALIDAD de la dieta (de dónde vienen los macros) a partir de
    // los promedios del período. Devuelve indicadores + avisos/recomendaciones.
    public static function analizarCalidad(array $p): array {
        $cal   = max(1, (float)($p['calorias'] ?? 0));
        $gras  = (float)($p['grasas_g'] ?? 0);
        $sat   = (float)($p['grasas_sat_g'] ?? 0);
        $trans = (float)($p['grasas_trans_g'] ?? 0);
        $carb  = (float)($p['carbohidratos_g'] ?? 0);
        $azu   = (float)($p['azucares_g'] ?? 0);
        $fib   = (float)($p['fibra_g'] ?? 0);
        $sodio = (float)($p['sodio_mg'] ?? 0);
        $ultra = (float)($p['cal_ultra'] ?? 0);

        $satPctGras = $gras > 0 ? (int)round($sat / $gras * 100) : 0;  // % de la grasa que es saturada
        $satPctCal  = (int)round($sat * 9 / $cal * 100);               // % de calorías de grasa saturada
        $azuPctCarb = $carb > 0 ? (int)round($azu / $carb * 100) : 0;  // % de carbos que son azúcar
        $ultraPct   = (int)round($ultra / $cal * 100);                 // % de calorías de ultraprocesados

        $avisos = [];
        if ($ultraPct >= 30) $avisos[] = ['tipo'=>'ojo', 'texto'=>"El {$ultraPct}% de tus calorías viene de ultraprocesados. Priorizá comida real: frutas, verduras, carnes, huevos, legumbres y granos."];
        if ($satPctCal >= 10 && $gras > 0) $avisos[] = ['tipo'=>'ojo', 'texto'=>"Buena parte de tus grasas son saturadas ({$satPctGras}% del total). Cambiá algunas por grasas buenas: palta, aceite de oliva, frutos secos y pescado."];
        if ($trans >= 1) $avisos[] = ['tipo'=>'ojo', 'texto'=>"Estás sumando grasas trans (~".round($trans,1)."g/día). Conviene evitarlas casi por completo (frituras, snacks y amasados industriales)."];
        if ($azuPctCarb >= 45 && $azu >= 25) $avisos[] = ['tipo'=>'ojo', 'texto'=>"El {$azuPctCarb}% de tus carbohidratos son azúcares. Elegí más carbos complejos (avena, arroz integral, legumbres) y menos azúcar."];
        if ($fib > 0 && $fib < 20) $avisos[] = ['tipo'=>'tip', 'texto'=>"Poca fibra (".round($fib)."g/día, ideal ~30g). Sumá verduras, frutas con cáscara, legumbres y granos integrales."];
        if ($sodio >= 2300) $avisos[] = ['tipo'=>'tip', 'texto'=>"Sodio alto (".round($sodio)."mg/día). Ojo con fiambres, snacks salados y ultraprocesados."];

        $ojos  = count(array_filter($avisos, fn($a) => $a['tipo'] === 'ojo'));
        $nivel = $ojos === 0 ? 'buena' : ($ojos <= 1 ? 'media' : 'mejorable');
        if (empty($avisos)) $avisos[] = ['tipo'=>'ok', 'texto'=>"Buena calidad: tus macros vienen mayormente de comida real y grasas/carbos de calidad. Seguí así."];

        return [
            'nivel'          => $nivel,
            'ultra_pct'      => $ultraPct,
            'grasas_sat_g'   => round($sat, 1),
            'grasas_sat_pct' => $satPctGras,
            'grasas_trans_g' => round($trans, 1),
            'azucares_g'     => round($azu, 1),
            'azucares_pct'   => $azuPctCarb,
            'fibra_g'        => round($fib, 1),
            'sodio_mg'       => (int)round($sodio),
            'avisos'         => $avisos,
        ];
    }

    // GET /nutricion/resumen?periodo=dia|semana|mes&fecha=YYYY-MM-DD
    //   (o desde=YYYY-MM-DD&hasta=YYYY-MM-DD para rango libre)
    public function resumen(): void {
        $db  = getDB();
        $uid = (int)$this->user['sub'];

        $periodo = $_GET['periodo'] ?? 'semana';
        $fecha   = $_GET['fecha'] ?? date('Y-m-d');
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $fecha)) $fecha = date('Y-m-d');

        // Rango de fechas
        if (!empty($_GET['desde']) && !empty($_GET['hasta'])) {
            $desde = $_GET['desde']; $hasta = $_GET['hasta'];
        } elseif ($periodo === 'dia') {
            $desde = $hasta = $fecha;
        } elseif ($periodo === 'mes') {
            $desde = date('Y-m-01', strtotime($fecha));
            $hasta = date('Y-m-t',  strtotime($fecha));
        } else { // semana: últimos 7 días (móvil), terminando en 'fecha'
            $periodo = 'semana';
            $hasta   = $fecha;
            $desde   = date('Y-m-d', strtotime($fecha . ' -6 days'));
        }

        // Totales por día (factor cantidad_g/100). Combos ya están expandidos en comida_alimentos.
        $sql = "
            SELECT rd.fecha,
                   SUM(a.calorias        * ca.cantidad_g / 100) AS calorias,
                   SUM(a.proteinas_g     * ca.cantidad_g / 100) AS proteinas_g,
                   SUM(a.carbohidratos_g * ca.cantidad_g / 100) AS carbohidratos_g,
                   SUM(a.grasas_g        * ca.cantidad_g / 100) AS grasas_g,
                   SUM(a.fibra_g         * ca.cantidad_g / 100) AS fibra_g,
                   SUM(COALESCE(a.grasas_sat_g,0)   * ca.cantidad_g / 100) AS grasas_sat_g,
                   SUM(COALESCE(a.grasas_trans_g,0) * ca.cantidad_g / 100) AS grasas_trans_g,
                   SUM(COALESCE(a.azucares_g,0)     * ca.cantidad_g / 100) AS azucares_g,
                   SUM(COALESCE(a.sodio_mg,0)       * ca.cantidad_g / 100) AS sodio_mg,
                   SUM(CASE WHEN a.tipo_procesamiento = 'ultraprocesado' THEN a.calorias * ca.cantidad_g / 100 ELSE 0 END) AS cal_ultra,
                   MAX(rd.agua_ml) AS agua_ml
            FROM registro_diario rd
            JOIN comidas_del_dia cd  ON cd.registro_diario_id = rd.id
            JOIN comida_alimentos ca ON ca.comida_id = cd.id
            JOIN alimentos a         ON a.id = ca.alimento_id
            WHERE rd.usuario_id = ? AND rd.fecha BETWEEN ? AND ?
            GROUP BY rd.fecha
            ORDER BY rd.fecha ASC
        ";
        $stmt = $db->prepare($sql);
        $stmt->execute([$uid, $desde, $hasta]);
        $filas = $stmt->fetchAll();

        $serie = [];
        $sum = ['calorias'=>0,'proteinas_g'=>0,'carbohidratos_g'=>0,'grasas_g'=>0,'fibra_g'=>0,'agua_ml'=>0,
                'grasas_sat_g'=>0,'grasas_trans_g'=>0,'azucares_g'=>0,'sodio_mg'=>0,'cal_ultra'=>0];
        $diasPorPatron = ['keto'=>0,'low_carb'=>0,'balanceado'=>0,'alto_carbo'=>0,'personalizado'=>0];

        foreach ($filas as $f) {
            $cal  = round((float)$f['calorias'], 1);
            $prot = round((float)$f['proteinas_g'], 1);
            $carb = round((float)$f['carbohidratos_g'], 1);
            $gras = round((float)$f['grasas_g'], 1);
            $fib  = round((float)$f['fibra_g'], 1);
            $agua = (int)$f['agua_ml'];
            $patronDia = self::clasificar($prot, $carb, $gras);
            if ($patronDia) $diasPorPatron[$patronDia]++;
            $sum['calorias']        += $cal;
            $sum['proteinas_g']     += $prot;
            $sum['carbohidratos_g'] += $carb;
            $sum['grasas_g']        += $gras;
            $sum['fibra_g']         += $fib;
            $sum['agua_ml']         += $agua;
            $sum['grasas_sat_g']    += (float)$f['grasas_sat_g'];
            $sum['grasas_trans_g']  += (float)$f['grasas_trans_g'];
            $sum['azucares_g']      += (float)$f['azucares_g'];
            $sum['sodio_mg']        += (float)$f['sodio_mg'];
            $sum['cal_ultra']       += (float)$f['cal_ultra'];
            $serie[] = [
                'fecha'=>$f['fecha'], 'calorias'=>$cal, 'proteinas_g'=>$prot,
                'carbohidratos_g'=>$carb, 'grasas_g'=>$gras, 'patron'=>$patronDia,
            ];
        }

        $n = count($filas); // días con registro (ignora días vacíos)

        // Días del período que ya pasaron. Si el rango llega a fin de mes, los días
        // que todavía no ocurrieron no cuentan como "sin anotar".
        $hastaReal   = min($hasta, date('Y-m-d'));
        $diasPeriodo = $hastaReal < $desde ? 0
                     : (int)floor((strtotime($hastaReal) - strtotime($desde)) / 86400) + 1;
        $diasSin     = max(0, $diasPeriodo - $n);
        $prom = ['calorias'=>0,'proteinas_g'=>0,'carbohidratos_g'=>0,'grasas_g'=>0,'fibra_g'=>0,'agua_ml'=>0,
                 'grasas_sat_g'=>0,'grasas_trans_g'=>0,'azucares_g'=>0,'sodio_mg'=>0,'cal_ultra'=>0];
        if ($n > 0) foreach ($sum as $k=>$v) $prom[$k] = round($v / $n, ($k==='agua_ml'||$k==='sodio_mg'||$k==='cal_ultra') ? 0 : 1);

        // ── Calidad de la dieta (de dónde vienen los macros) ──
        $calidad = self::analizarCalidad($prom);

        // Patrón del período = clasificación del promedio
        $patron = $n > 0 ? self::clasificar($prom['proteinas_g'], $prom['carbohidratos_g'], $prom['grasas_g']) : null;
        $totCal = $prom['proteinas_g']*4 + $prom['carbohidratos_g']*4 + $prom['grasas_g']*9;
        $distrib = $totCal > 0 ? [
            'prot_pct' => round($prom['proteinas_g']*4 / $totCal * 100),
            'carb_pct' => round($prom['carbohidratos_g']*4 / $totCal * 100),
            'gras_pct' => round($prom['grasas_g']*9 / $totCal * 100),
        ] : null;

        // Objetivo activo + adherencia
        $oStmt = $db->prepare("SELECT tipo, calorias_meta, proteinas_g, carbohidratos_g, grasas_g, agua_ml
                               FROM objetivos_usuario WHERE usuario_id = ? AND activo = 1 LIMIT 1");
        $oStmt->execute([$uid]);
        $obj = $oStmt->fetch() ?: null;
        $adherencia = null;
        if ($obj && $n > 0) {
            $adherencia = [
                'calorias_pct'  => !empty($obj['calorias_meta']) ? round($prom['calorias']  / $obj['calorias_meta'] * 100) : null,
                'proteinas_pct' => !empty($obj['proteinas_g'])   ? round($prom['proteinas_g']/ $obj['proteinas_g']   * 100) : null,
            ];
        }

        // Días en objetivo (±10% de las calorías meta)
        $diasEnObjetivo = null;
        if ($obj && !empty($obj['calorias_meta'])) {
            $meta = (float)$obj['calorias_meta'];
            $diasEnObjetivo = 0;
            foreach ($serie as $d) {
                if (abs($d['calorias'] - $meta) <= $meta * 0.10) $diasEnObjetivo++;
            }
        }

        sendSuccess([
            'periodo'            => $periodo,
            'desde'              => $desde,
            'hasta'              => $hasta,
            'dias_con_registro'  => $n,
            'dias_periodo'       => $diasPeriodo,   // días transcurridos del rango
            'dias_sin_registro'  => $diasSin,       // el promedio NO los cuenta
            'promedios'          => $prom,
            'patron'             => $patron,
            'distribucion_macros'=> $distrib,
            'calidad'            => $n > 0 ? $calidad : null,
            'dias_por_patron'    => $diasPorPatron,
            'dias_en_objetivo'   => $diasEnObjetivo,
            'objetivo'           => $obj,
            'adherencia'         => $adherencia,
            'conclusion'         => self::conclusion($prom, $patron, $adherencia, $obj, $n, $diasEnObjetivo),
            'serie'              => $serie,
        ]);
    }

    // GET /nutricion/frecuentes?tipo=desayuno&limit=12
    // Alimentos más usados por el usuario (para accesos rápidos personalizados).
    // GET /nutricion/frecuentes?tipo=desayuno&limit=40
    // Devuelve DOS listas, que sirven para cosas distintas:
    //   historial → lo último que cargaste, lo más reciente arriba
    //   top       → lo que más veces cargaste (la "carga rápida")
    // GET /nutricion/historial?dias=30 — los últimos días con lo que se comió
    // en cada comida (como el historial de ACTIVA2). Solo días con registro.
    public function historial(): void {
        $db    = getDB();
        $uid   = (int)$this->user['sub'];
        $dias  = max(1, min(90, (int)($_GET['dias'] ?? 30)));
        $hasta = date('Y-m-d');
        $desde = date('Y-m-d', strtotime("-" . ($dias - 1) . " days"));

        $st = $db->prepare("
            SELECT rd.fecha, rd.agua_ml, cd.tipo, cd.hora, ca.cantidad_g, ca.combo_id,
                   cf.nombre AS combo_nombre, a.id AS alimento_id, a.nombre,
                   a.calorias, a.proteinas_g, a.carbohidratos_g, a.grasas_g
            FROM registro_diario rd
            LEFT JOIN comidas_del_dia cd   ON cd.registro_diario_id = rd.id
            LEFT JOIN comida_alimentos ca  ON ca.comida_id = cd.id
            LEFT JOIN alimentos a          ON a.id = ca.alimento_id
            LEFT JOIN combos_favoritos cf  ON cf.id = ca.combo_id
            WHERE rd.usuario_id = ? AND rd.fecha BETWEEN ? AND ?
            ORDER BY rd.fecha DESC, cd.hora, ca.id
        ");
        $st->execute([$uid, $desde, $hasta]);

        $porDia = [];
        foreach ($st->fetchAll() as $r) {
            $f = $r['fecha'];
            if (!isset($porDia[$f])) {
                $porDia[$f] = ['fecha' => $f, 'agua_ml' => (int)$r['agua_ml'], 'calorias' => 0.0,
                               'proteinas' => 0.0, 'carbohidratos' => 0.0, 'grasas' => 0.0, 'comidas' => []];
            }
            if ($r['alimento_id'] === null) continue;
            $k = $r['cantidad_g'] / 100;
            $item = [
                'nombre'     => $r['nombre'],
                'cantidad_g' => (float)$r['cantidad_g'],
                'calorias'   => round($r['calorias'] * $k, 1),
                'grupo'      => $r['combo_nombre'],
            ];
            $porDia[$f]['calorias']      += $r['calorias'] * $k;
            $porDia[$f]['proteinas']     += $r['proteinas_g'] * $k;
            $porDia[$f]['carbohidratos'] += $r['carbohidratos_g'] * $k;
            $porDia[$f]['grasas']        += $r['grasas_g'] * $k;
            $porDia[$f]['comidas'][$r['tipo']][] = $item;
        }
        $out = [];
        foreach ($porDia as $d) {
            foreach (['calorias', 'proteinas', 'carbohidratos', 'grasas'] as $c) $d[$c] = round($d[$c], 1);
            $comidas = [];
            foreach ($d['comidas'] as $tipo => $items) {
                $comidas[] = ['tipo' => $tipo, 'calorias' => round(array_sum(array_column($items, 'calorias')), 1), 'alimentos' => $items];
            }
            $d['comidas'] = $comidas;
            if ($comidas || $d['agua_ml'] > 0) $out[] = $d;
        }
        sendSuccess(['desde' => $desde, 'hasta' => $hasta, 'dias' => $out]);
    }

    public function frecuentes(): void {
        $db    = getDB();
        $uid   = (int)$this->user['sub'];
        $limit = min(200, max(1, (int)($_GET['limit'] ?? 12)));
        $tipo  = $_GET['tipo'] ?? null;

        $historial = $this->listaConRelleno($db, $uid, $tipo, $limit, 'reciente');
        $top       = $this->listaConRelleno($db, $uid, $tipo, $limit, 'veces');

        // La cantidad que suele cargar de cada uno, para precargarla.
        $ids = array_unique(array_merge(array_column($historial, 'id'), array_column($top, 'id')));
        $usual = $this->cantidadesUsuales($db, $uid, $ids);
        foreach ($historial as &$h) $h['cantidad_usual'] = $usual[$h['id']] ?? null;
        unset($h);
        foreach ($top as &$t)       $t['cantidad_usual'] = $usual[$t['id']] ?? null;
        unset($t);

        sendSuccess(['historial' => $historial, 'top' => $top]);
    }

    // POST /nutricion/sugerir-grupo   { tipo, alimento_ids: [1,2,3] }
    // ¿Esta combinación exacta ya la repitió lo suficiente como para ofrecerle
    // guardarla como grupo? Se llama después de confirmar una comida.
    public function sugerirGrupo(): void {
        $db   = getDB();
        $uid  = (int)$this->user['sub'];
        $body = getBody();

        $tipo = trim((string)($body['tipo'] ?? ''));
        $ids  = array_values(array_unique(array_map('intval', (array)($body['alimento_ids'] ?? []))));
        sort($ids);

        // Un solo alimento no es un grupo. Y más de 12 ya no es una comida repetida.
        if ($tipo === '' || count($ids) < 2 || count($ids) > 12) {
            sendSuccess(['sugerir' => false]);
        }

        $veces = $this->contarComidasIdenticas($db, $uid, $tipo, $ids);
        if ($veces < self::VECES_PARA_SUGERIR) sendSuccess(['sugerir' => false, 'veces' => $veces]);

        // Si ya tiene un grupo con exactamente estos alimentos, no hay nada que ofrecer.
        if ($this->existeComboCon($db, $uid, $ids)) sendSuccess(['sugerir' => false, 'ya_existe' => true]);

        sendSuccess([
            'sugerir'         => true,
            'veces'           => $veces,
            'nombre_sugerido' => $this->nombreSugerido($db, $tipo, $ids),
        ]);
    }

    /** Comidas de ese tipo cuyo conjunto de alimentos es EXACTAMENTE $ids. */
    private function contarComidasIdenticas(PDO $db, int $uid, string $tipo, array $ids): int {
        $n = count($ids);
        $marcas = implode(',', array_fill(0, $n, '?'));
        $stmt = $db->prepare("
            SELECT COUNT(*) FROM (
                SELECT cd.id
                FROM comidas_del_dia cd
                JOIN registro_diario rd  ON rd.id = cd.registro_diario_id
                JOIN comida_alimentos ca ON ca.comida_id = cd.id
                WHERE rd.usuario_id = ? AND cd.tipo = ?
                GROUP BY cd.id
                HAVING COUNT(DISTINCT ca.alimento_id) = ?
                   AND COUNT(DISTINCT CASE WHEN ca.alimento_id IN ({$marcas}) THEN ca.alimento_id END) = ?
            ) t
        ");
        $stmt->execute(array_merge([$uid, $tipo, $n], $ids, [$n]));
        return (int)$stmt->fetchColumn();
    }

    private function existeComboCon(PDO $db, int $uid, array $ids): bool {
        $n = count($ids);
        $marcas = implode(',', array_fill(0, $n, '?'));
        $stmt = $db->prepare("
            SELECT COUNT(*) FROM (
                SELECT cf.id
                FROM combos_favoritos cf
                JOIN combo_alimentos cba ON cba.combo_id = cf.id
                WHERE cf.usuario_id = ?
                GROUP BY cf.id
                HAVING COUNT(DISTINCT cba.alimento_id) = ?
                   AND COUNT(DISTINCT CASE WHEN cba.alimento_id IN ({$marcas}) THEN cba.alimento_id END) = ?
            ) t
        ");
        $stmt->execute(array_merge([$uid, $n], $ids, [$n]));
        return (int)$stmt->fetchColumn() > 0;
    }

    /** "Desayuno: café + tostadas" — el usuario lo puede cambiar antes de guardar. */
    private function nombreSugerido(PDO $db, string $tipo, array $ids): string {
        $marcas = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $db->prepare("SELECT nombre FROM alimentos WHERE id IN ({$marcas}) ORDER BY nombre LIMIT 2");
        $stmt->execute($ids);
        $nombres = $stmt->fetchAll(PDO::FETCH_COLUMN) ?: [];

        $etiqueta = [
            'desayuno'=>'Desayuno', 'almuerzo'=>'Almuerzo', 'merienda'=>'Merienda',
            'cena'=>'Cena', 'pre_entreno'=>'Pre entreno', 'post_entreno'=>'Post entreno',
            'permitidos'=>'Permitidos', 'snack'=>'Snack',
        ][$tipo] ?? ucfirst($tipo);

        if (!$nombres) return $etiqueta . ' de siempre';
        $texto = $etiqueta . ': ' . implode(' + ', $nombres);
        if (count($ids) > 2) $texto .= ' +' . (count($ids) - 2);
        return mb_substr($texto, 0, 140);
    }

    /**
     * Para cada alimento, la cantidad que el usuario carga MÁS SEGUIDO (la moda,
     * no el promedio: si casi siempre pone 100 g y una vez puso 250, lo útil es
     * 100, no 125). Devuelve [alimento_id => gramos].
     */
    private function cantidadesUsuales(PDO $db, int $uid, array $ids): array {
        if (!$ids) return [];
        $marcas = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $db->prepare("
            SELECT ca.alimento_id, ca.cantidad_g, COUNT(*) AS veces
            FROM comida_alimentos ca
            JOIN comidas_del_dia cd ON cd.id = ca.comida_id
            JOIN registro_diario rd ON rd.id = cd.registro_diario_id
            WHERE rd.usuario_id = ? AND ca.alimento_id IN ({$marcas})
            GROUP BY ca.alimento_id, ca.cantidad_g
            ORDER BY ca.alimento_id, veces DESC, ca.cantidad_g ASC
        ");
        $stmt->execute(array_merge([$uid], array_map('intval', $ids)));

        $out = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $f) {
            $aid = (int)$f['alimento_id'];
            if (isset($out[$aid])) continue;   // la primera de cada alimento es la más repetida
            $out[$aid] = (float)$f['cantidad_g'];
        }
        return $out;
    }

    /**
     * Primero lo que usó en ESTA comida. Si tiene poca historia acá, completa
     * con lo de otras comidas para no dejar la lista vacía; esos van marcados
     * con de_otra_comida para que el front los separe.
     */
    private function listaConRelleno(PDO $db, int $uid, ?string $tipo, int $limit, string $orden): array {
        $items = $this->consultarFrecuentes($db, $uid, $tipo, $limit, [], $orden);
        if ($tipo && count($items) < $limit) {
            $yaEstan = array_column($items, 'id');
            $relleno = $this->consultarFrecuentes($db, $uid, null, $limit - count($items), $yaEstan, $orden);
            foreach ($relleno as $r) { $r['de_otra_comida'] = true; $items[] = $r; }
        }
        // Quien recién empieza no tiene historial: se completa con lo típico de esa comida,
        // así al tocar "Desayuno" ya hay una lista para elegir sin escribir.
        if (count($items) < $limit) {
            $yaEstan = array_column($items, 'id');
            foreach ($this->sugeridos($db, $tipo, $limit - count($items), $yaEstan) as $r) {
                $r['de_otra_comida'] = true;
                $r['sugerido'] = true;
                $items[] = $r;
            }
        }
        return $items;
    }

    /** Alimentos típicos de cada comida, en el orden en que se muestran. */
    private const SUGERIDOS = [
        'desayuno'     => ['Café con leche', 'Mate cebado', 'Pan francés', 'Tostadas', 'Queso untable', 'Mermelada', 'Huevo entero', 'Yogur natural', 'Avena', 'Banana', 'Leche entera', 'Galletitas de agua'],
        'merienda'     => ['Mate cebado', 'Café con leche', 'Yogur natural', 'Tostadas', 'Queso untable', 'Mermelada', 'Banana', 'Manzana', 'Galletitas de agua', 'Pan francés', 'Almendras', 'Leche entera'],
        'almuerzo'     => ['Pechuga de pollo cocida', 'Arroz blanco cocido', 'Fideos cocidos', 'Carne para milanesa (cruda)', 'Bife de chorizo', 'Papa hervida', 'Lechuga', 'Tomate', 'Zanahoria', 'Huevo entero', 'Aceite de oliva', 'Lentejas cocidas'],
        'cena'         => ['Merluza al horno', 'Pechuga de pollo cocida', 'Brócoli al vapor', 'Zapallo', 'Batata al horno', 'Lechuga', 'Tomate', 'Huevo entero', 'Arroz integral cocido', 'Fideos cocidos', 'Aceite de oliva', 'Queso fresco'],
        'pre_entreno'  => ['Banana', 'Avena', 'Tostadas', 'Mermelada', 'Café solo espresso', 'Galletitas de arroz', 'Manzana', 'Yogur natural', 'Pan francés', 'Almendras', 'Mate cebado', 'Huevo entero'],
        'post_entreno' => ['Proteína Whey 30g', 'Banana', 'Yogur griego', 'Leche descremada', 'Avena', 'Huevo entero', 'Pechuga de pollo cocida', 'Arroz blanco cocido', 'Tostadas', 'Queso fresco', 'Manzana', 'Almendras'],
        'permitidos'   => ['Papas fritas de paquete', 'Galletitas dulces', 'Pan dulce', 'Leche chocolatada', 'Galletitas rellenas', 'Arroz con leche', 'Queso cremoso', 'Almendras tostadas saladas', 'Mermelada', 'Banana', 'Yogur firme con frutas', 'Café con leche'],
    ];

    private function sugeridos(PDO $db, ?string $tipo, int $limit, array $excluir): array {
        if ($limit < 1) return [];
        $nombres = self::SUGERIDOS[$tipo ?? ''] ?? self::SUGERIDOS['almuerzo'];
        $marcas = implode(',', array_fill(0, count($nombres), '?'));
        $st = $db->prepare("
            SELECT a.id, a.nombre, a.calorias, a.proteinas_g, a.carbohidratos_g,
                   a.grasas_g, a.fibra_g, a.categoria_id, a.coccion,
                   a.gramos_por_unidad, a.nombre_unidad,
                   cat.icono AS categoria_icono, 0 AS veces
            FROM alimentos a
            LEFT JOIN categorias_alimento cat ON cat.id = a.categoria_id
            WHERE a.publicado = 1 AND a.nombre IN ($marcas)
            ORDER BY FIELD(a.nombre, $marcas)");
        $st->execute(array_merge($nombres, $nombres));
        $fuera = array_flip(array_map('intval', $excluir));
        $vistos = [];
        $out = [];
        foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
            if (isset($fuera[(int)$r['id']]) || isset($vistos[$r['nombre']])) continue;
            $vistos[$r['nombre']] = true;
            $out[] = $r;
            if (count($out) >= $limit) break;
        }
        return $out;
    }

    /**
     * @param int[]  $excluir ids de alimento que ya están en la lista
     * @param string $orden   'reciente' (último uso) o 'veces' (más cargado)
     */
    private function consultarFrecuentes(PDO $db, int $uid, ?string $tipo, int $limit, array $excluir, string $orden = 'reciente'): array {
        if ($limit < 1) return [];

        $cond   = ['rd.usuario_id = ?'];
        $params = [$uid];
        if ($tipo) { $cond[] = 'cd.tipo = ?'; $params[] = $tipo; }
        if ($excluir) {
            $cond[] = 'a.id NOT IN (' . implode(',', array_fill(0, count($excluir), '?')) . ')';
            foreach ($excluir as $id) $params[] = (int)$id;
        }

        // Los dos criterios se desempatan con el otro, así el orden es estable.
        $orderBy = $orden === 'veces'
            ? 'veces DESC, ultimo_uso DESC'
            : 'ultimo_uso DESC, veces DESC';

        $sql = "
            SELECT a.id, a.nombre, a.calorias, a.proteinas_g, a.carbohidratos_g,
                   a.grasas_g, a.fibra_g, a.categoria_id, a.coccion,
                   a.gramos_por_unidad, a.nombre_unidad,
                   cat.icono AS categoria_icono,
                   COUNT(*) AS veces, MAX(rd.fecha) AS ultima,
                   MAX(TIMESTAMP(rd.fecha, COALESCE(cd.hora, '00:00:00'))) AS ultimo_uso
            FROM registro_diario rd
            JOIN comidas_del_dia cd  ON cd.registro_diario_id = rd.id
            JOIN comida_alimentos ca ON ca.comida_id = cd.id
            JOIN alimentos a         ON a.id = ca.alimento_id
            LEFT JOIN categorias_alimento cat ON cat.id = a.categoria_id
            WHERE " . implode(' AND ', $cond) . "
            GROUP BY a.id
            ORDER BY {$orderBy}
            LIMIT {$limit}
        ";
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
    }
}

class CombosController {
    public function __construct(private array $user) {}

    public function index(): void {
        $db   = getDB();
        $uid  = (int)$this->user['sub'];
        $stmt = $db->prepare("SELECT cf.id, cf.nombre, cf.tipo_comida AS etapa FROM combos_favoritos cf WHERE cf.usuario_id = ? ORDER BY cf.created_at DESC");
        $stmt->execute([$uid]);
        $combos = $stmt->fetchAll() ?: [];

        foreach ($combos as &$c) {
            $aStmt = $db->prepare("
                SELECT ca.alimento_id, ca.cantidad_g, a.nombre, a.calorias, a.proteinas_g
                FROM combo_alimentos ca
                JOIN alimentos a ON a.id = ca.alimento_id
                WHERE ca.combo_id = ?
            ");
            $aStmt->execute([$c['id']]);
            $c['alimentos'] = $aStmt->fetchAll() ?: [];
        }
        sendSuccess($combos);
    }

    public function show(int $id): void {
        $db   = getDB();
        $uid  = (int)$this->user['sub'];
        $stmt = $db->prepare("SELECT * FROM combos_favoritos WHERE id = ? AND usuario_id = ?");
        $stmt->execute([$id, $uid]);
        $combo = $stmt->fetch();
        if (!$combo) sendError('Combo no encontrado', 404);

        $aStmt = $db->prepare("SELECT ca.*, a.nombre, a.calorias, a.proteinas_g, a.carbohidratos_g, a.grasas_g, a.gramos_por_unidad, a.nombre_unidad FROM combo_alimentos ca JOIN alimentos a ON a.id = ca.alimento_id WHERE ca.combo_id = ?");
        $aStmt->execute([$id]);
        $combo['alimentos'] = $aStmt->fetchAll() ?: [];
        $combo['etapa'] = $combo['tipo_comida'];
        sendSuccess($combo);
    }

    public function store(): void {
        $body   = getBody();
        $db     = getDB();
        $uid    = (int)$this->user['sub'];
        $nombre = trim((string)($body['nombre'] ?? ''));
        if ($nombre === '') sendError('nombre es requerido', 422);

        $alimentos = RegistroController::validarAlimentos($db, $uid, (array)($body['alimentos'] ?? []));
        if (!$alimentos) sendError('El grupo no tiene alimentos', 422);
        // combo_alimentos tiene clave (combo, alimento): si un alimento viene
        // dos veces, se suman las cantidades en vez de fallar.
        $porId = [];
        foreach ($alimentos as $al) $porId[$al['alimento_id']] = ($porId[$al['alimento_id']] ?? 0) + $al['cantidad_g'];

        $etapa = in_array($body['etapa'] ?? '', RegistroController::TIPOS_COMIDA, true) ? $body['etapa'] : null;

        $db->beginTransaction();
        try {
            $db->prepare("INSERT INTO combos_favoritos (usuario_id, nombre, tipo_comida) VALUES (?,?,?)")
               ->execute([$uid, mb_substr($nombre, 0, 150), $etapa]);
            $comboId = (int)$db->lastInsertId();
            $ins = $db->prepare("INSERT INTO combo_alimentos (combo_id, alimento_id, cantidad_g) VALUES (?,?,?)");
            foreach ($porId as $id => $g) $ins->execute([$comboId, $id, $g]);
            $db->commit();
        } catch (Throwable $e) {
            $db->rollBack();
            throw $e;
        }
        sendSuccess(['id' => $comboId], 'Grupo guardado', 201);
    }

    // PUT /combos/{id}: cambia nombre, comida y alimentos de un grupo propio.
    // Las comidas ya cargadas con este grupo no se tocan.
    public function update(int $id): void {
        $body = getBody();
        $db   = getDB();
        $uid  = (int)$this->user['sub'];
        $own  = $db->prepare("SELECT id FROM combos_favoritos WHERE id = ? AND usuario_id = ?");
        $own->execute([$id, $uid]);
        if (!$own->fetch()) sendError('Grupo no encontrado', 404);

        $nombre = trim((string)($body['nombre'] ?? ''));
        if ($nombre === '') sendError('nombre es requerido', 422);
        $alimentos = RegistroController::validarAlimentos($db, $uid, (array)($body['alimentos'] ?? []));
        if (!$alimentos) sendError('El grupo no tiene alimentos', 422);
        $porId = [];
        foreach ($alimentos as $al) $porId[$al['alimento_id']] = ($porId[$al['alimento_id']] ?? 0) + $al['cantidad_g'];
        $etapa = in_array($body['etapa'] ?? '', RegistroController::TIPOS_COMIDA, true) ? $body['etapa'] : null;

        $db->beginTransaction();
        try {
            $db->prepare("UPDATE combos_favoritos SET nombre = ?, tipo_comida = ? WHERE id = ?")
               ->execute([mb_substr($nombre, 0, 150), $etapa, $id]);
            $db->prepare("DELETE FROM combo_alimentos WHERE combo_id = ?")->execute([$id]);
            $ins = $db->prepare("INSERT INTO combo_alimentos (combo_id, alimento_id, cantidad_g) VALUES (?,?,?)");
            foreach ($porId as $aid => $g) $ins->execute([$id, $aid, $g]);
            $db->commit();
        } catch (Throwable $e) {
            $db->rollBack();
            throw $e;
        }
        sendSuccess(['id' => $id], 'Grupo guardado');
    }

    public function destroy(int $id): void {
        $db = getDB();
        $uid = (int)$this->user['sub'];
        $db->prepare("DELETE FROM combos_favoritos WHERE id = ? AND usuario_id = ?")->execute([$id, $uid]);
        sendSuccess(null, 'Combo eliminado');
    }

    // removeAlimento() vivió acá como copia sin rutear y con el mismo IDOR (N2).
    // Se eliminó: la operación real es RegistroController::removeAlimento.
}

class CategoriasController {
    public function __construct(private array $user) {}

    public function index(): void {
        $db   = getDB();
        $stmt = $db->query("SELECT id, nombre, icono FROM categorias_alimento ORDER BY nombre");
        sendSuccess($stmt->fetchAll());
    }
}
