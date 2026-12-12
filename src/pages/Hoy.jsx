import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/Auth'
import { api } from '../lib/api'
import { ETAPAS, PATRONES, clasificarPatron, metasDe, totalesDe } from '../lib/nutricion'
import { fechaLarga, hoyStr, num, sumarDias } from '../lib/fechas'
import { Barra, Macro, Modal, toast } from '../components/ui'
import Buscador from '../components/Buscador'

const PRINCIPALES = ['desayuno', 'almuerzo', 'merienda', 'cena']
const CLAVE_EXTRAS = 'nutrichat_etapas_extra'

export default function Hoy() {
  const { perfil } = useAuth()
  const metas = metasDe(perfil?.objetivo_activo)
  const [fecha, setFecha] = useState(hoyStr())
  const [dia, setDia] = useState(undefined)            // undefined = cargando, null = día vacío
  const [grupos, setGrupos] = useState([])
  const [buscador, setBuscador] = useState(null)       // etapa abierta en el buscador
  const [elegirGrupo, setElegirGrupo] = useState(null) // etapa a la que se le carga un grupo
  const [sugerencia, setSugerencia] = useState(null)   // { etapa, alimentos, nombre }
  const [extras, setExtras] = useState(() => JSON.parse(localStorage.getItem(CLAVE_EXTRAS) || '[]'))

  const cargar = useCallback(async () => {
    try { setDia(await api.dia(fecha)) } catch (e) { toast(e.message, true); setDia(null) }
  }, [fecha])

  useEffect(() => { setDia(undefined); cargar() }, [cargar])
  useEffect(() => { api.grupos().then(setGrupos).catch(() => {}) }, [])
  useEffect(() => { localStorage.setItem(CLAVE_EXTRAS, JSON.stringify(extras)) }, [extras])

  const comidas = useMemo(() => dia?.comidas || [], [dia])
  const todos = useMemo(() => comidas.flatMap(c => c.alimentos), [comidas])
  const tot = totalesDe(todos)
  const agua = Number(dia?.agua_ml || 0)
  const patron = PATRONES[clasificarPatron(tot.prot, tot.carb, tot.gras)]

  // Se ven las 4 comidas principales, las extra que la persona sumó y cualquiera que ya tenga algo.
  const visibles = ETAPAS.filter(e => PRINCIPALES.includes(e.tipo) || extras.includes(e.tipo) || comidas.some(c => c.tipo === e.tipo))
  const ocultas = ETAPAS.filter(e => !visibles.includes(e))

  const cambiarAgua = async (delta) => {
    const nuevo = Math.max(0, agua + delta)
    setDia(d => ({ ...(d || { comidas: [] }), agua_ml: nuevo }))
    try { await api.guardarAgua(fecha, nuevo); if (!dia) cargar() }
    catch (e) { toast(e.message, true); cargar() }
  }

  const agregar = async (etapa, alimentos, comboId) => {
    await api.agregarComida(fecha, { tipo: etapa.tipo, hora: etapa.hora, alimentos, combo_id: comboId })
    setBuscador(null)
    setElegirGrupo(null)
    await cargar()
    toast(`Agregado a ${etapa.label} ✓`)
    // ¿Esta comida ya se repitió lo suficiente como para guardarla como grupo?
    if (!comboId && alimentos.length > 1) {
      const r = await api.sugerirGrupo(etapa.tipo, alimentos.map(a => a.alimento_id)).catch(() => null)
      if (r?.sugerir) setSugerencia({ etapa, alimentos, nombre: r.nombre_sugerido, veces: r.veces })
    }
  }

  const quitar = async (filaId) => {
    try { await api.quitarAlimento(dia.id, filaId); cargar() } catch (e) { toast(e.message, true) }
  }
  const quitarGrupo = async (comboId) => {
    try { await api.quitarGrupo(dia.id, comboId); cargar() } catch (e) { toast(e.message, true) }
  }

  const guardarSugerencia = async () => {
    try {
      await api.crearGrupo({ nombre: sugerencia.nombre, etapa: sugerencia.etapa.tipo, alimentos: sugerencia.alimentos })
      setGrupos(await api.grupos())
      toast('Grupo guardado ⭐')
    } catch (e) { toast(e.message, true) }
    setSugerencia(null)
  }

  const calColor = tot.cal > metas.calorias_meta * 1.05 ? 'var(--red)' : 'var(--accent)'

  return (
    <div className="pagina">
      <header className="cabecera">
        <div>
          <div className="saludo">Hola, {perfil.nombre.split(' ')[0]}</div>
          <h1>{fecha === hoyStr() ? 'Hoy' : fechaLarga(fecha)}</h1>
        </div>
        <div className="fecha-nav">
          <button className="btn-icono" onClick={() => setFecha(sumarDias(fecha, -1))} aria-label="Día anterior">‹</button>
          <button className="btn-icono" onClick={() => setFecha(sumarDias(fecha, 1))} disabled={fecha >= hoyStr()} aria-label="Día siguiente">›</button>
        </div>
      </header>

      <section className="tarjeta resumen">
        <div className="resumen-top">
          <div>
            <span className="resumen-kcal" style={{ color: calColor }}>{num(tot.cal)}</span>
            <span className="resumen-meta"> / {num(metas.calorias_meta)} kcal</span>
          </div>
          {patron && todos.length > 0 && <span className="chip-patron" style={{ color: patron.color }}>{patron.emoji} {patron.label}</span>}
        </div>
        <Barra valor={tot.cal} meta={metas.calorias_meta} color={calColor} alto={8} />
        <div className="resumen-restan">
          {tot.cal <= metas.calorias_meta
            ? <>Te quedan <b>{num(metas.calorias_meta - tot.cal)} kcal</b></>
            : <>Te pasaste <b>{num(tot.cal - metas.calorias_meta)} kcal</b></>}
        </div>
        <div className="macros">
          <Macro label="Proteína" valor={tot.prot} meta={metas.proteinas_g} color="var(--accent)" />
          <Macro label="Carbos" valor={tot.carb} meta={metas.carbohidratos_g} color="var(--accent2)" />
          <Macro label="Grasas" valor={tot.gras} meta={metas.grasas_g} color="var(--accent3)" />
        </div>
      </section>

      <section className="tarjeta agua">
        <span className="agua-icono">💧</span>
        <div className="agua-info">
          <div><b>{(agua / 1000).toFixed(2).replace(/0$/, '')}</b> / {(metas.agua_ml / 1000).toFixed(1)} L</div>
          <Barra valor={agua} meta={metas.agua_ml} color="var(--cyan)" alto={5} />
        </div>
        <div className="agua-botones">
          <button className="chip" onClick={() => cambiarAgua(-250)} disabled={agua <= 0}>−</button>
          <button className="chip cyan" onClick={() => cambiarAgua(250)}>+250</button>
          <button className="chip cyan" onClick={() => cambiarAgua(500)}>+500</button>
        </div>
      </section>

      {dia === undefined ? <div className="spinner centrado" /> : visibles.map(etapa => {
        const comida = comidas.find(c => c.tipo === etapa.tipo)
        const t = totalesDe(comida?.alimentos)
        return (
          <section className="tarjeta etapa" key={etapa.tipo}>
            <div className="etapa-cabecera">
              <span className="etapa-emoji">{etapa.emoji}</span>
              <div className="etapa-titulo">
                <b>{etapa.label}</b>
                <small>{comida ? `${num(t.cal)} kcal · P ${num(t.prot)} · C ${num(t.carb)} · G ${num(t.gras)}` : 'Sin registrar'}</small>
              </div>
              {grupos.length > 0 && <button className="btn-icono" title="Cargar un grupo" onClick={() => setElegirGrupo(etapa)}>⭐</button>}
              <button className="btn-agregar" onClick={() => setBuscador(etapa)} aria-label={`Agregar a ${etapa.label}`}>+</button>
            </div>
            {comida && <ListaComida alimentos={comida.alimentos} onQuitar={quitar} onQuitarGrupo={quitarGrupo} />}
          </section>
        )
      })}

      {ocultas.length > 0 && (
        <div className="mas-etapas">
          <span>Sumar:</span>
          {ocultas.map(e => <button key={e.tipo} className="chip" onClick={() => setExtras([...extras, e.tipo])}>{e.emoji} {e.label}</button>)}
        </div>
      )}

      {buscador && <Buscador etapa={buscador} onCerrar={() => setBuscador(null)} onGuardar={(al) => agregar(buscador, al)} />}

      {elegirGrupo && (
        <Modal titulo={`⭐ Grupo para ${elegirGrupo.label}`} onCerrar={() => setElegirGrupo(null)}>
          <div className="lista">
            {[...grupos].sort((a, b) => (b.etapa === elegirGrupo.tipo) - (a.etapa === elegirGrupo.tipo)).map(g => {
              const kcal = g.alimentos.reduce((s, a) => s + a.calorias * a.cantidad_g / 100, 0)
              return (
                <button key={g.id} className="item-alimento"
                  onClick={() => agregar(elegirGrupo, g.alimentos.map(a => ({ alimento_id: a.alimento_id, cantidad_g: a.cantidad_g })), g.id).catch(e => toast(e.message, true))}>
                  <span className="ia-icono">⭐</span>
                  <span className="ia-texto"><b>{g.nombre}</b><small>{g.alimentos.length} alimentos · {num(kcal)} kcal</small></span>
                  <span className="ia-mas">+</span>
                </button>
              )
            })}
          </div>
        </Modal>
      )}

      {sugerencia && (
        <Modal titulo="⭐ ¿Lo guardamos como grupo?" onCerrar={() => setSugerencia(null)}
          pie={<div className="acciones">
            <button className="btn btn-secundario" onClick={() => setSugerencia(null)}>Ahora no</button>
            <button className="btn btn-primario" onClick={guardarSugerencia}>Guardar</button>
          </div>}>
          <p className="ayuda">Ya cargaste esta misma comida {sugerencia.veces} veces. Guardala y la próxima la sumás de un toque.</p>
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
            <div className="fa-info"><div className="fa-nombre">⭐ {g.nombre || 'Grupo'}</div>
              <div className="fa-detalle">{g.items.map(i => i.nombre).join(' · ')}</div></div>
            <div className="fa-kcal">{num(totalesDe(g.items).cal)} kcal</div>
            <button className="btn-icono" onClick={() => onQuitarGrupo(id)} aria-label="Quitar grupo">✕</button>
          </div>
        </div>
      ))}
      {sueltos.map(a => (
        <div className="fila-alimento" key={a.comida_alimento_id}>
          <div className="fa-info"><div className="fa-nombre">{a.nombre}</div><div className="fa-detalle">{num(a.cantidad_g)} g</div></div>
          <div className="fa-kcal">{num(a.calorias_real)} kcal</div>
          <button className="btn-icono" onClick={() => onQuitar(a.comida_alimento_id)} aria-label={`Quitar ${a.nombre}`}>✕</button>
        </div>
      ))}
    </div>
  )
}
