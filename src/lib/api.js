// Cliente de la API de NutriChat (api/index.php).
// Todas las respuestas vienen como { success, message, data }.

const BASE = import.meta.env.VITE_API_URL || '/api'
const TOKEN_KEY = 'nutrichat_token'

export const sesion = {
  token: () => localStorage.getItem(TOKEN_KEY),
  guardar: (t) => localStorage.setItem(TOKEN_KEY, t),
  borrar: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  constructor(message, status, errors) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

let alExpirar = () => {}
export function onSesionExpirada(fn) { alExpirar = fn }

async function pedir(metodo, ruta, body) {
  const headers = { 'Content-Type': 'application/json' }
  const t = sesion.token()
  if (t) headers.Authorization = `Bearer ${t}`

  let res
  try {
    res = await fetch(BASE + ruta, { method: metodo, headers, body: body ? JSON.stringify(body) : undefined })
  } catch {
    throw new ApiError('Sin conexión. Revisá internet y probá de nuevo.', 0)
  }

  let json = null
  try { json = await res.json() } catch { /* respuesta vacía o no JSON */ }

  if (!res.ok || json?.success === false) {
    // Servidor recién subido, sin base configurada: al asistente de instalación.
    if (res.status === 503 && json?.instalar) { window.location.href = '/instalar.php'; return new Promise(() => {}) }
    if (res.status === 401 && t) alExpirar()
    throw new ApiError(json?.message || `Error ${res.status}`, res.status, json?.errors)
  }
  return json
}

const get  = (r)    => pedir('GET', r)
const post = (r, b) => pedir('POST', r, b)
const put  = (r, b) => pedir('PUT', r, b)
const del  = (r)    => pedir('DELETE', r)
const qs   = (o)    => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString()

export const api = {
  salud:    ()                => get('/').then(r => r.data),
  login:    (email, password) => post('/auth/login', { email, password }).then(r => r.data),
  olvide:      (email)           => post('/auth/olvide', { email }),
  restablecer: (token, password) => post('/auth/restablecer', { token, password }),

  perfil:        ()      => get('/perfil').then(r => r.data),
  guardarPerfil: (datos) => put('/perfil', datos).then(r => r.data),
  historialPeso: ()      => get('/perfil/peso').then(r => r.data),
  cambiarClave:  (nueva, actual) => put('/perfil/clave', { nueva, actual }).then(r => r.data),
  bienvenidaLeida: () => put('/perfil/bienvenida'),

  // Solo admins
  usuarios:       ()          => get('/admin/usuarios').then(r => r.data),
  crearUsuario:   (datos)     => post('/admin/usuarios', datos).then(r => r.data),
  editarUsuario:  (id, datos) => put(`/admin/usuarios/${id}`, datos).then(r => r.data),

  categorias: () => get('/categorias').then(r => r.data),
  alimentos:  (q, extra = {}) => get('/alimentos?' + qs({ q, per_page: 30, ...extra })),
  alimento:   (id)    => get(`/alimentos/${id}`).then(r => r.data),
  crearAlimento: (a)  => post('/alimentos', a).then(r => r.data),
  editarAlimento: (id, a) => put(`/alimentos/${id}`, a).then(r => r.data),
  borrarAlimento: (id)    => del(`/alimentos/${id}`),
  // Solo admins: lo que carga la gente espera aprobación
  pendientes:       ()   => get('/alimentos/pendientes').then(r => r.data),
  aprobarAlimento:  (id) => post(`/alimentos/${id}/aprobar`),
  rechazarAlimento: (id) => post(`/alimentos/${id}/rechazar`),

  dia:            (fecha)               => get('/registro?' + qs({ fecha })).then(r => r.data),
  agregarComida:  (fecha, comida)       => post('/registro', { fecha, comida }),
  guardarAgua:    (fecha, agua_ml)      => post('/registro', { fecha, agua_ml }),
  quitarAlimento: (registroId, filaId)  => del(`/registro/${registroId}/alimentos/${filaId}`),
  quitarGrupo:    (registroId, comboId, comidaId) => del(`/registro/${registroId}/combos/${comboId}?` + qs({ comida_id: comidaId })),

  grupos:      ()      => get('/combos').then(r => r.data),
  grupo:       (id)    => get(`/combos/${id}`).then(r => r.data),
  crearGrupo:  (g)     => post('/combos', g).then(r => r.data),
  editarGrupo: (id, g) => put(`/combos/${id}`, g).then(r => r.data),
  borrarGrupo: (id)    => del(`/combos/${id}`),

  resumen:      (params) => get('/nutricion/resumen?' + qs(params)).then(r => r.data),
  historial:    (dias = 30) => get('/nutricion/historial?' + qs({ dias })).then(r => r.data),
  frecuentes:   (tipo)   => get('/nutricion/frecuentes?' + qs({ tipo, limit: 20 })).then(r => r.data),
  sugerirGrupo: (tipo, alimento_ids) => post('/nutricion/sugerir-grupo', { tipo, alimento_ids }).then(r => r.data),

  camaraEstado: ()       => get('/nutricion/reconocer/estado').then(r => r.data),
  reconocer:    (imagen) => post('/nutricion/reconocer', { imagen }).then(r => r.data),
}
