-- Solo los administradores crean cuentas. Las que crean llevan una clave
-- inicial que la persona tiene que cambiar la primera vez que entra, y
-- pueden llevar un mensaje de bienvenida que la app muestra una vez.
ALTER TABLE usuarios ADD COLUMN cambiar_clave TINYINT(1) NOT NULL DEFAULT 0 AFTER activo;
ALTER TABLE usuarios ADD COLUMN bienvenida TEXT NULL AFTER cambiar_clave;
UPDATE roles SET descripcion = 'Crea usuarios y administra el catálogo' WHERE id = 1;
