<?php
// ============================================================
// NutriChat — VisionController
// Reconocimiento de alimentos a partir de una foto (nutrición)
// ============================================================
//
// Flujo: el navegador manda la foto ya achicada (data URL base64) →
// se la pasamos a un modelo de visión → el modelo devuelve una lista de
// alimentos con gramos estimados → los cruzamos contra la tabla `alimentos`
// → el front muestra una pantalla de confirmación EDITABLE.
//
// Nada se guarda solo: la estimación de una foto es una aproximación y el
// usuario siempre corrige antes de que entre al carrito.
//
// Configuración (en api/config/secrets.php, nunca acá):
//   define('VISION_API_KEY', '...');            // obligatoria
//   define('VISION_MODELO', 'gemini-3.5-flash'); // opcional
//
// Sin VISION_API_KEY el endpoint responde 503 y el botón no aparece.

class VisionController {

    /**
     * Fotos por usuario y por día. Cada una es una llamada a la API del modelo,
     * o sea plata real, así que el límite existe siempre.
     *
     * De dónde sale el número, en este orden:
     *   1. usuarios.fotos_por_dia, si tiene un valor  -> excepción para esa persona
     *   2. el tope del plan que tenga (libre o pago)
     *   3. LIMITE_DEFECTO, si la migración 22 todavía no corrió acá
     */
    private const LIMITE_DEFECTO = 15;

    private const LIMITE_POR_PLAN = [
        'libre' => 5,
        'pago'  => 50,
    ];

    /** Tamaño máximo de la imagen ya decodificada. El front manda ~150 KB. */
    private const MAX_BYTES = 4194304; // 4 MB

    private const MODELO_DEFECTO = 'gemini-3.5-flash';

    public function __construct(private array $user) {}

    // ── GET /nutricion/reconocer/estado ──────────────────────
    // El front pregunta antes de dibujar el botón de la cámara.
    public function estado(): void {
        $db  = getDB();
        $uid = (int)$this->user['sub'];
        $activo = $this->hayClave();
        sendSuccess([
            'activo'    => $activo,
            'usadas_hoy'=> $activo ? $this->usadasHoy($db, $uid) : 0,
            'limite'    => $this->limiteDe($db, $uid),
        ]);
    }

    // ── POST /nutricion/reconocer ────────────────────────────
    public function reconocer(): void {
        if (!$this->hayClave()) {
            sendError('El reconocimiento por foto todavía no está configurado', 503);
        }

        $db  = getDB();
        $uid = (int)$this->user['sub'];

        $limite = $this->limiteDe($db, $uid);
        $usadas = $this->usadasHoy($db, $uid);
        if ($usadas >= $limite) {
            sendError('Llegaste al límite de ' . $limite . ' fotos por hoy. Podés cargar los alimentos buscándolos.', 429);
        }

        $body = getBody();
        [$mime, $binario] = $this->leerImagen($body['imagen'] ?? '');

        $t0 = microtime(true);
        try {
            $detectados = $this->consultarModelo($mime, $binario);
        } catch (Throwable $e) {
            $this->registrarUso($db, $uid, 'error', 0, $t0);
            sendError('No se pudo analizar la foto: ' . $e->getMessage(), 502);
        }
        $ms = (int)round((microtime(true) - $t0) * 1000);

        $items = [];
        foreach ($detectados as $d) {
            $nombre = trim((string)($d['nombre'] ?? ''));
            if ($nombre === '') continue;
            $gramos = (float)($d['cantidad_g'] ?? 0);
            if ($gramos <= 0) $gramos = 100;
            $gramos = min(2000, max(1, round($gramos)));

            $candidatos = $this->buscarAlimentos($db, $nombre, $uid);
            $items[] = [
                'detectado'  => $nombre,
                'cantidad_g' => $gramos,
                'confianza'  => (string)($d['confianza'] ?? 'media'),
                'candidatos' => $candidatos,           // el primero viene preseleccionado
                'alimento'   => $candidatos[0] ?? null, // null = no está en la base
            ];
        }

        $this->registrarUso($db, $uid, $items ? 'ok' : 'vacio', count($items), $t0, $ms);

        if (!$items) {
            sendError('No reconocí ningún alimento en la foto. Probá con más luz o desde más cerca.', 422);
        }

        sendSuccess([
            'items'      => $items,
            'usadas_hoy' => $usadas + 1,
            'limite'     => $limite,
        ], 'Foto analizada');
    }

    // ── Internas ─────────────────────────────────────────────

    private function hayClave(): bool {
        return defined('VISION_API_KEY') && trim((string)VISION_API_KEY) !== '';
    }

    private function modelo(): string {
        return defined('VISION_MODELO') && VISION_MODELO ? (string)VISION_MODELO : self::MODELO_DEFECTO;
    }

