<?php
// =========================================================
// Actualizaciones automáticas de la base (migraciones)
// Copiado de Victory Club. Cada cambio de base es un archivo numerado en db/migraciones/ (001_algo.sql…).
// - La tabla `migraciones` registra cuáles ya se aplicaron.
// - En cada pedido a la API se aplican solas las que falten, en orden.
//   Si no falta ninguna cuesta una sola consulta.
// - Si una falla: se frenan las siguientes y el error queda guardado en la tabla (y en GET /api/).
//   No se reintenta en cada página: se vuelve a probar cuando cambia el archivo
//   (es decir, cuando se publica una versión corregida).
// =========================================================

const MIGRACIONES_DIR = __DIR__ . '/../../db/migraciones';

/** Archivos de migración en orden (solo nombres). */
function migraciones_archivos(): array {
    $f = array_map('basename', glob(MIGRACIONES_DIR . '/*.sql') ?: []);
    sort($f, SORT_STRING);
    return $f;
}

/** Separa un archivo .sql en sentencias (sin comentarios de línea). */
function sql_sentencias(string $sql): array {
    $sql = preg_replace('/^\s*--.*$/m', '', $sql);
    return array_values(array_filter(array_map('trim', explode(";\n", str_replace("\r\n", "\n", $sql . "\n")))));
}

function migraciones_crear_tabla(PDO $pdo): void {
    $pdo->exec("CREATE TABLE IF NOT EXISTS migraciones (
        archivo VARCHAR(120) NOT NULL PRIMARY KEY,
        aplicada_en DATETIME NULL,
        error TEXT NULL,
        firma CHAR(40) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

/** Estado de la tabla: [archivo => fila]. Crea la tabla si todavía no existe. */
function migraciones_estado(PDO $pdo): array {
    try {
        $filas = $pdo->query("SELECT archivo, aplicada_en, error, firma FROM migraciones")->fetchAll(PDO::FETCH_ASSOC);
    } catch (PDOException $ex) {
        if (($ex->errorInfo[1] ?? 0) != 1146) throw $ex;   // 1146 = la tabla no existe
        migraciones_crear_tabla($pdo);
        $filas = [];
    }
    return array_column($filas, null, 'archivo');
}

/** Marca todas las migraciones existentes como aplicadas (instalación nueva: instalacion.sql ya trae todo). */
function migraciones_marcar_todas(PDO $pdo): void {
    migraciones_crear_tabla($pdo);
    $st = $pdo->prepare("INSERT IGNORE INTO migraciones (archivo, aplicada_en) VALUES (?, NOW())");
    foreach (migraciones_archivos() as $f) $st->execute([$f]);
}

/** Error de la última actualización que falló (para el aviso a dueños), o null. */
function migraciones_error(?string $nuevo = null, bool $set = false): ?string {
    static $error = null;
    if ($set) $error = $nuevo;
    return $error;
}

/** Aplica las migraciones pendientes. Nunca corta la página: los errores quedan guardados. */
function migraciones_aplicar(PDO $pdo): void {
    $archivos = migraciones_archivos();
    $estado = migraciones_estado($pdo);
    $pendientes = array_values(array_filter($archivos, fn($f) => empty($estado[$f]['aplicada_en'])));
    if (!$pendientes) return;   // lo normal: nada que hacer

    // Si la primera pendiente ya falló con este mismo contenido, no se reintenta: solo se avisa
    $primera = $pendientes[0];
    if (!empty($estado[$primera]['error']) && $estado[$primera]['firma'] === sha1_file(MIGRACIONES_DIR . "/$primera")) {
        migraciones_error("$primera: {$estado[$primera]['error']}", true);
        return;
    }

    // Un solo pedido aplica a la vez (el candado es por base, el servidor puede ser compartido)
    $candado = substr('nc_migraciones_' . DB_NAME, 0, 64);
    if (!(int)$pdo->query("SELECT GET_LOCK(" . $pdo->quote($candado) . ", 10)")->fetchColumn()) return;
    try {
        $estado = migraciones_estado($pdo);   // otro pedido pudo haberlas aplicado mientras esperábamos
        foreach ($archivos as $f) {
            if (!empty($estado[$f]['aplicada_en'])) continue;
            $ruta = MIGRACIONES_DIR . "/$f";
            $firma = sha1_file($ruta);
            try {
                foreach (sql_sentencias(file_get_contents($ruta)) as $s) $pdo->exec($s);
            } catch (PDOException $ex) {
                $msg = $ex->errorInfo[2] ?? $ex->getMessage();
                $pdo->prepare("INSERT INTO migraciones (archivo, aplicada_en, error, firma) VALUES (?, NULL, ?, ?)
                               ON DUPLICATE KEY UPDATE aplicada_en = NULL, error = VALUES(error), firma = VALUES(firma)")
                    ->execute([$f, $msg, $firma]);
                migraciones_error("$f: $msg", true);
                return;   // no seguir con las siguientes
            }
            $pdo->prepare("INSERT INTO migraciones (archivo, aplicada_en) VALUES (?, NOW())
                           ON DUPLICATE KEY UPDATE aplicada_en = NOW(), error = NULL, firma = NULL")
                ->execute([$f]);
        }
    } finally {
        $pdo->query("SELECT RELEASE_LOCK(" . $pdo->quote($candado) . ")");
    }
}
