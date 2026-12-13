-- Alimentos que carga la gente: el admin los aprueba (pasan a ser de todos)
-- o los rechaza (quedan privados de quien los cargó). "revisado" evita que
-- un alimento rechazado siga apareciendo como pendiente.
ALTER TABLE alimentos ADD COLUMN revisado TINYINT(1) NOT NULL DEFAULT 1 AFTER publicado;
UPDATE alimentos SET revisado = 0 WHERE publicado = 0;
