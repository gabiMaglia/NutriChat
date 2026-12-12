import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../context/Auth'
import { api } from '../lib/api'
import { ETAPAS, PATRONES, clasificarPatron, etapa as etapaDe, metasDe, momentoDelDia, totalesDe } from '../lib/nutricion'
import { fechaLarga, hoyStr, num, sumarDias } from '../lib/fechas'
import { Check, ChevronLeft, ChevronRight, Droplet, Mail, Minus, Plus, Settings2, Star, X } from 'lucide-react'
import { Barra, IconoTenido, Macro, Modal, toast } from '../components/ui'
import Buscador from '../components/Buscador'

const PRINCIPALES = ['desayuno', 'almuerzo', 'merienda', 'cena']
const CLAVE_ACTIVAS = 'nutrichat_etapas_activas'
const CLAVE_EXTRAS = 'nutrichat_etapas_extra'   // versión anterior: solo las extra

// Qué comidas se muestran (etapasActivas de ACTIVA2). Por defecto las 4
// principales más las extra que se hayan sumado antes.
function activasGuardadas() {
  try {
    const a = JSON.parse(localStorage.getItem(CLAVE_ACTIVAS) || 'null')
    if (Array.isArray(a)) return a
    return [...PRINCIPALES, ...JSON.parse(localStorage.getItem(CLAVE_EXTRAS) || '[]')]
  } catch { return PRINCIPALES }
}

// "No me lo sugieras más": se recuerda por comida y combinación, como en ACTIVA2.
const claveNoGrupo = (tipo, ids) => 'nutrichat_nogrupo_' + tipo + '_' + [...ids].sort((a, b) => a - b).join('-')
const yaDijoQueNo = (tipo, ids) => { try { return !!localStorage.getItem(claveNoGrupo(tipo, ids)) } catch { return false } }

// Recomendación del día (recomendacionHTML de ACTIVA2): según lo que falta de la meta.
function recomendacion(tot, metas) {
  const faltaProt = Math.round((metas.proteinas_g || 0) - tot.prot)
  const faltaCal = Math.round((metas.calorias_meta || 0) - tot.cal)
  if (faltaProt >= 15) return { icono: '🥩', texto: <>Te faltan <b>{num(faltaProt)} g de proteína</b> para tu meta.</>, extra: 'Opciones rápidas: pechuga de pollo, huevos, atún, yogur griego o legumbres.' }
  if (faltaCal >= 250) return { icono: '🍽️', texto: <>Te faltan <b>{num(faltaCal)} kcal</b> para tu meta de hoy.</>, extra: 'Sumá una colación balanceada con proteína y carbohidratos.' }
  if (faltaCal <= -150) return { icono: '⚠️', texto: <>Te pasaste <b>{num(-faltaCal)} kcal</b> de tu meta.</>, extra: 'Si podés, compensá con una cena más liviana o algo de actividad.', tono: 'alerta' }
  return { icono: '✅', texto: '¡Vas muy bien! Estás cerca de tu meta del día.', tono: 'bien' }
}

