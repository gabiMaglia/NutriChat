# NutriChat

App de nutrición: registrás lo que comés, ves tus calorías y macros del día contra tus metas, y un resumen de la semana o del mes con consejos. Se instala en el celular como una app (PWA).

Sale del sistema de nutrición de **ACTIVA2**: el mismo registro de comidas, la misma calculadora de metas, el mismo catálogo de alimentos y el mismo resumen, separados de la parte de gimnasio y armados como app propia.

---

## 💬 Mensajes

> **Para Gaby, de Jehiel:** ¡Hola Gaby! Te mando un saludo grande 👋. Retomamos NutriChat con otra idea: ahora es la app de nutrición, armada con lo que ya teníamos andando en ACTIVA2 pero en React, como lo venías haciendo vos. Cuando lo veas, activá de nuevo y seguimos. Podemos dejarnos mensajes acá abajo. =)

> **De Jehiel, otra más:** ya está andando en https://nutrichat.harmonyloopart.com y tenés usuario de admin (`gaby@harmonyloopart.com`). La clave te la paso por WhatsApp; al entrar te pide cambiarla y te espera un mensaje con dónde está todo.

_(Para contestar, agregá tu mensaje debajo de este y hacé commit.)_

---

## Tecnología

| Parte | Con qué |
|---|---|
| Pantallas | React 18 + Vite + React Router |
| Instalable | `vite-plugin-pwa` (manifest + service worker) |
| API | PHP 8 sin frameworks (`api/`), sesiones con JWT |
| Base | MySQL / MariaDB (`db/`) |
| Foto de comida (opcional) | Gemini, igual que en ACTIVA2 |

## Qué hace

- **Alta en pasos**: cuenta → datos (sexo, nacimiento, altura, peso) → actividad → objetivo → metas calculadas (Mifflin-St Jeor × actividad ± ajuste por objetivo).
- **Hoy**: calorías y macros consumidos contra la meta, patrón del día (balanceado, low carb, keto…), agua, y las comidas del día (desayuno, almuerzo, merienda, cena; se pueden sumar pre/post-entreno y permitidos).
- **Buscador de alimentos**: 558 alimentos argentinos con macros y micronutrientes. Muestra lo que más cargás en esa comida, con la cantidad que usás siempre. Cantidades en gramos o en unidades (1 huevo, 1 rodaja…). Se arma un plato con varios alimentos y se guarda junto. Si un alimento no está, lo cargás vos (queda privado hasta que el admin lo aprueba).
- **Grupos**: cuando repetís la misma comida 3 veces, la app ofrece guardarla y después la cargás de un toque.
- **Resumen** de 7 días o del mes: promedio, días en meta, gráfico, distribución de macros, conclusión con recomendaciones y calidad (ultraprocesados, grasas saturadas, azúcar, fibra, sodio).
- **Perfil**: datos, objetivo, metas automáticas o a mano, historial de peso, cambiar la clave, instalar la app.
- **Usuarios** (solo admins): no hay registro público. Los admins crean cada cuenta con una clave inicial (la app la genera y arma el mensaje para mandarla), que la persona cambia al entrar; pueden dejarle un mensaje de bienvenida, hacer o quitar admins, darle una clave nueva y desactivar cuentas.
- **Foto del plato** (si se configura la clave de Gemini): detecta los alimentos y los pone en el plato para corregir.

## Estructura

```
.htaccess           en el servidor: sirve publicar/, /api e instalar.php; esconde el resto
instalar.php         asistente: instala o reconecta (guarda la config afuera del sitio)
publicar/            la app compilada (npm run build), lista para servir
api/                 API en PHP
  index.php          todas las rutas
  config/            database.php, rutas.php (dónde está la config), secrets.ejemplo.php
  controllers/       Auth, Perfil, Alimentos, Nutricion (registro, resumen, grupos), Vision
  helpers/           metas.php (igual a src/lib/metas.js), migraciones.php (base al día sola)
db/
  01_estructura.sql  tablas (esquema completo)
  02_alimentos.sql   catálogo inicial
  migraciones/       cambios de base numerados: se aplican solos al publicar
src/
  pages/             Login, Registro, Hoy, Resumen, Grupos, Perfil
  components/        Buscador, NuevoAlimento, Layout, ui
  lib/               api.js (cliente de la API), metas.js, nutricion.js, fechas.js
public/              íconos, mármol y banners de comidas
```

## Correrlo en tu compu

Hace falta Node 18+, PHP 8.1+ y MySQL o MariaDB (Laragon o XAMPP traen PHP y MySQL).

1. Crear la base `nutrichat` (utf8mb4) e importar, en orden, `db/01_estructura.sql` y `db/02_alimentos.sql`.
2. Si tu MySQL no es `root` sin contraseña en 127.0.0.1, copiá `api/config/secrets.ejemplo.php` como `api/config/secrets.php` y poné tus datos.
3. En una terminal, la API:
   ```bash
   npm run api
   ```
4. En otra terminal, la app:
   ```bash
   npm install
   npm run dev
   ```
5. Abrir http://localhost:5173 y crear una cuenta.

Vite manda todo lo que empieza con `/api` al PHP del paso 3.

## Publicarlo en Hostinger (conectado a GitHub, como Victory Club)

