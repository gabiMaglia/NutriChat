import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Plus, Save, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import { ETAPAS, aporte, etapa as etapaDe } from '../lib/nutricion'
import { num } from '../lib/fechas'
import Buscador from '../components/Buscador'
import { toast } from '../components/ui'

// Crear o editar un grupo a mano (grupo-editor.html de ACTIVA2): nombre,
// para qué comida es y qué lleva, con las cantidades de siempre.
export default function GrupoEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState('')
  const [items, setItems] = useState(id ? null : [])
  const [buscando, setBuscando] = useState(false)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!id) return
    api.grupo(id).then(g => {
      setNombre(g.nombre)
      setTipo(g.etapa || '')
      setItems(g.alimentos.map(a => ({
        alimento: { id: a.alimento_id, nombre: a.nombre, calorias: a.calorias, proteinas_g: a.proteinas_g, carbohidratos_g: a.carbohidratos_g, grasas_g: a.grasas_g },
        cantidad_g: Number(a.cantidad_g),
      })))
    }).catch(e => { toast(e.message, true); nav('/grupos') })
  }, [id, nav])

  const total = useMemo(() => (items || []).reduce((t, it) => {
    const a = aporte(it.alimento, it.cantidad_g)
    return { cal: t.cal + a.cal, prot: t.prot + a.prot, carb: t.carb + a.carb, gras: t.gras + a.gras }
  }, { cal: 0, prot: 0, carb: 0, gras: 0 }), [items])

  const guardar = async () => {
    if (!nombre.trim()) return toast('Ponele un nombre al grupo', true)
    if (!items.length) return toast('Sumale al menos un alimento', true)
    setGuardando(true)
    const datos = {
      nombre: nombre.trim(), etapa: tipo || null,
      alimentos: items.map(it => ({ alimento_id: it.alimento.id, cantidad_g: Math.round(it.cantidad_g * 10) / 10 })),
    }
    try {
      if (id) await api.editarGrupo(id, datos)
      else await api.crearGrupo(datos)
      toast('Grupo guardado')
      nav('/grupos')
    } catch (e) { toast(e.message, true); setGuardando(false) }
  }

  const borrar = async () => {
    if (!confirm(`¿Borrar el grupo “${nombre}”? Lo que ya cargaste no se toca.`)) return
    try { await api.borrarGrupo(id); nav('/grupos') } catch (e) { toast(e.message, true) }
  }

  if (!items) return <div className="pagina"><div className="spinner centrado" /></div>
  const etapaBuscador = tipo ? etapaDe(tipo) : { tipo: '', label: 'el grupo' }

  return (
    <div className="pagina">
      <header className="cabecera marmol">
        <button className="btn-icono" onClick={() => nav('/grupos')} aria-label="Volver"><ArrowLeft size={20} /></button>
        <div style={{ flex: 1 }}><div className="saludo">{id ? 'Editar grupo' : 'Nuevo grupo'}</div><h1>{nombre.trim() || 'Sin nombre'}</h1></div>
        {id && <button className="btn-icono" onClick={borrar} aria-label="Borrar grupo"><Trash2 size={19} /></button>}
      </header>

      <section className="tarjeta">
        <label className="campo"><span>Nombre</span>
          <input value={nombre} onChange={e => setNombre(e.target.value)} placeholder="ej: Desayuno de siempre" maxLength={150} autoFocus={!id} /></label>
        <div className="campo" style={{ marginTop: 12 }}><span>Para qué comida</span>
          <div className="chips-categorias envuelve">
            <button className={'chip' + (!tipo ? ' activo' : '')} onClick={() => setTipo('')}>Cualquiera</button>
            {ETAPAS.map(e => <button key={e.tipo} className={'chip' + (tipo === e.tipo ? ' activo' : '')} onClick={() => setTipo(e.tipo)}><e.icono size={15} color={e.color} /> {e.label}</button>)}
          </div>
        </div>
      </section>

      <section className="tarjeta">
        <div className="titulo-con-accion">
          <span className="etiqueta">Qué lleva</span>
          <span className="ayuda">{num(total.cal)} kcal · P {num(total.prot)} · C {num(total.carb)} · G {num(total.gras)}</span>
        </div>
        {items.length === 0 && <p className="ayuda">Todavía no tiene alimentos.</p>}
        {items.map((it, n) => (
          <div className="fila-alimento" key={n}>
            <div className="fa-info">
              <div className="fa-nombre">{it.alimento.nombre}</div>
              <div className="fa-detalle">
                <input type="number" inputMode="decimal" className="input-mini" value={it.cantidad_g}
                  onChange={e => setItems(l => l.map((x, k) => k === n ? { ...x, cantidad_g: Number(e.target.value) } : x))} /> g
              </div>
            </div>
            <div className="fa-kcal">{num(aporte(it.alimento, it.cantidad_g).cal)} kcal</div>
            <button className="btn-icono" onClick={() => setItems(l => l.filter((_, k) => k !== n))} aria-label="Quitar"><X size={16} /></button>
          </div>
        ))}
        <button className="btn btn-secundario ancho" style={{ marginTop: 10 }} onClick={() => setBuscando(true)}><Plus size={18} /> Sumar alimentos</button>
      </section>

      <button className="btn btn-primario ancho" onClick={guardar} disabled={guardando}><Save size={18} /> {guardando ? 'Guardando…' : 'Guardar grupo'}</button>

      {buscando && (
        <Buscador etapa={etapaBuscador} textoBoton="Sumar al grupo" onCerrar={() => setBuscando(false)}
          onGuardar={async (_, plato) => { setItems(l => [...l, ...plato.map(p => ({ alimento: p.alimento, cantidad_g: p.cantidad_g }))]); setBuscando(false) }} />
      )}
    </div>
  )
}
