import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/Auth'

export default function Login() {
  const { entrar } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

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
      </form>

      <p className="auth-alt">¿No tenés cuenta? <Link to="/crear-cuenta">Creala gratis</Link></p>
    </div>
  )
}
