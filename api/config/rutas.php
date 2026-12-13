<?php
// ============================================================
// Dónde vive la configuración del servidor (como en Victory Club)
// ============================================================
// El asistente (instalar.php) la guarda en nutrichat-config.php AFUERA de la
// parte pública del sitio, así las actualizaciones desde GitHub nunca la
// pisan y nadie la puede bajar. Si no puede escribir afuera, usa
// api/config/secrets.php (que tampoco se versiona).

/** Carpeta del sitio (donde está instalar.php). */
function nutrichat_carpeta_sitio(): string {
    return dirname(__DIR__, 2);
}

/** Lugares posibles de la configuración, en orden de preferencia. */
function nutrichat_rutas_config(): array {
    $sitio = nutrichat_carpeta_sitio();
    // Subiendo desde el sitio: la carpeta que contiene a public_html (fuera de la web).
    $afuera = dirname($sitio);
    for ($d = $sitio; dirname($d) !== $d; $d = dirname($d)) {
        if (basename($d) === 'public_html') { $afuera = dirname($d); break; }
    }
    return [$afuera . '/nutrichat-config.php', __DIR__ . '/secrets.php'];
}

/** La configuración que existe, o null si todavía no se instaló. */
function nutrichat_config_actual(): ?string {
    foreach (nutrichat_rutas_config() as $r) if (is_file($r)) return $r;
    return null;
}