export default function Hoy() {
  const { perfil, setPerfil } = useAuth()
  const metas = metasDe(perfil?.objetivo_activo)
  const [fecha, setFecha] = useState(hoyStr())
  const [dia, setDia] = useState(undefined)            // undefined = cargando, null = día vacío
  const [grupos, setGrupos] = useState([])
  const [buscador, setBuscador] = useState(null)       // etapa abierta en el buscador
  const [elegirGrupo, setElegirGrupo] = useState(null) // etapa a la que se le carga un grupo
  const [sugerencia, setSugerencia] = useState(null)   // { etapa, alimentos, nombre }
  const [activas, setActivas] = useState(activasGuardadas)
  const [eligiendoComidas, setEligiendoComidas] = useState(false)

  // Si se cambia de día antes de que llegue la respuesta, la vieja se descarta:
  // si no, se mostraría (y se guardaría el agua) en el día equivocado.
  const fechaActual = useRef(fecha)
  fechaActual.current = fecha
  const cargar = useCallback(async () => {
    const pedida = fecha
    try {
      const d = await api.dia(pedida)
      if (fechaActual.current === pedida) setDia(d)
    } catch (e) {
      if (fechaActual.current === pedida) { toast(e.message, true); setDia(null) }
    }
  }, [fecha])

  useEffect(() => { setDia(undefined); cargar() }, [cargar])
  useEffect(() => { api.grupos().then(setGrupos).catch(() => {}) }, [])
  useEffect(() => { localStorage.setItem(CLAVE_ACTIVAS, JSON.stringify(activas)) }, [activas])

  const comidas = useMemo(() => dia?.comidas || [], [dia])
  const todos = useMemo(() => comidas.flatMap(c => c.alimentos), [comidas])
  const tot = totalesDe(todos)
  const agua = Number(dia?.agua_ml || 0)
  const patron = PATRONES[clasificarPatron(tot.prot, tot.carb, tot.gras)]

  // Se ven las comidas que la persona eligió y cualquiera que ya tenga algo cargado.
  const visibles = ETAPAS.filter(e => activas.includes(e.tipo) || comidas.some(c => c.tipo === e.tipo))
  const ocultas = ETAPAS.filter(e => !visibles.includes(e))

  const cambiarAgua = async (delta) => {
    if (dia === undefined) return   // todavía no se sabe cuánta agua tiene este día
    const nuevo = Math.max(0, agua + delta)
    setDia(d => ({ ...(d || { comidas: [] }), agua_ml: nuevo }))
    try { await api.guardarAgua(fecha, nuevo); if (!dia) cargar() }
    catch (e) { toast(e.message, true); cargar() }
  }

  const agregar = async (etapa, alimentos, comboId, plato) => {
    await api.agregarComida(fecha, { tipo: etapa.tipo, hora: etapa.hora, alimentos, combo_id: comboId })
    setBuscador(null)
    setElegirGrupo(null)
    await cargar()
    toast(`Agregado a ${etapa.label}`)
    // ¿Esta comida ya se repitió lo suficiente como para guardarla como grupo?
    // Se pregunta una sola vez por combinación: si dice que no, no vuelve a molestar.
    const ids = alimentos.map(a => a.alimento_id)
    if (!comboId && alimentos.length > 1 && !yaDijoQueNo(etapa.tipo, ids)) {
      const r = await api.sugerirGrupo(etapa.tipo, ids).catch(() => null)
      if (r?.sugerir) setSugerencia({ etapa, alimentos, nombres: (plato || []).map(p => p.alimento.nombre), nombre: r.nombre_sugerido, veces: r.veces })
    }
  }

  const quitar = async (filaId) => {
    try { await api.quitarAlimento(dia.id, filaId); cargar() } catch (e) { toast(e.message, true) }
  }
  const quitarGrupo = async (comboId, comidaId) => {
    try { await api.quitarGrupo(dia.id, comboId, comidaId); cargar() } catch (e) { toast(e.message, true) }
  }

  const noSugerirMas = () => {
    try { localStorage.setItem(claveNoGrupo(sugerencia.etapa.tipo, sugerencia.alimentos.map(a => a.alimento_id)), '1') } catch { /* sin almacenamiento */ }
    setSugerencia(null)
    toast('Listo, no te la vuelvo a sugerir')
  }

  const guardarSugerencia = async () => {
    try {
      await api.crearGrupo({ nombre: sugerencia.nombre, etapa: sugerencia.etapa.tipo, alimentos: sugerencia.alimentos })
      setGrupos(await api.grupos())
      toast('Grupo guardado')
    } catch (e) { toast(e.message, true) }
    setSugerencia(null)
  }

  const pasado = tot.cal > metas.calorias_meta
  // La tarjeta principal se viste con el banner del momento del día; en días pasados, la noche.
  const esHoy = fecha === hoyStr()
  const momento = etapaDe(esHoy ? momentoDelDia() : 'cena')
  const pct = metas.calorias_meta > 0 ? Math.round((tot.cal / metas.calorias_meta) * 100) : 0
  const calColor = tot.cal > metas.calorias_meta * 1.05
    ? 'var(--negative)'
    : 'linear-gradient(90deg, #E8965A, #D4A848 45%, #9FE0BC)'
  const litros = (ml) => (ml / 1000).toLocaleString('es-AR', { maximumFractionDigits: 2 })

  return (
    <div className="pagina">
      <header className="cabecera marmol">
        <div>
          <div className="saludo">Hola, {perfil.nombre.split(' ')[0]}</div>
          <h1>{fecha === hoyStr() ? 'Hoy' : fechaLarga(fecha)}</h1>
        </div>
        <div className="fecha-nav">
          <button className="btn-icono" onClick={() => setFecha(sumarDias(fecha, -1))} aria-label="Día anterior"><ChevronLeft size={22} /></button>
          <button className="btn-icono" onClick={() => setFecha(sumarDias(fecha, 1))} disabled={fecha >= hoyStr()} aria-label="Día siguiente"><ChevronRight size={22} /></button>
        </div>
      </header>

      {perfil.bienvenida && (
        <section className="tarjeta bienvenida">
          <div className="bienvenida-titulo"><Mail size={18} /> <span className="etiqueta">Un mensaje para vos</span></div>
          <p>{perfil.bienvenida}</p>
          <button className="btn btn-primario ancho" onClick={() => {
            setPerfil({ ...perfil, bienvenida: null })
            api.bienvenidaLeida().catch(() => {})
          }}>¡Gracias, a empezar!</button>
        </section>
      )}

      <section className="tarjeta resumen hero" style={{ '--momento': `url(${momento.imagen})`, '--tinte': momento.color }}>
        <div className="resumen-top">
          <div>
            <span className="etiqueta">Consumidas</span>
            <span className="cifra cifra-xl">{num(tot.cal)}</span>
          </div>
          <div>
            <span className="etiqueta">{pasado ? 'Te pasaste' : 'Restan'}</span>
            <span className={'cifra cifra-xl ' + (pasado ? 'negativo' : 'positivo')}>{num(Math.abs(metas.calorias_meta - tot.cal))}</span>
          </div>
        </div>
        <Barra valor={tot.cal} meta={metas.calorias_meta} color={calColor} alto={10} />
        <div className="resumen-pie">
          <span>{pct}% de {num(metas.calorias_meta)} kcal</span>
          {patron && todos.length > 0 && <span className="chip-patron" style={{ color: patron.color }}>{patron.label}</span>}
        </div>
      </section>

      <section className="macros">
        <div className="stat tenida" style={{ '--tinte': 'var(--prot)' }}><Macro label="Proteína" valor={tot.prot} meta={metas.proteinas_g} color="var(--prot)" /></div>
        <div className="stat tenida" style={{ '--tinte': 'var(--carb)' }}><Macro label="Carbos" valor={tot.carb} meta={metas.carbohidratos_g} color="var(--carb)" /></div>
        <div className="stat tenida" style={{ '--tinte': 'var(--gras)' }}><Macro label="Grasas" valor={tot.gras} meta={metas.grasas_g} color="var(--gras)" /></div>
      </section>

      {esHoy && tot.cal > 0 && metas.calorias_meta > 0 && (() => {
        const r = recomendacion(tot, metas)
        return (
          <section className={'tarjeta recomendacion ' + (r.tono || '')}>
            <span className="rec-icono" aria-hidden="true">{r.icono}</span>
            <div><p>{r.texto}</p>{r.extra && <small>{r.extra}</small>}</div>
          </section>
        )
      })()}

      <section className="tarjeta agua">
        <IconoTenido icono={Droplet} color="#4D9FD6" />
        <div className="agua-info">
          <span className="etiqueta">Agua</span>
          <span className="cifra">{litros(agua)} <small>/ {litros(metas.agua_ml)} L</small></span>
          <Barra valor={agua} meta={metas.agua_ml} color="var(--agua)" alto={5} />
        </div>
        <div className="agua-botones">
          <button className="btn-icono grande" onClick={() => cambiarAgua(-250)} disabled={dia === undefined || agua <= 0} aria-label="Restar 250 ml"><Minus size={18} /></button>
          <button className="chip agua-chip" onClick={() => cambiarAgua(250)} disabled={dia === undefined}>+250</button>
        </div>
      </section>

      {dia === undefined ? <div className="spinner centrado" /> : visibles.map(etapa => {
        const comida = comidas.find(c => c.tipo === etapa.tipo)
        const t = totalesDe(comida?.alimentos)
        return (
          <section className={'tarjeta etapa' + (esHoy && etapa.tipo === momento.tipo ? ' actual' : '')} key={etapa.tipo} style={{ '--tinte': etapa.color }}>
            <div className={'etapa-cabecera' + (etapa.imagen ? ' con-imagen' : '')}
              onClick={e => { if (!e.target.closest('button')) setBuscador(etapa) }}
              style={etapa.imagen ? { '--img': `url(${etapa.imagen})`, '--base': etapa.base } : undefined}>
              {etapa.imagen
                ? <span className="medallon" aria-hidden="true" />
                : <IconoTenido icono={etapa.icono} color={etapa.color} />}
              <div className="etapa-titulo">
                <b>{etapa.label}{esHoy && etapa.tipo === momento.tipo && <span className="ahora">Ahora</span>}</b>
                <small>{comida ? `${num(t.cal)} kcal · P ${num(t.prot)} · C ${num(t.carb)} · G ${num(t.gras)}` : 'Sin registrar'}</small>
              </div>
              {grupos.length > 0 && <button className="btn-icono" title="Cargar un grupo" aria-label="Cargar un grupo" onClick={() => setElegirGrupo(etapa)}><Star size={19} /></button>}
              <button className="btn-agregar" onClick={() => setBuscador(etapa)} aria-label={`Agregar a ${etapa.label}`}><Plus size={20} /></button>
            </div>
            {comida && <ListaComida alimentos={comida.alimentos} onQuitar={quitar} onQuitarGrupo={(comboId) => quitarGrupo(comboId, comida.id)} />}
          </section>
        )
      })}

      <div className="mas-etapas">
        {ocultas.length > 0 && <span className="etiqueta">Sumar</span>}
        {ocultas.map(e => <button key={e.tipo} className="chip" onClick={() => setActivas([...activas, e.tipo])}><e.icono size={15} color={e.color} /> {e.label}</button>)}
        <button className="chip" onClick={() => setEligiendoComidas(true)}><Settings2 size={15} /> Elegir comidas</button>
      </div>

      {eligiendoComidas && (
        <Modal titulo="Qué comidas ves" onCerrar={() => setEligiendoComidas(false)}>
          <p className="ayuda">Elegí las comidas que hacés. Las que ya tienen algo cargado se ven igual.</p>
          <div className="opciones-lista">
            {ETAPAS.map(e => {
              const on = activas.includes(e.tipo)
              return (
                <button key={e.tipo} className={'opcion grande fila-opcion' + (on ? ' activa' : '')}
                  onClick={() => setActivas(on ? activas.filter(t => t !== e.tipo) : [...activas, e.tipo])}>
                  <e.icono size={18} color={e.color} />
                  <b>{e.label}</b>
                  <span className={'check' + (on ? ' on' : '')}>{on && <Check size={14} />}</span>
                </button>
              )
            })}
          </div>
        </Modal>
      )}

      {buscador && <Buscador etapa={buscador} onCerrar={() => setBuscador(null)} onGuardar={(al, plato) => agregar(buscador, al, null, plato)} />}

      {elegirGrupo && (
        <Modal titulo={`Grupo para ${elegirGrupo.label}`} onCerrar={() => setElegirGrupo(null)}>
          <div className="lista">
            {[...grupos].sort((a, b) => (b.etapa === elegirGrupo.tipo) - (a.etapa === elegirGrupo.tipo)).map(g => {
              const kcal = g.alimentos.reduce((s, a) => s + a.calorias * a.cantidad_g / 100, 0)
              return (
                <button key={g.id} className="item-alimento"
                  onClick={() => agregar(elegirGrupo, g.alimentos.map(a => ({ alimento_id: a.alimento_id, cantidad_g: a.cantidad_g })), g.id).catch(e => toast(e.message, true))}>
                  <IconoTenido icono={Star} color="#D4A848" size={18} className="ia-icono" />
                  <span className="ia-texto"><b>{g.nombre}</b><small>{g.alimentos.length} alimentos · {num(kcal)} kcal</small></span>
                  <span className="ia-mas"><Plus size={20} /></span>
                </button>
              )
            })}
          </div>
        </Modal>
      )}

      {sugerencia && (
        <Modal titulo="¿Lo guardamos como grupo?" onCerrar={() => setSugerencia(null)}
          pie={<div className="acciones">
            <button className="btn btn-secundario" onClick={noSugerirMas}>No, gracias</button>
            <button className="btn btn-primario" onClick={guardarSugerencia}>Guardar</button>
          </div>}>
          <p className="ayuda">Este {sugerencia.etapa.label.toLowerCase()} ya lo cargaste {sugerencia.veces} veces igual. Guardalo y la próxima lo sumás de un toque.</p>
          {sugerencia.nombres?.length > 0 && <p className="sug-lista">{sugerencia.nombres.join(' + ')}</p>}
          <label className="campo"><span>Nombre</span>
            <input value={sugerencia.nombre} onChange={e => setSugerencia({ ...sugerencia, nombre: e.target.value })} /></label>
        </Modal>
      )}
    </div>
  )
}

