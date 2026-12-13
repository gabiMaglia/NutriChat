import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { api } from '../lib/api'

// Elegir la clave nueva desde el enlace del mail (restablecer.html de ACTIVA2).
export default function Restablecer() {
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [clave, setClave] = useState('')
  const [repetida, setRepetida] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(false)

  const guardar = async (e) => {
    e.preventDefault()
    setError('')
    if (clave.length < 8) return setError('La clave necesita al menos 8 caracteres')
    if (clave !== repetida) return setError('Las dos claves no coinciden')
    setEnviando(true)
    try { await api.restablecer(token, clave); setListo(true) }
    catch (err) { setError(err.message); setEnviando(false) }
  }

  return (
    <div className="auth">
      <div className="auth-marca marmol">
        <img className="logo" src="/icon-192.png" alt="" />
        <h1>NutriChat</h1>
        <p>{listo ? '¡Listo!' : 'Elegí una clave nueva'}</p>
      </div>
      {listo ? (
        <div className="tarjeta auth-form">
          <div className="auth-enviado"><CheckCircle2 size={28} /><b>Clave cambiada</b></div>
          <p className="ayuda">Ya podés entrar con tu clave nueva.</p>
          <Link to="/entrar" className="btn btn-primario">Entrar</Link>
        </div>
      ) : !token ? (
        <div className="tarjeta auth-form">
          <p className="ayuda">Este enlace está incompleto. Pedí uno nuevo desde la pantalla de entrar.</p>
          <Link to="/entrar" className="btn btn-secundario">Ir a entrar</Link>
        </div>
      ) : (
        <form className="tarjeta auth-form" onSubmit={guardar}>
          <label className="campo"><span>Clave nueva</span>
            <input type="password" autoComplete="new-password" minLength={8} value={clave} onChange={e => setClave(e.target.value)} required autoFocus /></label>
          <label className="campo"><span>Repetila</span>
            <input type="password" autoComplete="new-password" minLength={8} value={repetida} onChange={e => setRepetida(e.target.value)} required /></label>
          {error && <div className="error">{error}</div>}
          <button className="btn btn-primario" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar clave nueva'}</button>
          {error.includes('ya no sirve') && <Link to="/entrar" className="link auth-olvide">Pedir otro enlace</Link>}
        </form>
      )}
    </div>
  )
}