    /** Cuántas fotos puede mandar hoy esta persona. Ver la constante de arriba. */
    private function limiteDe(PDO $db, int $uid): int {
        try {
            $st = $db->prepare("SELECT plan, fotos_por_dia FROM usuarios WHERE id = ?");
            $st->execute([$uid]);
            $u = $st->fetch();
        } catch (Throwable $e) {
            // Migración 22 sin correr en este entorno: se comporta como antes.
            return self::LIMITE_DEFECTO;
        }
        if (!$u) return self::LIMITE_DEFECTO;

        if ($u['fotos_por_dia'] !== null && $u['fotos_por_dia'] !== '') {
            return max(0, (int)$u['fotos_por_dia']);
        }
        $plan = (string)($u['plan'] ?? 'libre');
        return self::LIMITE_POR_PLAN[$plan] ?? self::LIMITE_DEFECTO;
    }

    private function usadasHoy(PDO $db, int $uid): int {
        // Si la migración 15 todavía no se corrió en esta base, no contamos: 0.
        // Preferimos que la función ande sin límite antes que tirar un 500.
        try {
            $st = $db->prepare("SELECT COUNT(*) FROM reconocimientos_foto WHERE usuario_id = ? AND DATE(created_at) = CURDATE()");
            $st->execute([$uid]);
            return (int)$st->fetchColumn();
        } catch (Throwable $e) {
            return 0;
        }
    }

    private function registrarUso(PDO $db, int $uid, string $resultado, int $detectados, float $t0, ?int $ms = null): void {
        $ms = $ms ?? (int)round((microtime(true) - $t0) * 1000);
        try {
            $db->prepare("
                INSERT INTO reconocimientos_foto (usuario_id, proveedor, modelo, resultado, detectados, ms)
                VALUES (?, 'gemini', ?, ?, ?, ?)
            ")->execute([$uid, $this->modelo(), $resultado, $detectados, min(65535, $ms)]);
        } catch (Throwable $e) {
            // Si la migración 15 no se corrió todavía, no rompemos el reconocimiento.
        }
    }

    /** Valida el data URL y devuelve [mime, binario]. */
    private function leerImagen(string $dataUrl): array {
        if ($dataUrl === '') sendError('Falta la foto');

        if (!preg_match('#^data:(image/(jpeg|png|webp));base64,#i', $dataUrl, $m)) {
            sendError('Formato de imagen no soportado. Se aceptan JPG, PNG o WEBP.');
        }
        $mime = strtolower($m[1]);
        $b64  = substr($dataUrl, strlen($m[0]));
        $bin  = base64_decode($b64, true);

        if ($bin === false)                sendError('La foto llegó dañada');
        if (strlen($bin) > self::MAX_BYTES) sendError('La foto es demasiado grande', 413);

        // Que sea realmente una imagen y no otra cosa con el encabezado cambiado
        $info = @getimagesizefromstring($bin);
        if ($info === false) sendError('El archivo no es una imagen válida');

        return [$mime, $bin];
    }

    private function prompt(): string {
        return <<<TXT
Sos un asistente de nutrición. Mirá la foto e identificá los alimentos y bebidas que se ven.

Devolvé SOLO un array JSON, sin texto alrededor, con esta forma exacta:
[{"nombre":"...","cantidad_g":000,"confianza":"alta|media|baja"}]

Reglas:
- "nombre": el alimento en castellano rioplatense, genérico y en singular
  (por ejemplo "milanesa de carne", "arroz blanco cocido", "palta", "gaseosa cola").
  Sin marcas salvo que se lean claramente en el envase.
- Un objeto por alimento distinto. No agrupes un plato entero en un solo ítem:
  si hay milanesa con puré, son dos ítems.
- "cantidad_g": tu mejor estimación en gramos de lo que se ve en el plato
  (para líquidos, mililitros). Usá como referencia el tamaño del plato, los
  cubiertos o el vaso. Es una estimación, no pasa nada si no es exacta.
- "confianza": qué tan seguro estás de haber identificado bien ESE alimento.
- Ignorá lo que no se come: platos, cubiertos, servilletas, mesa, manos.
- Si en la foto no hay comida, devolvé exactamente: []
TXT;
    }

    /** Llama al modelo de visión. Devuelve el array crudo de detecciones. */
    private function consultarModelo(string $mime, string $binario): array {
        if (!function_exists('curl_init')) {
            throw new RuntimeException('el servidor no tiene cURL habilitado');
        }

        $url = 'https://generativelanguage.googleapis.com/v1beta/models/'
             . rawurlencode($this->modelo()) . ':generateContent';

        $payload = [
            'contents' => [[
                'parts' => [
                    ['text' => $this->prompt()],
                    ['inline_data' => ['mime_type' => $mime, 'data' => base64_encode($binario)]],
                ],
            ]],
            'generationConfig' => [
                'temperature'        => 0.1,
                'response_mime_type' => 'application/json',
            ],
        ];

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 45,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_HTTPHEADER     => [
                'Content-Type: application/json',
                'x-goog-api-key: ' . VISION_API_KEY,
            ],
            CURLOPT_POSTFIELDS     => json_encode($payload, JSON_UNESCAPED_UNICODE),
        ]);
        $resp   = curl_exec($ch);
        $estado = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $errCurl= curl_error($ch);
        curl_close($ch);

