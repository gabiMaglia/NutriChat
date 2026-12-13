import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { ETAPAS, etapa } from '../lib/nutricion'
import { num } from '../lib/fechas'
import { Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { IconoTenido, Vacio, toast } from '../components/ui'

// Grupos (combos de ACTIVA2): comidas que se repiten y se cargan de un toque.
// Se crean solos cuando la app detecta una comida repetida, o desde acá.
export default function Grupos() {
  const [grupos, setGrupos] = useState(null)
  const [filtro, setFiltro] = useState('')
  const nav = useNavigate()

  const cargar = () => api.grupos().then(setGrupos).catch(e => toast(e.message, true))
  useEffect(() => { cargar() }, [])

  const borrar = async (g) => {
    if (!confirm(`¿Borrar el grupo “${g.nombre}”? Lo que ya cargaste no se toca.`)) return
    try { await api.borrarGrupo(g.id); cargar() } catch (e) { toast(e.message, true) }
  }

  return (
    <div className="pagina">
      <header className="cabecera marmol">
        <div><div className="saludo">Comidas que repetís</div><h1>Mis grupos</h1></div>
        <button className="btn-agregar" onClick={() => nav('/grupos/nuevo')} aria-label="Nuevo grupo"><Plus size={20} /></button>
      </header>
      <p className="ayuda">Armá tus comidas de siempre con el +, o guardalas cuando la app te lo ofrezca. Después las sumás con la estrella de cada comida.</p>
      {grupos?.length > 0 && (
        <div className="chips-categorias">
          <button className={'chip' + (!filtro ? ' activo' : '')} onClick={() => setFiltro('')}>Todos</button>
          {ETAPAS.filter(e => grupos.some(g => g.etapa === e.tipo)).map(e => (
            <button key={e.tipo} className={'chip' + (filtro === e.tipo ? ' activo' : '')} onClick={() => setFiltro(e.tipo)}><e.icono size={15} color={e.color} /> {e.label}</button>
          ))}
        </div>
      )}

      {!grupos ? <div className="spinner centrado" /> : grupos.length === 0
        ? <><Vacio icono={Star}>Todavía no tenés grupos.</Vacio>
            <button className="btn btn-primario ancho" onClick={() => nav('/grupos/nuevo')}><Plus size={18} /> Armar mi primer grupo</button></>
        : grupos.filter(g => !filtro || g.etapa === filtro).map(g => {
          const kcal = g.alimentos.reduce((s, a) => s + a.calorias * a.cantidad_g / 100, 0)
          const e = g.etapa ? etapa(g.etapa) : null
          return (
            <section className="tarjeta etapa" key={g.id} style={{ '--tinte': e?.color || '#D4A848' }}>
              <div className={'etapa-cabecera' + (e?.imagen ? ' con-imagen' : '')}
                style={e?.imagen ? { '--img': `url(${e.imagen})`, '--base': e.base } : undefined}>
                {e?.imagen ? <span className="medallon" aria-hidden="true" /> : <IconoTenido icono={Star} color="#D4A848" />}
                <div className="etapa-titulo"><b>{g.nombre}</b><small>{e ? e.label + ' · ' : ''}{num(kcal)} kcal</small></div>
                <button className="btn-icono" onClick={() => nav(`/grupos/${g.id}`)} aria-label="Editar grupo"><Pencil size={17} /></button>
                <button className="btn-icono" onClick={() => borrar(g)} aria-label="Borrar grupo"><Trash2 size={18} /></button>
              </div>
              <div className="etapa-lista">
                {g.alimentos.map(a => (
                  <div className="fila-alimento" key={a.alimento_id}>
                    <div className="fa-info"><div className="fa-nombre">{a.nombre}</div><div className="fa-detalle">{num(a.cantidad_g)} g</div></div>
                    <div className="fa-kcal">{num(a.calorias * a.cantidad_g / 100)} kcal</div>
                  </div>
                ))}
              </div>
            </section>
          )
        })}
    </div>
  )
}
