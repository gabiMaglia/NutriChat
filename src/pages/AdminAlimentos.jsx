import { useEffect, useState } from 'react'
import { Check, Pencil, Search, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import { fechaCorta, num } from '../lib/fechas'
import FichaAlimento from '../components/FichaAlimento'
import NuevoAlimento from '../components/NuevoAlimento'
import { Modal, toast } from '../components/ui'

// Catálogo para admins (alimentos-admin.html y los pendientes de admin.html
// de ACTIVA2): aprobar lo que carga la gente, y corregir o borrar alimentos.
export default function AdminAlimentos() {
  const [pendientes, setPendientes] = useState(null)
  const [q, setQ] = useState('')
  const [resultados, setResultados] = useState(null)
  const [elegido, setElegido] = useState(null)   // { alimento, pendiente }
  const [editando, setEditando] = useState(false)

  const cargarPendientes = () => api.pendientes().then(setPendientes).catch(e => toast(e.message, true))
  useEffect(() => { cargarPendientes() }, [])

  const buscar = () => {
    if (q.trim().length < 2) { setResultados(null); return }
    api.alimentos(q.trim(), { per_page: 50 }).then(r => setResultados(r.data)).catch(e => toast(e.message, true))
  }
  useEffect(() => {
    const id = setTimeout(buscar, 250)
    return () => clearTimeout(id)
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  const cerrar = () => { setElegido(null); setEditando(false) }
  const accion = async (fn, texto) => {
    try { await fn(); toast(texto); cerrar(); cargarPendientes(); buscar() }
    catch (e) { toast(e.message, true) }
  }
  const borrar = (a) => {
    if (!confirm(`¿Borrar “${a.nombre}” del catálogo? Si alguien ya lo usó, no se puede.`)) return
    accion(() => api.borrarAlimento(a.id), 'Alimento borrado')
  }

  return <>
    <section className="tarjeta">
      <div className="titulo-con-accion"><span className="etiqueta">Para revisar</span>{pendientes?.length > 0 && <span className="chip-mini admin">{pendientes.length}</span>}</div>
      {!pendientes ? <div className="spinner centrado" /> : pendientes.length === 0
        ? <p className="ayuda">No hay alimentos esperando. Cuando alguien cargue uno nuevo, aparece acá para que lo apruebes para todos.</p>
        : <div className="lista">{pendientes.map(a => (
          <button key={a.id} className="item-alimento" onClick={() => setElegido({ alimento: a, pendiente: true })}>
            <span className="ia-texto"><b>{a.nombre}</b>
              <small>{num(a.calorias)} kcal · P {num(a.proteinas_g, 1)} · C {num(a.carbohidratos_g, 1)} · G {num(a.grasas_g, 1)} · {a.categoria}</small>
              <small>Lo cargó {a.creado_por_nombre || 'alguien'} el {fechaCorta(String(a.created_at).slice(0, 10))}</small></span>
          </button>
        ))}</div>}
    </section>

    <section className="tarjeta">
      <span className="etiqueta">Catálogo</span>
      <label className="buscador-campo" style={{ marginTop: 10 }}>
        <Search size={18} />
        <input className="buscador-input" placeholder="Buscar para corregir…" value={q} onChange={e => setQ(e.target.value)} />
      </label>
      {resultados && (
        <div className="lista" style={{ marginTop: 10 }}>
          {resultados.length === 0 && <p className="ayuda">Nada con ese nombre.</p>}
          {resultados.map(a => (
            <button key={a.id} className="item-alimento" onClick={() => setElegido({ alimento: a, pendiente: false })}>
              <span className="ia-icono">{a.categoria_icono || '🍽️'}</span>
              <span className="ia-texto"><b>{a.nombre}</b><small>{num(a.calorias)} kcal · P {num(a.proteinas_g, 1)} · C {num(a.carbohidratos_g, 1)} · G {num(a.grasas_g, 1)}</small></span>
            </button>
          ))}
        </div>
      )}
    </section>

    {elegido && (
      <Modal titulo={elegido.alimento.nombre} onCerrar={cerrar}
        pie={!editando && (elegido.pendiente
          ? <div className="acciones">
              <button className="btn btn-secundario" onClick={() => accion(() => api.rechazarAlimento(elegido.alimento.id), 'Rechazado: queda solo para quien lo cargó')}><X size={17} /> Rechazar</button>
              <button className="btn btn-primario" onClick={() => accion(() => api.aprobarAlimento(elegido.alimento.id), 'Aprobado: ya lo ven todos')}><Check size={17} /> Aprobar</button>
            </div>
          : <div className="acciones">
              <button className="btn btn-secundario" onClick={() => borrar(elegido.alimento)}><Trash2 size={17} /> Borrar</button>
              <button className="btn btn-primario" onClick={() => setEditando(true)}><Pencil size={17} /> Corregir</button>
            </div>)}>
        {editando
          ? <EditarConDatos id={elegido.alimento.id} onGuardado={() => { cerrar(); cargarPendientes(); buscar() }} />
          : <>
            {elegido.pendiente && <p className="ayuda">Si lo aprobás, lo pueden usar todos. Si lo rechazás, le queda solo a quien lo cargó. Si tiene algún número mal, corregilo antes con el lápiz.
              <button className="link" onClick={() => setEditando(true)}><Pencil size={14} /> Corregir antes</button></p>}
            <FichaAlimento id={elegido.alimento.id} />
          </>}
      </Modal>
    )}
  </>
}

// El formulario necesita el alimento completo (la búsqueda trae solo lo básico).
function EditarConDatos({ id, onGuardado }) {
  const [a, setA] = useState(null)
  useEffect(() => { api.alimento(id).then(setA).catch(e => toast(e.message, true)) }, [id])
  return a ? <NuevoAlimento alimento={a} onGuardado={onGuardado} /> : <div className="spinner centrado" />
}
