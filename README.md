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
- **Hoy**: calorías y macros consumidos contra la meta, patrón del día (balanceado, low carb, keto…), una recomendación según lo que falta ("te faltan 30 g de proteína", "te pasaste 200 kcal"), agua, y las comidas del día. Cada persona elige qué comidas ve (desayuno, almuerzo, merienda, cena, pre/post-entreno, permitidos).
- **Buscador de alimentos**: 602 alimentos argentinos (el catálogo de ACTIVA2) con macros y micronutrientes, para buscar o recorrer por categoría. Cada uno tiene su ficha completa con vitaminas y minerales. Muestra lo que más cargás en esa comida, con la cantidad que usás siempre. Cantidades en gramos, en unidades (1 huevo, 1 rodaja…), con medidas caseras (cucharada, taza), con la mano (puño, palma) o tocando el plato dividido en 6. Se arma un plato con varios alimentos y se guarda junto. Si un alimento no está, lo cargás vos (queda privado hasta que el admin lo aprueba).
- **Grupos**: comidas de siempre que se cargan de un toque. Se arman y editan a mano (nombre, comida, alimentos y cantidades), o la app ofrece guardarlas cuando repetís la misma comida 3 veces (si decís que no, no vuelve a preguntar por esa combinación).
- **Olvidé mi clave**: desde la pantalla de entrada se pide un enlace por mail para elegir una clave nueva. Vence en una hora, sirve una sola vez y hay un tope de pedidos por hora.
- **Historial** de los últimos 30 días: cada día con su total y lo que se comió en cada comida.
- **Resumen** de 7 días o del mes: promedio, días en meta, gráfico, distribución de macros, conclusión con recomendaciones y calidad (ultraprocesados, grasas saturadas, azúcar, fibra, sodio).
- **Perfil**: datos, objetivo, metas automáticas o a mano, historial de peso, cambiar la clave, instalar la app.
- **Usuarios** (solo admins): no hay registro público. Los admins crean cada cuenta con una clave inicial (la app la genera y arma el mensaje para mandarla), que la persona cambia al entrar; pueden dejarle un mensaje de bienvenida, hacer o quitar admins, darle una clave nueva y desactivar cuentas.
- **Foto del plato** (si se configura la clave de Gemini): detecta los alimentos y los pone en el plato; de cada uno se puede elegir entre las opciones parecidas de la base y corregir los gramos. Muestra cuántas fotos quedan en el día (5 por persona; el admin puede cambiar el cupo de cada uno).
- **Catálogo** (solo admins): aprobar o rechazar los alimentos que carga la gente, y corregir o borrar cualquier alimento.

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
   - Repositorio: el sitio se publica desde la copia privada de Jehiel, `jehiel1311/nutrichat` (privado, rama `main`), que Hostinger muestra en la lista al conectar su cuenta de GitHub. Desde diciembre de 2026 se trabaja solo en ese repo; este queda como el original.
   - Directorio: vacío, así va directo al `public_html` del subdominio.
   - Crear, y después **Implementación automática** → copiar la URL del webhook y pegarla en GitHub (repo → Settings → Webhooks → Add webhook). Desde ahí cada cambio se publica solo. Sin webhook, se actualiza con el botón **Implementar** de hPanel.
4. **Base de datos**: en hPanel → Bases de datos → MySQL, crear una base y un usuario. No hay que importar nada.
5. **Instalar**: abrir `https://nutrichat.tudominio.com`. Aparece el asistente: completar los datos de la base y tu usuario (queda como administrador) y tocar **Instalar**. Crea las tablas, carga los alimentos y guarda la configuración en `nutrichat-config.php`, una carpeta más arriba de `public_html` (afuera del sitio, así las actualizaciones no la pisan).
6. Entrar. En Android aparece "Instalar"; en iPhone: Compartir → "Agregar a inicio".

**Foto del plato**: en el Administrador de archivos, en la carpeta que tiene `public_html` del subdominio, abrir `nutrichat-config.php`, buscar la línea `// define('VISION_API_KEY', 'LA_CLAVE');`, sacarle las `//` del principio y poner la clave de Google AI Studio (puede ser la misma de ACTIVA2, que está en su `api/config/secrets.php`). Guardar: el botón de la cámara aparece solo.

**Mail para "Olvidé mi clave"**: en hPanel → Correos, crear una casilla (por ejemplo `nutrichat@tudominio.com`). Después, en `nutrichat-config.php`, agregar:

```php
define('SMTP_USER', 'nutrichat@tudominio.com');
define('SMTP_PASS', 'LA_CLAVE_DE_LA_CASILLA');
// Opcionales: SMTP_HOST (smtp.hostinger.com), SMTP_PORT (465), SMTP_FROM
```

Sin esto se usa el envío común del servidor, que anda pero suele caer en spam.