// Alimentos de una comida. Los que vinieron de un grupo se muestran juntos.
function ListaComida({ alimentos, onQuitar, onQuitarGrupo }) {
  const sueltos = alimentos.filter(a => !a.combo_id)
  const porGrupo = {}
  alimentos.filter(a => a.combo_id).forEach(a => { (porGrupo[a.combo_id] ||= { nombre: a.combo_nombre, items: [] }).items.push(a) })

  return (
    <div className="etapa-lista">
      {Object.entries(porGrupo).map(([id, g]) => (
        <div className="grupo-en-comida" key={id}>
          <div className="fila-alimento">
            <div className="fa-info"><div className="fa-nombre">{g.nombre || 'Grupo'}</div>
              <div className="fa-detalle">{g.items.map(i => i.nombre).join(' · ')}</div></div>
            <div className="fa-kcal">{num(totalesDe(g.items).cal)} kcal</div>
            <button className="btn-icono" onClick={() => onQuitarGrupo(id)} aria-label="Quitar grupo"><X size={16} /></button>
          </div>
        </div>
      ))}
      {sueltos.map(a => (
        <div className="fila-alimento" key={a.comida_alimento_id}>
          <div className="fa-info"><div className="fa-nombre">{a.nombre}</div><div className="fa-detalle">{num(a.cantidad_g)} g</div></div>
          <div className="fa-kcal">{num(a.calorias_real)} kcal</div>
          <button className="btn-icono" onClick={() => onQuitar(a.comida_alimento_id)} aria-label={`Quitar ${a.nombre}`}><X size={16} /></button>
        </div>
      ))}
    </div>
  )
}
