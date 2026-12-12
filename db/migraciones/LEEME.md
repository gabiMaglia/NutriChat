# Migraciones (la base se actualiza sola)

Igual que en Victory Club. Cada cambio de base va en un archivo nuevo acá, con número de 3 cifras y un nombre corto:
`001_algo.sql`, `002_otra_cosa.sql`, …

- Se aplican solas, en orden, en el primer pedido a la API después de publicar. No hace falta entrar a phpMyAdmin.
- La tabla `migraciones` registra cuáles ya se aplicaron. Nunca cambies un archivo ya publicado: hacé uno nuevo.
- El mismo cambio va **también** en `db/01_estructura.sql`, que siempre tiene el esquema completo
  (en una instalación nueva, las migraciones existentes se marcan como aplicadas).
- Las que cargan **datos** (cuentas iniciales y similares, no cambios de tablas) terminan en `_datos.sql`:
  en una instalación nueva el asistente también las corre. Escribilas para que se puedan repetir
  sin romper nada (`INSERT IGNORE`).
- Las sentencias se separan con `;` al final de la línea. Comentarios con `--`.
- Si una falla, no se aplican las siguientes y el error queda guardado en la tabla `migraciones`
  (`GET /api/` muestra `base_al_dia: false`). Se vuelve a intentar cuando se publica el archivo corregido.
