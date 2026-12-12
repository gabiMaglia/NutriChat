<?php
// ============================================================
// NutriChat — cálculo de metas nutricionales
// ============================================================
// La misma calculadora que usa el perfil de ACTIVA2, pasada al servidor:
//   Mifflin-St Jeor (metabolismo basal) → × factor de actividad (gasto diario)
//   → ajuste según el objetivo → proteína y grasa por kilo, el resto en carbos
//   → agua ≈ 35 ml por kilo.
//
// En ACTIVA2 esto vivía solo en el navegador, y quien elegía su objetivo al
// registrarse quedaba sin metas (y con los 2800 kcal fijos de la pantalla).
// Acá el servidor completa las metas cada vez que tiene los datos.
// La copia para el navegador está en src/lib/metas.js: si se cambia una, se
// cambia la otra.

const FACTOR_ACTIVIDAD = [
    'sedentario'            => 1.2,
    'levemente_activo'      => 1.375,
    'moderadamente_activo'  => 1.55,
    'muy_activo'            => 1.725,
    'extremadamente_activo' => 1.9,
];

const OBJETIVO_AJUSTE = [
    'bajar_grasa'   => ['pct' => -0.18, 'prot' => 2.2, 'gras' => 0.9],
    'ganar_masa'    => ['pct' =>  0.12, 'prot' => 2.0, 'gras' => 1.0],
    'recomposicion' => ['pct' => -0.05, 'prot' => 2.2, 'gras' => 0.9],
    'mantenimiento' => ['pct' =>  0.0,  'prot' => 1.8, 'gras' => 1.0],
    'rendimiento'   => ['pct' =>  0.08, 'prot' => 1.8, 'gras' => 1.0],
    'salud_general' => ['pct' =>  0.0,  'prot' => 1.6, 'gras' => 1.0],
];

function edadDesde(?string $fechaNac): ?int {
    if (!$fechaNac) return null;
    try { $d = new DateTime($fechaNac); } catch (Throwable $e) { return null; }
    $edad = (new DateTime('today'))->diff($d)->y;
    return ($edad > 0 && $edad < 120) ? $edad : null;
}

/**
 * Devuelve null si faltan datos (peso, altura o fecha de nacimiento).
 * Si no, ['tmb','tdee','calorias_meta','proteinas_g','carbohidratos_g','grasas_g','agua_ml','multiplicador'].
 */
function calcularMetas(array $perfil, string $objetivo): ?array {
    $peso   = (float)($perfil['peso_kg'] ?? 0);
    $altura = (float)($perfil['altura_cm'] ?? 0);
    $edad   = edadDesde($perfil['fecha_nacimiento'] ?? null);
    if ($peso <= 0 || $altura <= 0 || !$edad) return null;

    $sexo = $perfil['sexo_biologico'] ?? 'masculino';
    $fa   = FACTOR_ACTIVIDAD[$perfil['nivel_actividad'] ?? ''] ?? 1.2;
    $aj   = OBJETIVO_AJUSTE[$objetivo] ?? OBJETIVO_AJUSTE['mantenimiento'];

    $tmb  = (int)round(10 * $peso + 6.25 * $altura - 5 * $edad + ($sexo === 'femenino' ? -161 : 5));
    $tdee = (int)round($tmb * $fa);
    $cal  = (int)(round($tdee * (1 + $aj['pct']) / 10) * 10);
    $prot = (int)round($peso * $aj['prot']);
    $gras = (int)round($peso * $aj['gras']);
    $carb = (int)round(max(0, $cal - $prot * 4 - $gras * 9) / 4);
    $agua = (int)(round($peso * 35 / 50) * 50);

    return [
        'tmb'             => $tmb,
        'tdee'            => $tdee,
        'multiplicador'   => $fa,
        'calorias_meta'   => $cal,
        'proteinas_g'     => $prot,
        'carbohidratos_g' => $carb,
        'grasas_g'        => $gras,
        'agua_ml'         => $agua,
    ];
}
