import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/Auth'
import { api } from '../lib/api'
import { ACTIVIDADES, OBJETIVOS, calcularMetas } from '../lib/metas'
import { num } from '../lib/fechas'
import { Link } from 'react-router-dom'
import { ChevronRight, Download, LogOut, RotateCcw, Users } from 'lucide-react'
import { IconoTenido, toast } from '../components/ui'
import { useInstalar } from '../lib/instalar'
import CambiarClave from './CambiarClave'

const numOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v))
const CAMPOS_META = ['calorias_meta', 'proteinas_g', 'carbohidratos_g', 'grasas_g', 'agua_ml']
// ¿Las metas guardadas son distintas de las calculadas? Entonces son a mano y se respetan.
const sonAMano = (guardadas, calc) => !!calc && CAMPOS_META.some(k =>
  guardadas?.[k] != null && guardadas[k] !== '' && Math.abs(Number(guardadas[k]) - Number(calc[k])) > 1)

// Los datos del formulario a partir del perfil guardado.
function d0(perfil) {
  const pf = perfil.perfil_fisico || {}
  const ob = perfil.objetivo_activo || {}
  const n = (v) => (v != null ? Number(v) : '')
  return {
    nombre: perfil.nombre,
    sexo_biologico: pf.sexo_biologico || 'masculino',
    fecha_nacimiento: pf.fecha_nacimiento || '',
    altura_cm: n(pf.altura_cm), peso_kg: n(pf.peso_kg),
    peso_objetivo_kg: n(pf.peso_objetivo_kg), grasa_corporal_pct: n(pf.grasa_corporal_pct),
    nivel_actividad: pf.nivel_actividad || 'sedentario',
    objetivo: ob.tipo || 'mantenimiento',
  }
}

