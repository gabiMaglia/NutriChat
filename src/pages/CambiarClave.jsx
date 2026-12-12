import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { useAuth } from '../context/Auth'
import { api } from '../lib/api'
import { toast } from '../components/ui'

// Cambio de clave. Con `obligatoria` es la pantalla de la primera entrada:
// la cuenta la creó un admin con una clave inicial y hay que elegir una propia.
export default function CambiarClave({ obligatoria = false }) {
  const { setPerfil, salir } = useAuth()
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e) => {
    e.preventDefault()
    setError('')
    if (nueva.length < 8) return setError('La clave nueva debe tener al menos 8 caracteres.')
    if (nueva !== repetir) return setError('Las dos claves nuevas no coinciden.')
    setEnviando(true)
    try {
      const perfil = await api.cambiarClave(nueva, obligatoria ? undefined : actual)
      setPerfil(perfil)
      if (!obligatoria) { setActual(''); setNueva(''); setRepetir(''); toast('Clave cambiada') }
    } catch (err) { setError(err.message) }
    setEnviando(false)
  }

  const form = (
    <form className={obligatoria ? 'tarjeta auth-form' : 'tarjeta'} onSubmit={enviar}>
      {obligatoria
        ? <><h2>Elegí tu clave</h2><p className="ayuda">Entraste con la clave que te dieron. Poné una tuya para seguir.</p></>
        : <span className="etiqueta">Cambiar clave</span>}
      {!obligatoria && (
        <label className="campo" style={{ marginTop: 12 }}><span>Clave actual</span>
          <input type="password" autoComplete="current-password" value={actual} onChange={e => setActual(e.target.value)} required /></label>
      )}
      <label className="campo"><span>Clave nueva</span>
        <input type="password" autoComplete="new-password" minLength={8} value={nueva} onChange={e => setNueva(e.target.value)} required />
        <small>Mínimo 8 caracteres</small></label>
      <label className="campo"><span>Repetila</span>
        <input type="password" autoComplete="new-password" value={repetir} onChange={e => setRepetir(e.target.value)} required /></label>
      {error && <div className="error" style={{ marginTop: 12 }}>{error}</div>}
      <button className={'btn ' + (obligatoria ? 'btn-primario' : 'btn-secundario ancho')} style={{ marginTop: obligatoria ? 0 : 14 }} disabled={enviando}>
        <KeyRound size={18} /> {enviando ? 'Guardando…' : 'Guardar clave'}
      </button>
    </form>
  )

  if (!obligatoria) return form
  return (
    <div className="auth">
      <div className="auth-marca marmol" style={{ padding: '18px 20px' }}><h2>NutriChat</h2></div>
      {form}
      <p className="auth-alt"><button className="link" onClick={salir}>Salir</button></p>
    </div>
  )
}
