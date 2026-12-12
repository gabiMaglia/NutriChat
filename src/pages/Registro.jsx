import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/Auth'
import { api } from '../lib/api'
import { ACTIVIDADES, OBJETIVOS, calcularMetas } from '../lib/metas'
import { num } from '../lib/fechas'

// Alta en pasos: cuenta → datos → actividad → objetivo → metas.
// Con soloDatos (cuenta ya creada pero sin datos) arranca en "datos".
export default function Registro({ soloDatos = false }) {
  const { crearCuenta, recargarPerfil, perfil, salir } = useAuth()
  const pasos = soloDatos ? ['datos', 'actividad', 'objetivo', 'metas'] : ['cuenta', 'datos', 'actividad', 'objetivo', 'metas']
  const [i, setI] = useState(0)
  const paso = pasos[i]

  const pf = perfil?.perfil_fisico
  const [d, setD] = useState({
    nombre: '', email: '', password: '',
    sexo_biologico: pf?.sexo_biologico || '',
    fecha_nacimiento: pf?.fecha_nacimiento || '',
    altura_cm: pf?.altura_cm ? Number(pf.altura_cm) : '',
    peso_kg: pf?.peso_kg ? Number(pf.peso_kg) : '',
    nivel_actividad: pf?.nivel_actividad || '',
    objetivo: perfil?.objetivo_activo?.tipo || '',
  })
  const set = (k) => (e) => setD({ ...d, [k]: e.target ? e.target.value : e })
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const metas = useMemo(() => calcularMetas(d, d.objetivo), [d])

  const valido = {
    cuenta: d.nombre.trim() && /\S+@\S+\.\S+/.test(d.email) && d.password.length >= 8,
    datos: d.sexo_biologico && d.fecha_nacimiento && d.altura_cm > 0 && d.peso_kg > 0,
    actividad: !!d.nivel_actividad,
    objetivo: !!d.objetivo,
    metas: !!metas,
  }[paso]

  const siguiente = async (e) => {
    e?.preventDefault()
    setError('')
    if (paso !== 'metas') { setI(i + 1); return }

    const datos = {
      sexo_biologico: d.sexo_biologico, fecha_nacimiento: d.fecha_nacimiento,
      altura_cm: Number(d.altura_cm), peso_kg: Number(d.peso_kg),
      nivel_actividad: d.nivel_actividad, objetivo: d.objetivo,
    }
    setEnviando(true)
    try {
      if (soloDatos) {
        await api.guardarPerfil({ ...datos, recalcular_metas: true })
        await recargarPerfil()
      } else {
        await crearCuenta({ nombre: d.nombre.trim(), email: d.email.trim(), password: d.password, ...datos })
      }
    } catch (err) {
      setError(err.message)
      setEnviando(false)
      if (err.status === 409 || err.status === 422) setI(0)
    }
  }

  return (
    <div className="auth">
      <div className="auth-marca marmol" style={{ padding: '18px 20px' }}>
        <h2>NutriChat</h2>
      </div>
      <div className="pasos">
        {pasos.map((p, n) => <div key={p} className={'paso-punto' + (n <= i ? ' hecho' : '')} />)}
      </div>

      <form className="tarjeta auth-form" onSubmit={siguiente}>
        {paso === 'cuenta' && <>
          <h2>Creá tu cuenta</h2>
          <label className="campo"><span>Nombre</span>
            <input value={d.nombre} onChange={set('nombre')} autoComplete="given-name" required /></label>
          <label className="campo"><span>Email</span>
            <input type="email" value={d.email} onChange={set('email')} autoComplete="email" required /></label>
          <label className="campo"><span>Contraseña</span>
            <input type="password" value={d.password} onChange={set('password')} autoComplete="new-password" minLength={8} required />
            <small>Mínimo 8 caracteres</small></label>
        </>}

        {paso === 'datos' && <>
          <h2>{soloDatos ? `Hola ${perfil?.nombre}, ` : ''}contanos de vos</h2>
          <p className="ayuda">Con esto calculamos cuánto necesitás comer.</p>
          <div className="campo"><span>Sexo biológico</span>
            <div className="opciones-fila">
              {[['femenino', 'Femenino'], ['masculino', 'Masculino']].map(([v, l]) => (
                <button type="button" key={v} className={'opcion' + (d.sexo_biologico === v ? ' activa' : '')} onClick={() => set('sexo_biologico')(v)}>{l}</button>
              ))}
            </div>
          </div>
          <label className="campo"><span>Fecha de nacimiento</span>
            <input type="date" value={d.fecha_nacimiento} onChange={set('fecha_nacimiento')} max={new Date().toISOString().slice(0, 10)} required /></label>
          <div className="fila">
            <label className="campo"><span>Altura (cm)</span>
              <input type="number" inputMode="decimal" min="100" max="250" value={d.altura_cm} onChange={set('altura_cm')} required /></label>
            <label className="campo"><span>Peso (kg)</span>
              <input type="number" inputMode="decimal" min="30" max="300" step="0.1" value={d.peso_kg} onChange={set('peso_kg')} required /></label>
          </div>
        </>}

        {paso === 'actividad' && <>
          <h2>¿Cuánto te movés?</h2>
          <div className="opciones-lista">
            {ACTIVIDADES.map(a => (
              <button type="button" key={a.valor} className={'opcion grande' + (d.nivel_actividad === a.valor ? ' activa' : '')} onClick={() => set('nivel_actividad')(a.valor)}>
                <b>{a.label}</b><small>{a.detalle}</small>
              </button>
            ))}
          </div>
        </>}

        {paso === 'objetivo' && <>
          <h2>¿Cuál es tu objetivo?</h2>
          <div className="opciones-grilla">
            {OBJETIVOS.map(o => (
              <button type="button" key={o.valor} className={'opcion grande' + (d.objetivo === o.valor ? ' activa' : '')} onClick={() => set('objetivo')(o.valor)}>
                <span className="opcion-icono"><o.icono size={20} strokeWidth={1.9} /></span><b>{o.label}</b>
              </button>
            ))}
          </div>
        </>}

        {paso === 'metas' && metas && <>
          <h2>Tus metas diarias</h2>
          <div className="calculo">
            <div className="calculo-paso"><span>Metabolismo basal<small>Lo que gastás en reposo</small></span><b>{num(metas.tmb)} kcal</b></div>
            <div className="calculo-flecha">× {metas.factor} por tu actividad</div>
            <div className="calculo-paso"><span>Gasto diario<small>Con tu nivel de actividad</small></span><b>{num(metas.tdee)} kcal</b></div>
            <div className="calculo-flecha">{metas.objetivo.ajuste}</div>
            <div className="calculo-paso destacado"><span>Tu meta</span><b>{num(metas.calorias_meta)} kcal</b></div>
          </div>
          <div className="metas-chips">
            <div><b>{metas.proteinas_g} g</b><small>Proteína</small></div>
            <div><b>{metas.carbohidratos_g} g</b><small>Carbos</small></div>
            <div><b>{metas.grasas_g} g</b><small>Grasas</small></div>
            <div><b>{(metas.agua_ml / 1000).toFixed(1)} L</b><small>Agua</small></div>
          </div>
          <p className="ayuda">Las podés ajustar cuando quieras desde tu perfil.</p>
        </>}

        {error && <div className="error">{error}</div>}

        <div className="acciones">
          {i > 0 && <button type="button" className="btn btn-secundario" onClick={() => setI(i - 1)}>Atrás</button>}
          <button className="btn btn-primario" disabled={!valido || enviando}>
            {paso === 'metas' ? (enviando ? 'Guardando…' : '¡Empezar!') : 'Siguiente'}
          </button>
        </div>
      </form>

      {soloDatos
        ? <p className="auth-alt"><button className="link" onClick={salir}>Salir</button></p>
        : <p className="auth-alt">¿Ya tenés cuenta? <Link to="/entrar">Entrá</Link></p>}
    </div>
  )
}
