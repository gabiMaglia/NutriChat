// Arma dist/ listo para subir a Hostinger: la app compilada + la API en PHP.
// Se corre con: npm run paquete
import { cpSync, existsSync, rmSync } from 'node:fs'

cpSync('api', 'dist/api', { recursive: true })
// secrets.php vive solo en el servidor: nunca viaja en el paquete.
if (existsSync('dist/api/config/secrets.php')) rmSync('dist/api/config/secrets.php')
console.log('Listo: subí el CONTENIDO de dist/ a la carpeta del subdominio.')
