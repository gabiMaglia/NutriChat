import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { etapa } from '../lib/nutricion'
import { num } from '../lib/fechas'
import { Vacio, toast } from '../components/ui'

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
      <header className="cabecera"><h1>Mis grupos</h1></header>
      <p className="ayuda">Cuando cargues la misma comida varias veces te vamos a ofrecer guardarla acá. Después la sumás con la ⭐ de cada comida.</p>

      {!grupos ? <div className="spinner centrado" /> : grupos.length === 0
        ? <Vacio icono="⭐">Todavía no tenés grupos.</Vacio>
        : grupos.map(g => {
          const kcal = g.alimentos.reduce((s, a) => s + a.calorias * a.cantidad_g / 100, 0)
          const e = g.etapa ? etapa(g.etapa) : null
          return (
            <section className="tarjeta" key={g.id}>
              <div className="etapa-cabecera">
                <span className="etapa-emoji">{e?.emoji || '⭐'}</span>
                <div className="etapa-titulo"><b>{g.nombre}</b><small>{e ? e.label + ' · ' : ''}{num(kcal)} kcal</small></div>
                <button className="btn-icono" onClick={() => borrar(g)} aria-label="Borrar grupo">🗑</button>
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
