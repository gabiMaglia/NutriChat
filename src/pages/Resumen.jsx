import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { PATRONES, etapa } from '../lib/nutricion'
import { aStr, fechaCorta, fechaLarga, hoyStr, num, sumarDias } from '../lib/fechas'
import { ChartColumn, ChevronDown, Droplet } from 'lucide-react'
import { Macro, Vacio, toast } from '../components/ui'

// El resumen de ACTIVA2 (NutricionController::resumen): promedios del
// período, adherencia a la meta, patrón de macros y calidad de la dieta.
export default function Resumen() {
  const [periodo, setPeriodo] = useState('semana')
  const [r, setR] = useState(null)

  useEffect(() => {
    if (periodo === 'historial') return
    setR(null)
    api.resumen({ periodo, fecha: hoyStr() }).then(setR).catch(e => toast(e.message, true))
  }, [periodo])

  return (
    <div className="pagina">
      <header className="cabecera marmol"><div><div className="saludo">Cómo venís</div><h1>Resumen</h1></div></header>

      <div className="segmentos">
        {[['semana', '7 días'], ['mes', 'Este mes'], ['historial', 'Historial']].map(([v, l]) => (
          <button key={v} className={'segmento' + (periodo === v ? ' activo' : '')} onClick={() => setPeriodo(v)}>{l}</button>
        ))}
      </div>

      {periodo === 'historial' ? <Historial /> : !r ? <div className="spinner centrado" /> : r.dias_con_registro === 0
        ? <Vacio icono={ChartColumn}>Todavía no hay comidas cargadas en este período.</Vacio>
        : <Contenido r={r} />}
    </div>
  )
}

function Contenido({ r }) {
  const p = r.promedios
  const obj = r.objetivo || {}
  const patron = PATRONES[r.patron]

  return <>
    {r.conclusion && (
      <section className={'tarjeta conclusion ' + (r.conclusion.tono || '')}>
        <p>{r.conclusion.texto}</p>
        {r.conclusion.recomendaciones?.length > 0 && <ul>{r.conclusion.recomendaciones.map((t, i) => <li key={i}>{t}</li>)}</ul>}
      </section>
    )}

    <div className="grilla-2">
      <div className="stat tenida" style={{ '--tinte': 'var(--c-durazno)' }}><span className="etiqueta">Promedio</span><span className="cifra">{num(p.calorias)} <small>kcal</small></span></div>
      <div className="stat tenida" style={{ '--tinte': 'var(--c-lavanda)' }}><span className="etiqueta">Días anotados</span><span className="cifra">{r.dias_con_registro}<small> / {r.dias_periodo}</small></span></div>
    </div>

    <section className="tarjeta">
      <div className="titulo-con-accion">
        <span className="etiqueta">Calorías por día</span>
        {r.dias_en_objetivo !== null && <span className="ayuda">{r.dias_en_objetivo} en meta (±10%)</span>}
      </div>
      <Grafico serie={r.serie} desde={r.desde} hasta={r.hasta} meta={Number(obj.calorias_meta) || 0} />
    </section>

    <section className="tarjeta">
      <span className="etiqueta">Macros promedio</span>
      <div className="macros" style={{ marginTop: 12 }}>
        <Macro label="Proteína" valor={p.proteinas_g} meta={Number(obj.proteinas_g) || 0} color="var(--prot)" />
        <Macro label="Carbos" valor={p.carbohidratos_g} meta={Number(obj.carbohidratos_g) || 0} color="var(--carb)" />
        <Macro label="Grasas" valor={p.grasas_g} meta={Number(obj.grasas_g) || 0} color="var(--gras)" />
      </div>
      {r.distribucion_macros && (
        <div className="distribucion">
          <div style={{ flex: r.distribucion_macros.prot_pct, background: 'var(--prot)' }}>{r.distribucion_macros.prot_pct}%</div>
          <div style={{ flex: r.distribucion_macros.carb_pct, background: 'var(--carb)' }}>{r.distribucion_macros.carb_pct}%</div>
          <div style={{ flex: r.distribucion_macros.gras_pct, background: 'var(--gras)' }}>{r.distribucion_macros.gras_pct}%</div>
        </div>
      )}
      {patron && <p className="ayuda">Patrón predominante: <b style={{ color: patron.color }}>{patron.label}</b></p>}
    </section>

    {r.calidad && (
      <section className="tarjeta">
        <span className="etiqueta">Calidad de lo que comés</span>
        <div className="stats chicos" style={{ marginTop: 12 }}>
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
            <div className="grafico-barra" style={{ height: `${(v / max) * 100}%`, background: v ? (fuera ? 'var(--negative)' : 'var(--primary)') : 'transparent' }} />
            {dias.length <= 7 && <small>{fechaCorta(f).split(' ')[0]}</small>}
          </div>
        )
      })}
    </div>
  )
}

// Historial de los últimos 30 días (renderHistorial de ACTIVA2): cada día
// con su total, y al tocarlo, qué se comió en cada comida.
function Historial() {
  const [h, setH] = useState(null)
  const [abierto, setAbierto] = useState(null)
  useEffect(() => { api.historial(30).then(setH).catch(e => toast(e.message, true)) }, [])

  if (!h) return <div className="spinner centrado" />
  if (!h.dias.length) return <Vacio icono={ChartColumn}>No hay comidas cargadas en los últimos 30 días.</Vacio>

  return (
    <div className="historial">
      {h.dias.map(d => {
        const abre = abierto === d.fecha
        return (
          <section className={'tarjeta dia-historial' + (abre ? ' abierto' : '')} key={d.fecha}>
            <button className="dia-cabecera" onClick={() => setAbierto(abre ? null : d.fecha)} aria-expanded={abre}>
              <span className="dia-fecha"><b>{fechaLarga(d.fecha)}</b>
                <small>P {num(d.proteinas)} · C {num(d.carbohidratos)} · G {num(d.grasas)}{d.agua_ml > 0 && <> · <Droplet size={11} /> {num(d.agua_ml / 1000, 1)} l</>}</small></span>
              <span className="dia-kcal">{num(d.calorias)} <small>kcal</small></span>
              <ChevronDown size={18} className="dia-flecha" />
            </button>
            {abre && d.comidas.map(c => {
              const e = etapa(c.tipo)
              return (
                <div className="dia-comida" key={c.tipo} style={{ '--tinte': e.color }}>
                  <div className="dia-comida-titulo"><e.icono size={15} color={e.color} /> <b>{e.label}</b><span>{num(c.calorias)} kcal</span></div>
                  {c.alimentos.map((a, i) => (
                    <div className="dia-alimento" key={i}><span>{a.nombre}{a.grupo && <small> · {a.grupo}</small>}</span><span>{num(a.cantidad_g)} g · {num(a.calorias)} kcal</span></div>
                  ))}
                </div>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}
