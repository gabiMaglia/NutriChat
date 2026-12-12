import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { toast } from './ui'

const NUMEROS = ['calorias', 'proteinas_g', 'carbohidratos_g', 'azucares_g', 'grasas_g', 'grasas_sat_g', 'fibra_g', 'sodio_mg']
const PROCESOS = [
  ['natural', 'Natural'], ['procesado', 'Procesado'], ['ultraprocesado', 'Ultraprocesado'], ['fast_food', 'Comida rápida'],
  ['snack_salado', 'Snack salado'], ['snack_dulce', 'Snack dulce'], ['alcohol', 'Alcohol'], ['energetica', 'Energizante'],
  ['hidratacion', 'Hidratación'], ['suplemento', 'Suplemento'],
]

// Alimento propio: lo ve solo quien lo carga hasta que el admin lo aprueba
// para todos (mismo modelo que ACTIVA2). Valores por 100 g, como la etiqueta.
// Con `alimento` sirve para editar uno que ya existe (admin o quien lo cargó).
export default function NuevoAlimento({ nombreInicial = '', alimento, onCreado, onGuardado }) {
  const editando = !!alimento
  const [cats, setCats] = useState([])
  const [a, setA] = useState(() => {
    const base = { nombre: nombreInicial, categoria_id: '', tipo_procesamiento: 'procesado', gramos_por_unidad: '', nombre_unidad: '' }
    NUMEROS.forEach(k => { base[k] = '' })
    if (!alimento) return base
    const d = { ...base }
    Object.keys(base).forEach(k => { d[k] = alimento[k] === null || alimento[k] === undefined ? '' : String(alimento[k]) })
    return d
  })
  const [guardando, setGuardando] = useState(false)
  const set = (k) => (e) => setA({ ...a, [k]: e.target.value })

  useEffect(() => { api.categorias().then(setCats).catch(() => {}) }, [])

  const guardar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    try {
      if (editando) {
        // Al editar se mandan todos: un número vacío queda en 0 y la unidad vacía se borra.
        const datos = { ...a }
        NUMEROS.forEach(k => { datos[k] = a[k] === '' ? 0 : Number(a[k]) })
        await api.editarAlimento(alimento.id, datos)
        toast('Alimento guardado')
        onGuardado?.(await api.alimento(alimento.id))
      } else {
        const datos = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== ''))
        const { id } = await api.crearAlimento(datos)
        toast('Alimento cargado')
        onCreado(await api.alimento(id))
      }
    } catch (err) {
      toast(err.message, true)
      setGuardando(false)
    }
  }

  const numero = (k, label, req = false) => (
    <label className="campo"><span>{label}</span><input type="number" inputMode="decimal" step="0.01" min="0" value={a[k]} onChange={set(k)} required={req} /></label>
  )

  return (
    <form onSubmit={guardar} className="form-alimento">
      <p className="ayuda">Valores de la etiqueta, <b>por 100 g</b>.</p>
      <label className="campo"><span>Nombre</span><input value={a.nombre} onChange={set('nombre')} required /></label>
      <div className="fila">
        <label className="campo"><span>Categoría</span>
          <select value={a.categoria_id} onChange={set('categoria_id')} required>
            <option value="">Elegí una</option>
            {cats.map(c => <option key={c.id} value={c.id}>{c.icono} {c.nombre}</option>)}
          </select>
        </label>
        <label className="campo"><span>Tipo</span>
          <select value={a.tipo_procesamiento} onChange={set('tipo_procesamiento')}>
            {PROCESOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      <div className="fila">{numero('calorias', 'Calorías', true)}{numero('proteinas_g', 'Proteínas (g)')}</div>
      <div className="fila">{numero('carbohidratos_g', 'Carbos (g)')}{numero('azucares_g', 'Azúcares (g)')}</div>
      <div className="fila">{numero('grasas_g', 'Grasas (g)')}{numero('grasas_sat_g', 'Saturadas (g)')}</div>
      <div className="fila">{numero('fibra_g', 'Fibra (g)')}{numero('sodio_mg', 'Sodio (mg)')}</div>
      <div className="fila">
        <label className="campo"><span>Una unidad pesa (g)</span><input type="number" inputMode="decimal" value={a.gramos_por_unidad} onChange={set('gramos_por_unidad')} placeholder="opcional" /></label>
        <label className="campo"><span>Nombre de la unidad</span><input value={a.nombre_unidad} onChange={set('nombre_unidad')} placeholder="ej: rodaja" /></label>
      </div>
      <button className="btn btn-primario ancho" disabled={guardando}>{guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Guardar alimento'}</button>
    </form>
  )
}
