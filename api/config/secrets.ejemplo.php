<?php
// ============================================================
// NutriChat — plantilla de api/config/secrets.php
// ============================================================
// Este archivo SÍ va a Git (no tiene claves reales).
// Copialo como `secrets.php` (que NO va a Git) y completá los valores.

// ── Producción (Hostinger) ───────────────────────────────────
// define('ENV',        'production');
// define('DB_HOST',    'localhost');
// define('DB_NAME',    'u000000000_nutrichat');
// define('DB_USER',    'u000000000_nutrichat');
// define('DB_PASS',    'CLAVE_DE_LA_BASE');
// define('JWT_SECRET', 'CADENA_LARGA_Y_ALEATORIA');   // ej: php -r "echo bin2hex(random_bytes(32));"

// ── Opcional: reconocimiento de alimentos por foto ───────────
// La clave se saca en Google AI Studio (aistudio.google.com).
// OJO: en el plan gratuito Google usa lo que se le manda para entrenar
// sus modelos, incluidas las fotos de los usuarios. Para producción
// conviene el plan pago.
// Sin esta clave el botón de la cámara no aparece y la app anda igual.
// define('VISION_API_KEY', 'LA_CLAVE');
// define('VISION_MODELO',  'gemini-3.5-flash');
