-- ============================================================
-- NutriChat — estructura de la base
-- ============================================================
-- Sale del esquema de ACTIVA2 (migración 00_BASE del 30/08/2026 + 15, 16 y 17),
-- quedándose solo con lo de nutrición: usuarios, perfil físico, objetivos,
-- catálogo de alimentos, registro diario de comidas, grupos y cámara.
--
-- Se corre UNA vez sobre una base vacía (phpMyAdmin → Importar).
-- Después va 02_alimentos.sql, que carga el catálogo.
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ── Usuarios ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS `roles` (
  `id`          tinyint(3) UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre`      varchar(30)  NOT NULL,
  `descripcion` varchar(150) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO `roles` (`id`, `nombre`, `descripcion`) VALUES
  (1, 'admin',   'Crea usuarios y administra el catálogo'),
  (3, 'usuario', 'Registra su alimentación');

CREATE TABLE IF NOT EXISTS `usuarios` (
  `id`            int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre`        varchar(100) NOT NULL,
  `email`         varchar(150) NOT NULL,
  `password_hash` varchar(255) DEFAULT NULL,
  `rol_id`        tinyint(3) UNSIGNED NOT NULL DEFAULT 3,
  `activo`        tinyint(1) NOT NULL DEFAULT 1,
  `cambiar_clave` tinyint(1) NOT NULL DEFAULT 0,               -- clave inicial puesta por un admin
  `bienvenida`    text DEFAULT NULL,                           -- mensaje del admin, se muestra una vez
  `plan`          varchar(20) NOT NULL DEFAULT 'libre',      -- libre | pago (límite de fotos)
  `fotos_por_dia` smallint(5) UNSIGNED DEFAULT NULL,          -- excepción por persona
  `ultimo_login`  datetime DEFAULT NULL,
  `created_at`    datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at`    datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  KEY `rol_id` (`rol_id`),
  CONSTRAINT `usuarios_rol` FOREIGN KEY (`rol_id`) REFERENCES `roles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `intentos_login` (
  `id`         int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `email`      varchar(190) NOT NULL,
  `ip`         varchar(45)  NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_email_fecha` (`email`,`created_at`),
  KEY `idx_ip_fecha`    (`ip`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- "Olvidé mi contraseña": el hash del enlace que se manda por mail
CREATE TABLE IF NOT EXISTS `password_resets` (
  `id`          int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id`  int(10) UNSIGNED NOT NULL,
  `token_hash`  char(64) NOT NULL,
  `expira_en`   datetime NOT NULL,
  `usado_en`    datetime DEFAULT NULL,
  `ip`          varchar(45) DEFAULT NULL,
  `created_at`  timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `token_hash` (`token_hash`),
  KEY `usuario_creado` (`usuario_id`,`created_at`),
  CONSTRAINT `password_resets_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Datos de la persona ─────────────────────────────────────

CREATE TABLE IF NOT EXISTS `perfiles_fisicos` (
  `id`                      int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id`              int(10) UNSIGNED NOT NULL,
  `sexo_biologico`          enum('masculino','femenino') NOT NULL DEFAULT 'masculino',
  `fecha_nacimiento`        date DEFAULT NULL,
  `altura_cm`               decimal(5,1) DEFAULT NULL,
  `peso_kg`                 decimal(5,2) DEFAULT NULL,
  `peso_objetivo_kg`        decimal(5,2) DEFAULT NULL,
  `grasa_corporal_pct`      decimal(4,1) DEFAULT NULL,
  `cintura_cm`              decimal(5,1) DEFAULT NULL,
  `cadera_cm`               decimal(5,1) DEFAULT NULL,
  `tmb_kcal`                decimal(8,2) DEFAULT NULL,
  `nivel_actividad`         enum('sedentario','levemente_activo','moderadamente_activo','muy_activo','extremadamente_activo') DEFAULT NULL,
  `multiplicador_actividad` decimal(4,3) DEFAULT NULL,
  `updated_at`              datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `usuario_id` (`usuario_id`),
  CONSTRAINT `perfiles_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Un peso por día. En ACTIVA2 la clave era solo un índice y el
-- "ON DUPLICATE KEY" del código nunca pisaba: acá es UNIQUE.
CREATE TABLE IF NOT EXISTS `historial_medidas` (
  `id`         int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id` int(10) UNSIGNED NOT NULL,
  `peso_kg`    decimal(5,2) DEFAULT NULL,
  `grasa_pct`  decimal(4,1) DEFAULT NULL,
  `notas`      text DEFAULT NULL,
  `fecha`      date NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_usuario_fecha` (`usuario_id`,`fecha`),
  CONSTRAINT `medidas_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `objetivos_usuario` (
  `id`              int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id`      int(10) UNSIGNED NOT NULL,
  `tipo`            enum('bajar_grasa','ganar_masa','mantenimiento','recomposicion','rendimiento','salud_general') NOT NULL,
  `activo`          tinyint(1) NOT NULL DEFAULT 1,
  `fecha_inicio`    date NOT NULL,
  `fecha_fin`       date DEFAULT NULL,
  `calorias_meta`   int(10) UNSIGNED DEFAULT NULL,
  `proteinas_g`     smallint(5) UNSIGNED DEFAULT NULL,
  `carbohidratos_g` smallint(5) UNSIGNED DEFAULT NULL,
  `grasas_g`        smallint(5) UNSIGNED DEFAULT NULL,
  `fibra_g`         smallint(5) UNSIGNED DEFAULT NULL,
  `agua_ml`         smallint(5) UNSIGNED DEFAULT NULL,
  `ajuste_calorico` smallint(6) DEFAULT 0,
  `created_at`      datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `usuario_id` (`usuario_id`),
  CONSTRAINT `objetivos_usuario_fk` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Catálogo de alimentos (valores por 100 g) ───────────────

CREATE TABLE IF NOT EXISTS `categorias_alimento` (
  `id`     tinyint(3) UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre` varchar(60) NOT NULL,
  `icono`  varchar(10) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `alimentos` (
  `id`                 int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `nombre`             varchar(150) NOT NULL,
  `marca`              varchar(100) DEFAULT NULL,
  `categoria_id`       tinyint(3) UNSIGNED NOT NULL,
  `tipo_procesamiento` enum('natural','procesado','ultraprocesado','alcohol','fast_food','snack_salado','snack_dulce','energetica','hidratacion','suplemento') DEFAULT 'procesado',
  `coccion`            varchar(20) DEFAULT NULL,
  `gramos_por_unidad`  decimal(7,2) DEFAULT NULL,
  `nombre_unidad`      varchar(30) DEFAULT NULL,
  `calorias`           decimal(7,2) NOT NULL,
  `proteinas_g`        decimal(6,2) NOT NULL DEFAULT 0.00,
  `carbohidratos_g`    decimal(6,2) NOT NULL DEFAULT 0.00,
  `azucares_g`         decimal(6,2) DEFAULT 0.00,
  `grasas_g`           decimal(6,2) NOT NULL DEFAULT 0.00,
  `grasas_sat_g`       decimal(6,2) DEFAULT 0.00,
  `grasas_trans_g`     decimal(7,2) DEFAULT NULL,
  `grasas_mono_g`      decimal(7,2) DEFAULT NULL,
  `grasas_poli_g`      decimal(7,2) DEFAULT NULL,
  `colesterol_mg`      decimal(9,2) DEFAULT NULL,
  `fibra_g`            decimal(6,2) DEFAULT 0.00,
  `alcohol_g`          decimal(6,2) DEFAULT 0.00,
  `agua_g`             decimal(7,2) DEFAULT NULL,
  `sodio_mg`           decimal(7,2) DEFAULT 0.00,
  `potasio_mg`         decimal(7,2) DEFAULT 0.00,
  `calcio_mg`          decimal(7,2) DEFAULT 0.00,
  `hierro_mg`          decimal(6,2) DEFAULT 0.00,
  `magnesio_mg`        decimal(7,2) DEFAULT 0.00,
  `zinc_mg`            decimal(6,2) DEFAULT 0.00,
  `fosforo_mg`         decimal(7,2) DEFAULT 0.00,
  `vit_a_ug`           decimal(7,2) DEFAULT 0.00,
  `vit_b1_mg`          decimal(6,3) DEFAULT 0.000,
  `vit_b2_mg`          decimal(6,3) DEFAULT 0.000,
  `vit_b3_mg`          decimal(6,2) DEFAULT 0.00,
  `vit_b6_mg`          decimal(6,3) DEFAULT 0.000,
  `vit_b9_ug`          decimal(7,2) DEFAULT 0.00,
  `vit_b12_ug`         decimal(6,3) DEFAULT 0.000,
  `vit_c_mg`           decimal(6,2) DEFAULT 0.00,
  `vit_d_ug`           decimal(6,2) DEFAULT 0.00,
  `vit_e_mg`           decimal(6,2) DEFAULT 0.00,
  `vit_k_ug`           decimal(7,2) DEFAULT 0.00,
  `publicado`          tinyint(1) NOT NULL DEFAULT 1,     -- 0 = solo lo ve quien lo creó
  `revisado`           tinyint(1) NOT NULL DEFAULT 1,     -- 1 = el admin ya lo aprobó o rechazó
  `creado_por`         int(10) UNSIGNED DEFAULT NULL,
  `created_at`         datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at`         datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_categoria` (`categoria_id`),
  KEY `idx_publicado` (`publicado`),
  KEY `idx_nombre` (`nombre`),
  KEY `creado_por` (`creado_por`),
  CONSTRAINT `alimentos_categoria` FOREIGN KEY (`categoria_id`) REFERENCES `categorias_alimento` (`id`),
  CONSTRAINT `alimentos_creador` FOREIGN KEY (`creado_por`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Registro diario ─────────────────────────────────────────

CREATE TABLE IF NOT EXISTS `registro_diario` (
  `id`         int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id` int(10) UNSIGNED NOT NULL,
  `fecha`      date NOT NULL,
  `agua_ml`    smallint(5) UNSIGNED DEFAULT 0,
  `notas`      text DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_usuario_fecha` (`usuario_id`,`fecha`),
  CONSTRAINT `registro_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `comidas_del_dia` (
  `id`                 int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `registro_diario_id` int(10) UNSIGNED NOT NULL,
  `tipo`               enum('desayuno','almuerzo','merienda','cena','snack','pre_entreno','post_entreno','permitidos') NOT NULL,
  `hora`               time DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `registro_diario_id` (`registro_diario_id`),
  CONSTRAINT `comidas_registro` FOREIGN KEY (`registro_diario_id`) REFERENCES `registro_diario` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Grupos (combos): comidas que la persona repite y carga de un toque.
CREATE TABLE IF NOT EXISTS `combos_favoritos` (
  `id`          int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id`  int(10) UNSIGNED NOT NULL,
  `nombre`      varchar(150) NOT NULL,
  `tipo_comida` enum('desayuno','almuerzo','merienda','cena','snack','pre_entreno','post_entreno','permitidos') DEFAULT NULL,
  `created_at`  datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `usuario_id` (`usuario_id`),
  CONSTRAINT `combos_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `combo_alimentos` (
  `combo_id`    int(10) UNSIGNED NOT NULL,
  `alimento_id` int(10) UNSIGNED NOT NULL,
  `cantidad_g`  decimal(7,1) NOT NULL,
  PRIMARY KEY (`combo_id`,`alimento_id`),
  KEY `alimento_id` (`alimento_id`),
  CONSTRAINT `combo_alimentos_combo` FOREIGN KEY (`combo_id`) REFERENCES `combos_favoritos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `combo_alimentos_alimento` FOREIGN KEY (`alimento_id`) REFERENCES `alimentos` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `comida_alimentos` (
  `id`          int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `comida_id`   int(10) UNSIGNED NOT NULL,
  `alimento_id` int(10) UNSIGNED NOT NULL,
  `cantidad_g`  decimal(7,1) NOT NULL,
  `combo_id`    int(10) UNSIGNED DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `comida_id` (`comida_id`),
  KEY `alimento_id` (`alimento_id`),
  KEY `idx_combo_id` (`combo_id`),
  CONSTRAINT `comida_alimentos_comida` FOREIGN KEY (`comida_id`) REFERENCES `comidas_del_dia` (`id`) ON DELETE CASCADE,
  CONSTRAINT `comida_alimentos_alimento` FOREIGN KEY (`alimento_id`) REFERENCES `alimentos` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Cámara: cada foto analizada (para el límite diario) ─────

CREATE TABLE IF NOT EXISTS `reconocimientos_foto` (
  `id`         int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `usuario_id` int(10) UNSIGNED NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `proveedor`  varchar(30) DEFAULT NULL,
  `modelo`     varchar(60) DEFAULT NULL,
  `resultado`  varchar(20) NOT NULL DEFAULT 'ok',
  `detectados` tinyint(3) UNSIGNED NOT NULL DEFAULT 0,
  `ms`         smallint(5) UNSIGNED DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_usuario_fecha` (`usuario_id`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;
