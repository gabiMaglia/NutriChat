import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { toast } from './ui'

// Alimento propio: lo ve solo quien lo carga hasta que el admin lo aprueba
// para todos (mismo modelo que ACTIVA2). Valores por 100 g, como la etiqueta.
export default function NuevoAlimento({ nombreInicial = '', onCreado }) {
  const [cats, setCats] = useState([])
  const [a, setA] = useState({ nombre: nombreInicial, categoria_id: '', calorias: '', proteinas_g: '', carbohidratos_g: '', grasas_g: '', fibra_g: '', gramos_por_unidad: '', nombre_unidad: '' })
  const [guardando, setGuardando] = useState(false)
  const set = (k) => (e) => setA({ ...a, [k]: e.target.value })

  useEffect(() => { api.categorias().then(setCats).catch(() => {}) }, [])

  const guardar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    try {
      const datos = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== ''))
      const { id } = await api.crearAlimento(datos)
      toast('Alimento cargado ✓')
      onCreado(await api.alimento(id))
    } catch (err) {
      toast(err.message, true)
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={guardar} className="form-alimento">
      <p className="ayuda">Copiá los valores de la etiqueta, <b>por 100 g</b>.</p>
      <label className="campo"><span>Nombre</span><input value={a.nombre} onChange={set('nombre')} required /></label>
      <label className="campo"><span>Categoría</span>
        <select value={a.categoria_id} onChange={set('categoria_id')} required>
          <option value="">Elegí una</option>
          {cats.map(c => <option key={c.id} value={c.id}>{c.icono} {c.nombre}</option>)}
        </select>
      </label>
      <div className="fila">
        <label className="campo"><span>Calorías</span><input type="number" inputMode="decimal" step="0.1" value={a.calorias} onChange={set('calorias')} required /></label>
        <label className="campo"><span>Proteínas (g)</span><input type="number" inputMode="decimal" step="0.1" value={a.proteinas_g} onChange={set('proteinas_g')} /></label>
      </div>
      <div className="fila">
        <label className="campo"><span>Carbos (g)</span><input type="number" inputMode="decimal" step="0.1" value={a.carbohidratos_g} onChange={set('carbohidratos_g')} /></label>
        <label className="campo"><span>Grasas (g)</span><input type="number" inputMode="decimal" step="0.1" value={a.grasas_g} onChange={set('grasas_g')} /></label>
      </div>
      <div className="fila">
        <label className="campo"><span>Una unidad pesa (g)</span><input type="number" inputMode="decimal" value={a.gramos_por_unidad} onChange={set('gramos_por_unidad')} placeholder="opcional" /></label>
        <label className="campo"><span>Nombre de la unidad</span><input value={a.nombre_unidad} onChange={set('nombre_unidad')} placeholder="ej: rodaja" /></label>
      </div>
      <button className="btn btn-primario ancho" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar alimento'}</button>
    </form>
  )
}
