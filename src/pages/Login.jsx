import { useState } from 'react'
import { ArrowLeft, MailCheck } from 'lucide-react'
import { useAuth } from '../context/Auth'
import { api } from '../lib/api'

export default function Login() {
  const { entrar } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [olvide, setOlvide] = useState(false)

  const enviar = async (e) => {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try { await entrar(email, password) }
    catch (err) { setError(err.message); setEnviando(false) }
  }

  return (
    <div className="auth">
      <div className="auth-marca marmol">
        <img className="logo" src="/icon-192.png" alt="" />
        <h1>NutriChat</h1>
        <p>Registrá lo que comés y llegá a tu objetivo.</p>
      </div>

      {olvide ? <Olvide emailInicial={email} onVolver={() => setOlvide(false)} /> : <>
      <form className="tarjeta auth-form" onSubmit={enviar}>
        <label className="campo">
          <span>Email</span>
          <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
        </label>
        <label className="campo">
          <span>Contraseña</span>
          <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
        </label>
        {error && <div className="error">{error}</div>}
        <button className="btn btn-primario" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" className="link auth-olvide" onClick={() => setOlvide(true)}>¿Te olvidaste la clave?</button>
      </form>
      </>}

      <p className="auth-alt">¿No tenés cuenta? Pedísela a quien te invitó a NutriChat.</p>
    </div>
  )
}

// Pedir el enlace para elegir una clave nueva (como en ACTIVA2).
function Olvide({ emailInicial, onVolver }) {
  const [email, setEmail] = useState(emailInicial)
  const [estado, setEstado] = useState(null)   // null | 'enviando' | { mensaje, enlace }
  const [error, setError] = useState('')

  const pedir = async (e) => {
    e.preventDefault()
    setError(''); setEstado('enviando')
    try {
      const r = await api.olvide(email.trim())
      setEstado({ mensaje: r.message, enlace: r.data?.enlace_solo_local })
    } catch (err) { setError(err.message); setEstado(null) }
  }

  if (estado && estado !== 'enviando') {
    return (
      <div className="tarjeta auth-form">
        <div className="auth-enviado"><MailCheck size={28} /><b>Revisá tu correo</b></div>
        <p className="ayuda">{estado.mensaje} El enlace vence en una hora. Si no lo ves, fijate en spam.</p>
        {estado.enlace && <a className="link" href={estado.enlace}>(Solo en desarrollo) Abrir el enlace</a>}
        <button type="button" className="btn btn-secundario" onClick={onVolver}><ArrowLeft size={17} /> Volver a entrar</button>
      </div>
    )
  }
  return (
    <form className="tarjeta auth-form" onSubmit={pedir}>
      <p className="ayuda">Poné el mail de tu cuenta y te mandamos un enlace para elegir una clave nueva.</p>
      <label className="campo">
        <span>Email</span>
        <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required autoFocus />
      </label>
      {error && <div className="error">{error}</div>}
      <button className="btn btn-primario" disabled={estado === 'enviando'}>{estado === 'enviando' ? 'Enviando…' : 'Mandarme el enlace'}</button>
      <button type="button" className="link auth-olvide" onClick={onVolver}><ArrowLeft size={15} /> Volver</button>
    </form>
  )
}
