import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { PATRONES } from '../lib/nutricion'
import { aStr, fechaCorta, hoyStr, num, sumarDias } from '../lib/fechas'
import { Macro, Vacio, toast } from '../components/ui'

// El resumen de ACTIVA2 (NutricionController::resumen): promedios del
// período, adherencia a la meta, patrón de macros y calidad de la dieta.
export default function Resumen() {
  const [periodo, setPeriodo] = useState('semana')
  const [r, setR] = useState(null)

  useEffect(() => {
    setR(null)
    api.resumen({ periodo, fecha: hoyStr() }).then(setR).catch(e => toast(e.message, true))
  }, [periodo])

  return (
    <div className="pagina">
      <header className="cabecera"><h1>Resumen</h1></header>

      <div className="segmentos">
        {[['semana', 'Últimos 7 días'], ['mes', 'Este mes']].map(([v, l]) => (
          <button key={v} className={'segmento' + (periodo === v ? ' activo' : '')} onClick={() => setPeriodo(v)}>{l}</button>
        ))}
      </div>

      {!r ? <div className="spinner centrado" /> : r.dias_con_registro === 0
        ? <Vacio icono="📊">Todavía no hay comidas cargadas en este período.</Vacio>
        : <Contenido r={r} />}
    </div>
  )
}

function Contenido({ r }) {
  const p = r.promedios
  const obj = r.objetivo || {}
  const patron = PATRONES[r.patron]
  const tono = { bien: 'var(--accent)', ojo: 'var(--accent3)', neutro: 'var(--muted)' }[r.conclusion?.tono] || 'var(--muted)'

  return <>
    {r.conclusion && (
      <section className="tarjeta conclusion" style={{ borderColor: tono }}>
        <p>{r.conclusion.texto}</p>
        {r.conclusion.recomendaciones?.length > 0 && <ul>{r.conclusion.recomendaciones.map((t, i) => <li key={i}>{t}</li>)}</ul>}
      </section>
    )}

    <section className="tarjeta">
      <div className="stats">
        <div><b>{num(p.calorias)}</b><small>kcal promedio</small></div>
        <div><b>{r.dias_con_registro}/{r.dias_periodo}</b><small>días anotados</small></div>
        {r.dias_en_objetivo !== null && <div><b>{r.dias_en_objetivo}</b><small>días en meta (±10%)</small></div>}
      </div>
      <Grafico serie={r.serie} desde={r.desde} hasta={r.hasta} meta={Number(obj.calorias_meta) || 0} />
    </section>

    <section className="tarjeta">
      <h3>Macros promedio</h3>
      <div className="macros">
        <Macro label="Proteína" valor={p.proteinas_g} meta={Number(obj.proteinas_g) || 0} color="var(--accent)" />
        <Macro label="Carbos" valor={p.carbohidratos_g} meta={Number(obj.carbohidratos_g) || 0} color="var(--accent2)" />
        <Macro label="Grasas" valor={p.grasas_g} meta={Number(obj.grasas_g) || 0} color="var(--accent3)" />
      </div>
      {r.distribucion_macros && (
        <div className="distribucion">
          <div style={{ flex: r.distribucion_macros.prot_pct, background: 'var(--accent)' }}>{r.distribucion_macros.prot_pct}%</div>
          <div style={{ flex: r.distribucion_macros.carb_pct, background: 'var(--accent2)' }}>{r.distribucion_macros.carb_pct}%</div>
          <div style={{ flex: r.distribucion_macros.gras_pct, background: 'var(--accent3)' }}>{r.distribucion_macros.gras_pct}%</div>
        </div>
      )}
      {patron && <p className="ayuda">Patrón predominante: <b style={{ color: patron.color }}>{patron.emoji} {patron.label}</b></p>}
    </section>

    {r.calidad && (
      <section className="tarjeta">
        <h3>Calidad de lo que comés</h3>
        <div className="stats chicos">
          <div><b>{r.calidad.ultra_pct}%</b><small>de ultraprocesados</small></div>
          <div><b>{num(r.calidad.fibra_g)} g</b><small>fibra por día</small></div>
          <div><b>{num(r.calidad.sodio_mg)} mg</b><small>sodio por día</small></div>
        </div>
        <ul className="avisos">
          {r.calidad.avisos.map((a, i) => <li key={i} className={'aviso-' + a.tipo}>{a.texto}</li>)}
        </ul>
      </section>
    )}
  </>
}

// Calorías por día, con la línea de la meta.
function Grafico({ serie, desde, hasta, meta }) {
  const porFecha = Object.fromEntries(serie.map(s => [s.fecha, s.calorias]))
  const dias = []
  for (let f = desde; f <= hasta && f <= aStr(new Date()); f = sumarDias(f, 1)) dias.push(f)
  const max = Math.max(meta * 1.2, ...serie.map(s => s.calorias), 1)

  return (
    <div className="grafico" role="img" aria-label="Calorías por día">
      {meta > 0 && <div className="grafico-meta" style={{ bottom: `${(meta / max) * 100}%` }}><span>meta</span></div>}
      {dias.map(f => {
        const v = porFecha[f] || 0
        const fuera = meta > 0 && Math.abs(v - meta) > meta * 0.1
        return (
          <div className="grafico-col" key={f} title={`${fechaCorta(f)}: ${num(v)} kcal`}>
            <div className="grafico-barra" style={{ height: `${(v / max) * 100}%`, background: v ? (fuera ? 'var(--accent3)' : 'var(--accent)') : 'transparent' }} />
            {dias.length <= 7 && <small>{fechaCorta(f).split(' ')[0]}</small>}
          </div>
        )
      })}
    </div>
  )
}
