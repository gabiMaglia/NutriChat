import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { etapa } from '../lib/nutricion'
import { num } from '../lib/fechas'
import { Star, Trash2 } from 'lucide-react'
import { IconoTenido, Vacio, toast } from '../components/ui'

// Grupos (combos de ACTIVA2): comidas que se repiten y se cargan de un toque.
// Se crean solos cuando la app detecta una comida repetida, o desde acá.
export default function Grupos() {
  const [grupos, setGrupos] = useState(null)

  const cargar = () => api.grupos().then(setGrupos).catch(e => toast(e.message, true))
  useEffect(() => { cargar() }, [])

  const borrar = async (g) => {
    if (!confirm(`¿Borrar el grupo “${g.nombre}”? Lo que ya cargaste no se toca.`)) return
    try { await api.borrarGrupo(g.id); cargar() } catch (e) { toast(e.message, true) }
  }

  return (
    <div className="pagina">
      <header className="cabecera marmol"><div><div className="saludo">Comidas que repetís</div><h1>Mis grupos</h1></div></header>
      <p className="ayuda">Cuando cargues la misma comida varias veces te vamos a ofrecer guardarla acá. Después la sumás con la estrella de cada comida.</p>

      {!grupos ? <div className="spinner centrado" /> : grupos.length === 0
        ? <Vacio icono={Star}>Todavía no tenés grupos.</Vacio>
        : grupos.map(g => {
          const kcal = g.alimentos.reduce((s, a) => s + a.calorias * a.cantidad_g / 100, 0)
          const e = g.etapa ? etapa(g.etapa) : null
          return (
            <section className="tarjeta etapa" key={g.id} style={{ '--tinte': e?.color || '#D4A848' }}>
              <div className={'etapa-cabecera' + (e?.imagen ? ' con-imagen' : '')}
                style={e?.imagen ? { '--img': `url(${e.imagen})`, '--base': e.base } : undefined}>
                {e?.imagen ? <span className="medallon" aria-hidden="true" /> : <IconoTenido icono={Star} color="#D4A848" />}
                <div className="etapa-titulo"><b>{g.nombre}</b><small>{e ? e.label + ' · ' : ''}{num(kcal)} kcal</small></div>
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