**La base se actualiza sola**: los cambios de base van como archivos numerados en `db/migraciones/` y se aplican en el primer pedido después de publicar (ver `db/migraciones/LEEME.md`). Nunca se reimporta la base.

**Si aparece de nuevo el asistente**: se perdió `nutrichat-config.php` pero los datos siguen en la base. Completar solo los datos de la base y tocar *Instalar o reconectar*. Para reinstalar de cero: borrar ese archivo y usar una base vacía.

**Al programar**: después de tocar `src/`, correr `npm run build` y subir también los cambios de `publicar/`; si no, el sitio sigue mostrando la versión anterior.


## API

Respuestas: `{ success, message, data }`. Todo menos `/auth/*` lleva `Authorization: Bearer <token>`.

| Método y ruta | Qué hace |
|---|---|
| `POST /auth/login` | entra (con freno a intentos fallidos) |
| `POST /auth/olvide` · `POST /auth/restablecer` | pedir el enlace por mail · poner la clave nueva con el enlace |
| `GET/PUT /perfil` · `GET /perfil/peso` | datos, objetivo y metas · historial de peso |
| `PUT /perfil/clave` · `PUT /perfil/bienvenida` | cambiar la clave · marcar leída la bienvenida |
| `GET/POST /admin/usuarios` · `PUT /admin/usuarios/{id}` | (admins) lista y alta de cuentas · admin, activa, clave nueva |
| `GET /alimentos?q=&categoria_id=` · `GET /alimentos/{id}` · `POST /alimentos` | buscar · ficha · cargar uno propio |
| `PUT/DELETE /alimentos/{id}` | corregir o borrar (admin, o quien lo cargó) |
| `GET /alimentos/pendientes` · `POST /alimentos/{id}/aprobar\|rechazar` | (admins) revisar lo que carga la gente |
| `GET /categorias` | categorías del catálogo |
| `GET /registro?fecha=` · `POST /registro` | el día · sumar comida o agua |
| `DELETE /registro/{id}/alimentos/{fila}` · `/combos/{id}` | quitar un alimento o un grupo del día |
| `GET/POST /combos` · `GET/PUT/DELETE /combos/{id}` | grupos |
| `GET /nutricion/resumen?periodo=semana\|mes` | resumen del período |
| `GET /nutricion/historial?dias=30` | historial día por día |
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

- **A revisar: con qué IA reconocer la foto del plato.** La idea es arrancar con recursos gratis y después ver opciones pagas. Hoy el código usa Gemini (`api/controllers/VisionController.php`) y la foto no anda hasta poner una clave en `nutrichat-config.php`. Opciones relevadas en diciembre de 2026 (los límites cambian seguido, confirmarlos antes de elegir):
  - **Gemini, plan gratis**: clave de Google AI Studio sin tarjeta. No hay que tocar código. Reconocer fotos entra en el plan gratis (generar imágenes no). Google no publica un límite fijo: se ve en AI Studio. Contra: en el plan gratis Google puede usar las fotos para entrenar sus modelos.
  - **Groq**: gratis y sin tarjeta, con un modelo de visión (Qwen) de unas 250 consultas por día. Muy rápido. Hay que adaptar el código.
  - **OpenRouter**: modelos gratis que entienden imágenes (Gemma, Mistral Small), unas 50 consultas por día. Hay que adaptar el código.
  - **Pago** (más adelante): Gemini pago, centavos por foto y sin usar las fotos para entrenar.
  - La pantalla ya está lista: en el buscador está el banner del plato de ACTIVA2 con "Muy pronto", y se activa solo al poner la clave. Cuando se elija el servicio, revisar el texto de privacidad que se muestra abajo del banner.
  - Para gastar poco ya hay un tope de 5 fotos por persona por día, que el admin cambia por usuario, y la foto viaja achicada (~150 KB).
- **Ideas para mejorar el plato que se llena** (el banner de la foto en el buscador, `BannerFoto` en `src/components/Buscador.jsx`):
  - Íconos por alimento: hoy "tu comida de siempre" usa el ícono de la categoría (la milanesa sale como 🥩 porque está en Carnes). Se podría sumar una columna `icono` a `alimentos` y cargarla en el catálogo.
  - Ilustraciones o fotos de comida en lugar de emojis, que queden mejor sobre el plato negro.
  - Que se arme con lo que realmente comió ese día o con lo que le falta para la meta (por ejemplo, proteína si le faltan gramos).
  - Pulir la animación: cómo cae y se acomoda la comida, y cómo se ve en pantallas chicas.
- **El "Chat" de NutriChat**: un asistente que conteste con tus datos ("¿qué ceno para llegar a la proteína?"). Iría por la API en PHP, como la foto.
- Entrar con Google (necesita crear credenciales en Google Cloud).