        if ($resp === false)  throw new RuntimeException('no se pudo contactar al servicio (' . $errCurl . ')');
        if ($estado === 429)  throw new RuntimeException('el servicio está al límite de uso, probá en un rato');
        if ($estado === 400 || $estado === 403) throw new RuntimeException('la clave del servicio no es válida o no tiene permiso');
        if ($estado === 404)  throw new RuntimeException('el modelo "' . $this->modelo() . '" no existe; revisá VISION_MODELO en secrets.php');
        if ($estado !== 200)  throw new RuntimeException('el servicio respondió ' . $estado);

        $json = json_decode($resp, true);
        $texto = $json['candidates'][0]['content']['parts'][0]['text'] ?? '';
        if ($texto === '') throw new RuntimeException('el servicio devolvió una respuesta vacía');

        return $this->parsearLista($texto);
    }

    /** El modelo debería devolver JSON limpio, pero no confiamos: lo rescatamos igual. */
    private function parsearLista(string $texto): array {
        $texto = trim($texto);
        $texto = preg_replace('/^```(?:json)?|```$/m', '', $texto); // por si viene en un bloque de código
        $datos = json_decode($texto, true);

        if (!is_array($datos)) {
            if (preg_match('/\[.*\]/s', $texto, $m)) $datos = json_decode($m[0], true);
        }
        if (!is_array($datos)) return [];
        if (isset($datos['alimentos']) && is_array($datos['alimentos'])) $datos = $datos['alimentos'];

        return array_values(array_filter($datos, 'is_array'));
    }

    /**
     * Cruza el nombre que devolvió el modelo contra la tabla de alimentos.
     * Los que el usuario ya come van primero: si el modelo ve "milanesa" y él
     * carga "Milanesa de carne" todas las semanas, esa es la que corresponde
     * ofrecer, no una cualquiera de las 536.
     */
    private function buscarAlimentos(PDO $db, string $nombre, int $uid): array {
        $campos = "a.id, a.nombre, a.marca, a.calorias, a.proteinas_g, a.carbohidratos_g,
                   a.grasas_g, a.gramos_por_unidad, a.nombre_unidad, a.categoria_id,
                   COALESCE(u.veces, 0) AS veces_usuario";

        // La colación de la base es *_ai_ci: LIKE ya ignora acentos y mayúsculas.
        $intentos = [$nombre];

        // "arroz blanco cocido" → probamos también "arroz blanco" y "arroz"
        $palabras = preg_split('/\s+/u', $nombre, -1, PREG_SPLIT_NO_EMPTY);
        $palabras = array_values(array_filter($palabras, fn($p) => mb_strlen($p) > 2 && !in_array(mb_strtolower($p), ['con','sin','del','los','las','una','uno','para'], true)));
        if (count($palabras) > 1) $intentos[] = $palabras[0] . ' ' . $palabras[1];
        if (count($palabras) > 0) $intentos[] = $palabras[0];

        $vistos = [];
        $salida = [];
        foreach ($intentos as $termino) {
            if (count($salida) >= 4) break;
            $st = $db->prepare("
                SELECT $campos
                FROM alimentos a
                LEFT JOIN (
                    SELECT ca.alimento_id, COUNT(*) AS veces
                    FROM comida_alimentos ca
                    JOIN comidas_del_dia cd  ON cd.id = ca.comida_id
                    JOIN registro_diario rd  ON rd.id = cd.registro_diario_id
                    WHERE rd.usuario_id = ?
                    GROUP BY ca.alimento_id
                ) u ON u.alimento_id = a.id
                WHERE a.publicado = 1 AND a.nombre LIKE ?
                ORDER BY veces_usuario DESC, CHAR_LENGTH(a.nombre) ASC, a.nombre ASC
                LIMIT 6
            ");
            $st->execute([$uid, '%' . $termino . '%']);
            foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $fila) {
                $id = (int)$fila['id'];
                if (isset($vistos[$id])) continue;
                $vistos[$id] = true;
                $salida[] = $fila;
                if (count($salida) >= 4) break;
            }
        }
        return $salida;
    }
}