Hostinger baja el repo de GitHub y se actualiza solo con cada cambio. La app ya compilada viaja en `publicar/`, así que en el servidor no hay que compilar nada.

1. **Subdominio**: en hPanel → Dominios → Subdominios, crear `nutrichat`. Activar su SSL (hPanel → Seguridad → SSL): la app instalable necesita HTTPS.
2. **Vaciar la carpeta** del subdominio (por ejemplo `public_html/nutrichat`) en el Administrador de archivos: Hostinger pide que esté vacía para conectar el repo.
3. **Conectar GitHub**: en hPanel → Avanzado → **Git**:
   - Repositorio: el sitio se publica desde la copia privada de Jehiel, `jehiel1311/nutrichat` (privado, rama `main`), que Hostinger muestra en la lista al conectar su cuenta de GitHub. Los cambios se suben a ese repo y también a este.
   - Directorio: vacío, así va directo al `public_html` del subdominio.
   - Crear, y después **Implementación automática** → copiar la URL del webhook y pegarla en GitHub (repo → Settings → Webhooks → Add webhook). Desde ahí cada cambio se publica solo. Sin webhook, se actualiza con el botón **Implementar** de hPanel.
4. **Base de datos**: en hPanel → Bases de datos → MySQL, crear una base y un usuario. No hay que importar nada.
5. **Instalar**: abrir `https://nutrichat.tudominio.com`. Aparece el asistente: completar los datos de la base y tu usuario (queda como administrador) y tocar **Instalar**. Crea las tablas, carga los 558 alimentos y guarda la configuración en `nutrichat-config.php`, una carpeta más arriba de `public_html` (afuera del sitio, así las actualizaciones no la pisan).
6. Entrar. En Android aparece "Instalar"; en iPhone: Compartir → "Agregar a inicio".

**La base se actualiza sola**: los cambios de base van como archivos numerados en `db/migraciones/` y se aplican en el primer pedido después de publicar (ver `db/migraciones/LEEME.md`). Nunca se reimporta la base.

**Si aparece de nuevo el asistente**: se perdió `nutrichat-config.php` pero los datos siguen en la base. Completar solo los datos de la base y tocar *Instalar o reconectar*. Para reinstalar de cero: borrar ese archivo y usar una base vacía.

**Al programar**: después de tocar `src/`, correr `npm run build` y subir también los cambios de `publicar/`; si no, el sitio sigue mostrando la versión anterior.

Para hacerte admin (aprobar alimentos que cargan los usuarios): en phpMyAdmin, `UPDATE usuarios SET rol_id = 1 WHERE email = 'tu@mail';`

## API

Respuestas: `{ success, message, data }`. Todo menos `/auth/login` lleva `Authorization: Bearer <token>`.

| Método y ruta | Qué hace |
|---|---|
| `POST /auth/login` | entra (con freno a intentos fallidos) |
| `GET/PUT /perfil` · `GET /perfil/peso` | datos, objetivo y metas · historial de peso |
| `PUT /perfil/clave` · `PUT /perfil/bienvenida` | cambiar la clave · marcar leída la bienvenida |
| `GET/POST /admin/usuarios` · `PUT /admin/usuarios/{id}` | (admins) lista y alta de cuentas · admin, activa, clave nueva |
| `GET /alimentos?q=` · `GET /alimentos/{id}` · `POST /alimentos` | buscar · ver · cargar uno propio |
| `GET /categorias` | categorías del catálogo |
| `GET /registro?fecha=` · `POST /registro` | el día · sumar comida o agua |
| `DELETE /registro/{id}/alimentos/{fila}` · `/combos/{id}` | quitar un alimento o un grupo del día |
| `GET/POST /combos` · `DELETE /combos/{id}` | grupos |
| `GET /nutricion/resumen?periodo=semana\|mes` | resumen del período |
| `GET /nutricion/frecuentes?tipo=` · `POST /nutricion/sugerir-grupo` | lo más cargado · ¿ofrecer grupo? |
| `GET /nutricion/reconocer/estado` · `POST /nutricion/reconocer` | foto del plato |

## Qué cambió respecto de ACTIVA2

- Sin modo profesional/cliente, rutinas, cardio ni fotos de progreso: cada persona maneja solo lo suyo.
- Las metas se calculan en el servidor al registrarse o al cambiar de objetivo. En ACTIVA2 quien elegía objetivo al registrarse quedaba sin metas, con 2800 kcal fijos.
- Guardar una comida valida los alimentos y lo hace todo junto: antes un dato malo dejaba la comida guardada a medias.
- Cargar una comida ya no pone el agua del día en 0.
- El peso del día se guarda una sola vez (faltaba la clave única).
- La búsqueda muestra primero lo que empieza con lo que escribiste.

## Pendiente / ideas

- **El "Chat" de NutriChat**: un asistente que conteste con tus datos ("¿qué ceno para llegar a la proteína?"). Iría por la API en PHP, como la foto.
- Olvidé mi contraseña (necesita configurar mail) y entrar con Google.
- Pantalla de admin para aprobar los alimentos que cargan los usuarios (la API ya lo tiene).
- Traer el catálogo exacto de producción de ACTIVA2: exportar `categorias_alimento` y `alimentos` desde phpMyAdmin y usar ese archivo en lugar de `db/02_alimentos.sql`.