export default function Perfil() {
  const { perfil, setPerfil, salir, esAdmin } = useAuth()
  const ob = perfil.objetivo_activo || {}
  const instalar = useInstalar()

  const [d, setD] = useState(() => d0(perfil))
  const [metas, setMetas] = useState({
    calorias_meta: ob.calorias_meta ?? '', proteinas_g: ob.proteinas_g ?? '',
    carbohidratos_g: ob.carbohidratos_g ?? '', grasas_g: ob.grasas_g ?? '', agua_ml: ob.agua_ml ?? '',
  })
  const [manual, setManual] = useState(() => sonAMano(ob, calcularMetas(d0(perfil), ob.tipo || 'mantenimiento')))
  const [guardando, setGuardando] = useState(false)
  const [pesos, setPesos] = useState([])
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value })
  const setM = (k) => (e) => { setManual(true); setMetas({ ...metas, [k]: e.target.value }) }

  useEffect(() => { api.historialPeso().then(setPesos).catch(() => {}) }, [])

  const calc = useMemo(() => calcularMetas(d, d.objetivo), [d])
  // Mientras no las toque a mano, las metas siguen a los datos.
  useEffect(() => {
    if (!manual && calc) setMetas({
      calorias_meta: calc.calorias_meta, proteinas_g: calc.proteinas_g,
      carbohidratos_g: calc.carbohidratos_g, grasas_g: calc.grasas_g, agua_ml: calc.agua_ml,
    })
  }, [calc, manual])

  const imc = d.peso_kg > 0 && d.altura_cm > 0 ? d.peso_kg / (d.altura_cm / 100) ** 2 : null
  const imcCat = imc && (imc < 18.5 ? 'Bajo peso' : imc < 25 ? 'Normal' : imc < 30 ? 'Sobrepeso' : 'Obesidad')

  const guardar = async () => {
    setGuardando(true)
    try {
      const nuevo = await api.guardarPerfil({
        nombre: d.nombre, sexo_biologico: d.sexo_biologico, fecha_nacimiento: d.fecha_nacimiento || null,
        altura_cm: numOrNull(d.altura_cm), peso_kg: numOrNull(d.peso_kg),
        peso_objetivo_kg: numOrNull(d.peso_objetivo_kg), grasa_corporal_pct: numOrNull(d.grasa_corporal_pct),
        nivel_actividad: d.nivel_actividad, objetivo: d.objetivo,
        ...Object.fromEntries(Object.entries(metas).map(([k, v]) => [k, numOrNull(v)])),
      })
      setPerfil(nuevo)
      // Lo que se guardó queda en pantalla: si eran metas a mano, siguen siéndolo.
      setManual(sonAMano(nuevo.objetivo_activo, calc))
      api.historialPeso().then(setPesos).catch(() => {})
      toast('Perfil guardado')
    } catch (e) { toast(e.message, true) }
    setGuardando(false)
  }

  return (
    <div className="pagina">
      <header className="cabecera marmol perfil-cabecera">
        <div className="avatar">{(d.nombre?.[0] || '?').toUpperCase()}</div>
        <div><h1>{perfil.nombre}</h1><div className="saludo">{perfil.email}</div></div>
      </header>

      {esAdmin && (
        <Link to="/admin" className="tarjeta instalar" style={{ textDecoration: 'none', color: 'inherit' }}>
          <IconoTenido icono={Users} color="#8B7CC4" />
          <span style={{ flex: 1 }}><b>Usuarios</b><small>Sos admin: creá cuentas y manejá quién entra.</small></span>
          <ChevronRight size={20} color="var(--text-3)" />
        </Link>
      )}

      {instalar && (
        <button className="tarjeta instalar" onClick={instalar}>
          <IconoTenido icono={Download} color="#2F4763" /> <span><b>Instalá NutriChat</b><small>Tenela en tu pantalla de inicio, como una app.</small></span>
        </button>
      )}

      <section className="tarjeta">
        <span className="etiqueta">Tus datos</span>
        <label style={{ marginTop: 12 }} className="campo"><span>Nombre</span><input value={d.nombre} onChange={set('nombre')} /></label>
        <div className="fila">
          <label className="campo"><span>Sexo</span>
            <select value={d.sexo_biologico} onChange={set('sexo_biologico')}>
              <option value="femenino">Femenino</option><option value="masculino">Masculino</option>
            </select></label>
          <label className="campo"><span>Nacimiento</span><input type="date" value={d.fecha_nacimiento} onChange={set('fecha_nacimiento')} /></label>
        </div>
        <div className="fila">
          <label className="campo"><span>Altura (cm)</span><input type="number" inputMode="decimal" value={d.altura_cm} onChange={set('altura_cm')} /></label>
          <label className="campo"><span>Peso (kg)</span><input type="number" inputMode="decimal" step="0.1" value={d.peso_kg} onChange={set('peso_kg')} /></label>
        </div>
        <div className="fila">
          <label className="campo"><span>Peso objetivo (kg)</span><input type="number" inputMode="decimal" step="0.1" value={d.peso_objetivo_kg} onChange={set('peso_objetivo_kg')} /></label>
          <label className="campo"><span>% de grasa</span><input type="number" inputMode="decimal" step="0.1" value={d.grasa_corporal_pct} onChange={set('grasa_corporal_pct')} placeholder="si lo sabés" /></label>
        </div>
        {imc && <p className="ayuda">IMC <b>{imc.toFixed(1)}</b> · {imcCat}. Ojo: no distingue músculo de grasa.</p>}
        <label className="campo"><span>Actividad</span>
          <select value={d.nivel_actividad} onChange={set('nivel_actividad')}>
            {ACTIVIDADES.map(a => <option key={a.valor} value={a.valor}>{a.label} — {a.detalle}</option>)}
          </select></label>
        <label className="campo"><span>Objetivo</span>
          <select value={d.objetivo} onChange={set('objetivo')}>
            {OBJETIVOS.map(o => <option key={o.valor} value={o.valor}>{o.label}</option>)}
          </select></label>
      </section>

      <section className="tarjeta">
        <div className="titulo-con-accion">
          <span className="etiqueta">Metas diarias</span>
          {manual && calc && <button className="link" onClick={() => setManual(false)}><RotateCcw size={14} /> Volver a calcular</button>}
        </div>
        {calc && !manual && <p className="ayuda">Basal {num(calc.tmb)} kcal × {calc.factor} de actividad = {num(calc.tdee)} kcal, con {calc.objetivo.ajuste}.</p>}
        {manual && <p className="ayuda">Las estás ajustando a mano.</p>}
        <div className="fila">
          <label className="campo"><span>Calorías</span><input type="number" value={metas.calorias_meta} onChange={setM('calorias_meta')} /></label>
          <label className="campo"><span>Agua (ml)</span><input type="number" step="50" value={metas.agua_ml} onChange={setM('agua_ml')} /></label>
        </div>
        <div className="fila tres">
          <label className="campo"><span>Proteína</span><input type="number" value={metas.proteinas_g} onChange={setM('proteinas_g')} /></label>
          <label className="campo"><span>Carbos</span><input type="number" value={metas.carbohidratos_g} onChange={setM('carbohidratos_g')} /></label>
          <label className="campo"><span>Grasas</span><input type="number" value={metas.grasas_g} onChange={setM('grasas_g')} /></label>
        </div>
      </section>

      <button className="btn btn-primario ancho" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>

      {pesos.length > 1 && (
        <section className="tarjeta">
          <span className="etiqueta">Tu peso</span>
          <div style={{ height: 12 }} />
          <div className="pesos">
            {pesos.slice(-8).map(p => <div key={p.fecha}><b>{num(p.peso_kg, 1)}</b><small>{p.fecha.slice(8)}/{p.fecha.slice(5, 7)}</small></div>)}
          </div>
        </section>
      )}

      <CambiarClave />

      <button className="btn btn-secundario ancho" onClick={salir}><LogOut size={18} /> Cerrar sesión</button>
    </div>
  )
}
