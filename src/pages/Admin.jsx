import { useEffect, useState } from 'react'
import { Camera, Copy, KeyRound, RefreshCw, Shield, ShieldOff, UserCheck, UserPlus, UserX } from 'lucide-react'
import { useAuth } from '../context/Auth'
import { api } from '../lib/api'
import { fechaCorta } from '../lib/fechas'
import { Modal, toast } from '../components/ui'
import AdminAlimentos from './AdminAlimentos'

// Clave inicial legible para dictar o mandar por mensaje (sin 0/O ni 1/l).
const LETRAS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function claveAlAzar() {
  const n = new Uint32Array(10)
  crypto.getRandomValues(n)
  const s = Array.from(n, x => LETRAS[x % LETRAS.length]).join('')
  return `${s.slice(0, 5)}-${s.slice(5)}`
}

// Panel de admin: solo los admins dan de alta cuentas (no hay registro público).
export default function Admin() {
  const { perfil } = useAuth()
  const [usuarios, setUsuarios] = useState(null)
  const [creando, setCreando] = useState(false)
  const [elegido, setElegido] = useState(null)
  const [aviso, setAviso] = useState(null)   // { titulo, email, clave } para pasarle a la persona
  const [seccion, setSeccion] = useState('usuarios')

  const cargar = () => api.usuarios().then(setUsuarios).catch(e => toast(e.message, true))
  useEffect(() => { cargar() }, [])

  const editar = async (u, datos, texto) => {
    try { await api.editarUsuario(u.id, datos); toast(texto); setElegido(null); cargar() }
    catch (e) { toast(e.message, true) }
  }
  const nuevaClave = async (u) => {
    const clave = claveAlAzar()
    try {
      await api.editarUsuario(u.id, { clave })
      setElegido(null)
      setAviso({ titulo: `Nueva clave para ${u.nombre}`, email: u.email, clave })
      cargar()
    } catch (e) { toast(e.message, true) }
  }

  return (
    <div className="pagina">
      <header className="cabecera marmol">
        <div><div className="saludo">Administrar</div><h1>{seccion === 'usuarios' ? 'Usuarios' : 'Alimentos'}</h1></div>
        {seccion === 'usuarios' && <button className="btn-agregar" onClick={() => setCreando(true)} aria-label="Nuevo usuario"><UserPlus size={19} /></button>}
      </header>
      <div className="segmentos">
        {[['usuarios', 'Usuarios'], ['alimentos', 'Alimentos']].map(([v, l]) => (
          <button key={v} className={'segmento' + (seccion === v ? ' activo' : '')} onClick={() => setSeccion(v)}>{l}</button>
        ))}
      </div>
      {seccion === 'alimentos' ? <AdminAlimentos /> : <>
      <p className="ayuda">Solo los admins crean cuentas. Cada persona entra con la clave que le pases y la app le pide cambiarla.</p>

      {!usuarios ? <div className="spinner centrado" /> : (
        <div className="lista usuarios">
          {usuarios.map(u => (
            <button key={u.id} className={'item-alimento' + (u.activo ? '' : ' apagado')} onClick={() => setElegido(u)}>
              <span className="avatar chico">{(u.nombre[0] || '?').toUpperCase()}</span>
              <span className="ia-texto">
                <b>{u.nombre}{u.soy_yo && <span className="chip-mini">vos</span>}</b>
                <small>{u.email}</small>
                <span className="chips-usuario">
                  {u.admin && <span className="chip-mini admin">Admin</span>}
                  {!u.activo && <span className="chip-mini apagado">Desactivada</span>}
                  {u.activo && u.cambiar_clave && <span className="chip-mini">Todavía no entró</span>}
                  {u.activo && !u.cambiar_clave && !u.con_datos && <span className="chip-mini">Sin datos</span>}
                  {u.ultimo_registro && <span className="chip-mini">Anotó el {fechaCorta(u.ultimo_registro)}</span>}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      </>}

      {creando && <NuevoUsuario onCerrar={() => setCreando(false)}
        onCreado={(r) => { setCreando(false); setAviso(r); cargar() }} />}

      {elegido && (
        <Modal titulo={elegido.nombre} onCerrar={() => setElegido(null)}>
          <p className="ayuda">{elegido.email}{elegido.ultimo_login ? ` · última entrada ${fechaCorta(elegido.ultimo_login.slice(0, 10))}` : ' · nunca entró'}</p>
          <div className="opciones-lista">
            {elegido.admin
              ? <button className="opcion grande" disabled={elegido.soy_yo} onClick={() => editar(elegido, { admin: false }, 'Ya no es admin')}>
                  <b><ShieldOff size={16} /> Quitar admin</b><small>{elegido.soy_yo ? 'No te lo podés quitar a vos' : 'Queda como usuario común'}</small></button>
              : <button className="opcion grande" onClick={() => editar(elegido, { admin: true }, 'Ahora es admin')}>
                  <b><Shield size={16} /> Hacer admin</b><small>Va a poder crear y manejar cuentas</small></button>}
            <button className="opcion grande" onClick={() => nuevaClave(elegido)}>
              <b><KeyRound size={16} /> Darle una clave nueva</b><small>Si se la olvidó. Al entrar la tiene que cambiar.</small></button>
            {elegido.activo
              ? <button className="opcion grande" disabled={elegido.soy_yo} onClick={() => editar(elegido, { activo: false }, 'Cuenta desactivada')}>
                  <b><UserX size={16} /> Desactivar cuenta</b><small>{elegido.soy_yo ? 'No te podés desactivar a vos' : 'No puede entrar más. Sus datos quedan guardados.'}</small></button>
              : <button className="opcion grande" onClick={() => editar(elegido, { activo: true }, 'Cuenta activada')}>
                  <b><UserCheck size={16} /> Volver a activar</b><small>Puede entrar de nuevo con su clave</small></button>}
          </div>
          <FotosPorDia usuario={elegido} onGuardar={(v) => editar(elegido, { fotos_por_dia: v }, v === null ? 'Vuelve al cupo normal de fotos' : `Puede sacar ${v} fotos por día`)} />
        </Modal>
      )}

      {aviso && <AvisoClave {...aviso} url={window.location.origin} onCerrar={() => setAviso(null)} />}
      <p className="ayuda" style={{ textAlign: 'center' }}>Entraste como {perfil.email}</p>
    </div>
  )
}

function NuevoUsuario({ onCerrar, onCreado }) {
  const [d, setD] = useState({ nombre: '', email: '', clave: claveAlAzar(), admin: false, bienvenida: '' })
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value })

  const crear = async (e) => {
    e.preventDefault()
    setError(''); setEnviando(true)
    try {
      await api.crearUsuario({ ...d, email: d.email.trim(), nombre: d.nombre.trim() })
      onCreado({ titulo: `Cuenta de ${d.nombre.trim()} lista`, email: d.email.trim().toLowerCase(), clave: d.clave })
    } catch (err) { setError(err.message); setEnviando(false) }
  }

  return (
    <Modal titulo="Nuevo usuario" onCerrar={onCerrar}>
      <form className="tarjeta" onSubmit={crear}>
        <label className="campo"><span>Nombre</span><input value={d.nombre} onChange={set('nombre')} required autoFocus /></label>
        <label className="campo"><span>Mail</span><input type="email" value={d.email} onChange={set('email')} required /><small>Con este mail entra.</small></label>
        <label className="campo"><span>Clave inicial</span>
          <div className="fila">
            <input value={d.clave} onChange={set('clave')} minLength={8} required style={{ fontFamily: 'ui-monospace, monospace' }} />
            <button type="button" className="btn-icono grande" onClick={() => setD({ ...d, clave: claveAlAzar() })} aria-label="Generar otra"><RefreshCw size={18} /></button>
          </div>
          <small>Se la pasás vos. Al entrar la cambia por una suya.</small></label>
        <div className="campo" style={{ marginTop: 12 }}><span>Tipo de cuenta</span>
          <div className="segmentos">
            <button type="button" className={'segmento' + (!d.admin ? ' activo' : '')} onClick={() => setD({ ...d, admin: false })}>Usuario</button>
            <button type="button" className={'segmento' + (d.admin ? ' activo' : '')} onClick={() => setD({ ...d, admin: true })}><Shield size={15} /> Admin</button>
          </div>
        </div>
        <label className="campo"><span>Mensaje de bienvenida (opcional)</span>
          <textarea rows={4} value={d.bienvenida} onChange={set('bienvenida')} placeholder="Lo ve la primera vez que entra." /></label>
        {error && <div className="error" style={{ marginTop: 12 }}>{error}</div>}
        <button className="btn btn-primario ancho" style={{ marginTop: 14 }} disabled={enviando}><UserPlus size={18} /> {enviando ? 'Creando…' : 'Crear cuenta'}</button>
      </form>
    </Modal>
  )
}

// Los datos para pasarle a la persona. La clave se muestra solo esta vez.
function AvisoClave({ titulo, email, clave, url, onCerrar }) {
  const texto = `Hola! Te creé una cuenta en NutriChat.\nEntrá en ${url}\nMail: ${email}\nClave: ${clave}\nAl entrar te pide elegir una clave tuya.`
  const copiar = async () => {
    try { await navigator.clipboard.writeText(texto); toast('Copiado: pegalo en WhatsApp') }
    catch { toast('No se pudo copiar, seleccionalo a mano', true) }
  }
  return (
    <Modal titulo={titulo} onCerrar={onCerrar}
      pie={<button className="btn btn-primario ancho" onClick={copiar}><Copy size={18} /> Copiar para mandar</button>}>
      <p className="ayuda">Pasale estos datos por un medio privado. La clave no se vuelve a mostrar.</p>
      <pre className="aviso-clave">{texto}</pre>
    </Modal>
  )
}

// Cuántas fotos por día puede reconocer con la cámara. Vacío = el cupo normal (5).
function FotosPorDia({ usuario, onGuardar }) {
  const [v, setV] = useState(usuario.fotos_por_dia ?? '')
  const cambio = String(v) !== String(usuario.fotos_por_dia ?? '')
  return (
    <section className="tarjeta" style={{ marginTop: 12 }}>
      <label className="campo"><span><Camera size={13} /> Fotos por día con la cámara</span>
        <div className="fila">
          <input type="number" inputMode="numeric" min="0" max="500" value={v} onChange={e => setV(e.target.value)} placeholder="Normal (5)" />
          <button className="btn btn-secundario" disabled={!cambio} onClick={() => onGuardar(v === '' ? null : Number(v))}>Guardar</button>
        </div>
        <small>Cada foto que analiza la IA tiene un costo. Dejalo vacío para el cupo normal.</small>
      </label>
    </section>
  )
}
