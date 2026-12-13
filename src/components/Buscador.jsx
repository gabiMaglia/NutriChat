import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { aporte } from '../lib/nutricion'
import { num } from '../lib/fechas'
import { ArrowLeft, Camera, Info, Loader, Minus, Plus, Search, X } from 'lucide-react'
import { Modal, toast } from './ui'
import NuevoAlimento from './NuevoAlimento'
import FichaAlimento from './FichaAlimento'

// Buscador de alimentos de una comida. Se arma un "plato" (carrito) con uno o
// varios alimentos y se guarda todo junto. Igual que en ACTIVA2: sin buscar
// muestra lo que más cargás en esa comida, y la cantidad viene precargada con
// la que usás siempre.
export default function Buscador({ etapa, onGuardar, onCerrar, textoBoton }) {
  const [q, setQ] = useState('')
  const [resultados, setResultados] = useState(null)
  const [frecuentes, setFrecuentes] = useState([])
  const [elegido, setElegido] = useState(null)        // alimento al que se le está poniendo cantidad
  const [plato, setPlato] = useState([])
  const [guardando, setGuardando] = useState(false)
  const [creando, setCreando] = useState(false)
  const [camara, setCamara] = useState(null)
  const [analizando, setAnalizando] = useState(false)
  const [sinEncontrar, setSinEncontrar] = useState([])
  const [cats, setCats] = useState([])
  const [cat, setCat] = useState(null)               // categoría elegida para recorrer
  const [porCategoria, setPorCategoria] = useState(null)
  const inputFoto = useRef(null)

  useEffect(() => {
    api.frecuentes(etapa.tipo).then(r => setFrecuentes(r.top || [])).catch(() => {})
    api.camaraEstado().then(setCamara).catch(() => {})
    api.categorias().then(setCats).catch(() => {})
  }, [etapa.tipo])

  useEffect(() => {
    if (!cat) { setPorCategoria(null); return }
    setPorCategoria(undefined)
    api.alimentos('', { categoria_id: cat.id, per_page: 80 }).then(r => setPorCategoria(r.data)).catch(() => setPorCategoria([]))
  }, [cat])

  useEffect(() => {
    if (q.trim().length < 2) { setResultados(null); return }
    let vigente = true
    const id = setTimeout(() => {
      api.alimentos(q.trim()).then(r => vigente && setResultados(r.data)).catch(() => vigente && setResultados([]))
    }, 250)
    return () => { vigente = false; clearTimeout(id) }
  }, [q])

  const totalPlato = useMemo(() => plato.reduce((t, it) => {
    const a = aporte(it.alimento, it.cantidad_g)
    return { cal: t.cal + a.cal, prot: t.prot + a.prot, carb: t.carb + a.carb, gras: t.gras + a.gras }
  }, { cal: 0, prot: 0, carb: 0, gras: 0 }), [plato])

  const sumar = (alimento, cantidad_g) => {
    setPlato(p => [...p, { alimento, cantidad_g }])
    setElegido(null)
    setQ('')
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      await onGuardar(plato.map(it => ({ alimento_id: it.alimento.id, cantidad_g: Math.round(it.cantidad_g * 10) / 10 })), plato)
    } catch (e) {
      toast(e.message, true)
      setGuardando(false)
    }
  }

  const sacarFoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setAnalizando(true)
    try {
      const r = await api.reconocer(await achicarImagen(file))
      // Cada cosa detectada trae varias opciones de la base (la primera es la
      // más probable): se puede cambiar desde el plato, como en ACTIVA2.
      const encontrados = r.items.filter(it => it.alimento)
      setPlato(p => [...p, ...encontrados.map(it => ({
        alimento: it.alimento, cantidad_g: it.cantidad_g, detectado: it.detectado,
        confianza: it.confianza, candidatos: it.candidatos || [],
      }))])
      setSinEncontrar(r.items.filter(it => !it.alimento).map(it => it.detectado))
      setCamara(c => c ? { ...c, usadas_hoy: r.usadas_hoy ?? c.usadas_hoy, limite: r.limite ?? c.limite } : c)
      toast(`Detecté ${r.items.length} alimento${r.items.length === 1 ? '' : 's'}. Revisá que sean esos y las cantidades.`)
    } catch (err) {
      toast(err.message, true)
    } finally {
      setAnalizando(false)
    }
  }

  if (creando) {
    return (
      <Modal titulo="Nuevo alimento" onCerrar={() => setCreando(false)}>
        <NuevoAlimento nombreInicial={q} onCreado={(a) => { setCreando(false); setElegido(a) }} />
      </Modal>
    )
  }

  const lista = resultados ?? (cat ? (porCategoria || []) : frecuentes)
  const fotosQuedan = camara?.activo ? Math.max(0, (camara.limite ?? 0) - (camara.usadas_hoy ?? 0)) : 0
  const pie = plato.length > 0 && (
    <button className="btn btn-primario ancho" onClick={guardar} disabled={guardando}>
      {guardando ? 'Guardando…' : `${textoBoton || 'Agregar a ' + etapa.label} · ${num(totalPlato.cal)} kcal`}
    </button>
  )

  return (
    <Modal titulo={etapa.label} onCerrar={onCerrar} pie={pie}>
      {elegido
        ? <Cantidad alimento={elegido} onListo={sumar} onVolver={() => setElegido(null)} />
        : <>
          <div className="buscador-barra">
            <label className="buscador-campo">
              <Search size={18} />
              <input className="buscador-input" autoFocus placeholder="Buscar alimento…" value={q} onChange={e => setQ(e.target.value)} />
            </label>
            {camara?.activo && (
              <button className="btn-icono grande" title={`Reconocer por foto · te quedan ${fotosQuedan} hoy`} aria-label="Reconocer por foto" disabled={analizando || fotosQuedan === 0} onClick={() => inputFoto.current?.click()}>
                {analizando ? <Loader size={20} className="girando" /> : <Camera size={20} />}
              </button>
            )}
            <input ref={inputFoto} type="file" accept="image/*" capture="environment" hidden onChange={sacarFoto} />
          </div>
          {camara && !resultados && !cat && plato.length === 0 && (
            <BannerFoto activo={camara.activo} quedan={fotosQuedan} limite={camara.limite} etapa={etapa} frecuentes={frecuentes}
              analizando={analizando} onSacar={() => inputFoto.current?.click()} />
          )}
          {camara?.activo && analizando && plato.length > 0 && <div className="ayuda fotos-quedan"><Loader size={13} className="girando" /> Mirando la foto…</div>}

          {plato.length > 0 && (
            <div className="plato">
              <div className="etiqueta plato-titulo">En el plato</div>
              {plato.map((it, n) => (
                <div className="fila-alimento" key={n}>
                  <div className="fa-info">
                    {it.candidatos?.length > 1
                      ? <select className="select-candidato" value={it.alimento.id} aria-label={`Qué es “${it.detectado}”`}
                          onChange={e => setPlato(p => p.map((x, k) => k === n ? { ...x, alimento: x.candidatos.find(c => String(c.id) === e.target.value) } : x))}>
                          {it.candidatos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                        </select>
                      : <div className="fa-nombre">{it.alimento.nombre}</div>}
                    {it.detectado && <div className="fa-detalle foto-detectado">📷 “{it.detectado}”{it.confianza === 'baja' && <span className="chip-mini">revisalo</span>}</div>}
                    <div className="fa-detalle">
                      <input type="number" inputMode="decimal" className="input-mini" value={it.cantidad_g}
                        onChange={e => setPlato(p => p.map((x, k) => k === n ? { ...x, cantidad_g: Number(e.target.value) } : x))} /> g
                    </div>
                  </div>
                  <div className="fa-kcal">{num(aporte(it.alimento, it.cantidad_g).cal)} kcal</div>
                  <button className="btn-icono" onClick={() => setPlato(p => p.filter((_, k) => k !== n))} aria-label="Quitar"><X size={16} /></button>
                </div>
              ))}
              {sinEncontrar.length > 0 && (
                <div className="aviso">No encontré en la base: {sinEncontrar.join(', ')}. Buscalos a mano.</div>
              )}
            </div>
          )}

          {!resultados && cats.length > 0 && (
            <div className="chips-categorias">
              <button className={'chip' + (!cat ? ' activo' : '')} onClick={() => setCat(null)}>⭐ Lo tuyo</button>
              {cats.map(c => <button key={c.id} className={'chip' + (cat?.id === c.id ? ' activo' : '')} onClick={() => setCat(c)}>{c.icono} {c.nombre}</button>)}
            </div>
          )}
          <div className="lista-titulo">{resultados ? `${resultados.length} resultado${resultados.length === 1 ? '' : 's'}`
            : cat ? (porCategoria === undefined ? 'Cargando…' : `${cat.nombre} · ${(porCategoria || []).length}`)
            : !frecuentes.length ? 'Escribí al menos 2 letras o elegí una categoría'
            : frecuentes.every(a => a.sugerido) ? `Para empezar: lo típico de ${etapa?.label?.toLowerCase() || 'esta comida'}`
            : 'Lo que más cargás'}</div>
          <div className="lista">
            {lista.map(a => (
              <button key={a.id} className="item-alimento" onClick={() => setElegido(a)}>
                <span className="ia-icono">{a.categoria_icono || '🍽️'}</span>
                <span className="ia-texto">
                  <b>{a.nombre}</b>
                  <small>{num(a.calorias)} kcal · P {num(a.proteinas_g, 1)} · C {num(a.carbohidratos_g, 1)} · G {num(a.grasas_g, 1)} <i>por 100 g</i>{a.coccion && <span className="chip-coccion">{COCCION[a.coccion] || a.coccion}</span>}</small>
                </span>
                <span className="ia-mas"><Plus size={20} /></span>
              </button>
            ))}
          </div>
          {resultados && (
            <button className="btn btn-secundario ancho" onClick={() => setCreando(true)}>
              ¿No está? Cargar “{q.trim()}” como alimento nuevo
            </button>
          )}
        </>}
    </Modal>
  )
}

// Lo que aparece en el plato según la comida en la que se entró a sacar la foto.
const PLATO_DE = {
  desayuno:     ['☕', '🥐', '🍓', '🧀', '🍞'],
  almuerzo:     ['🍗', '🥗', '🍚', '🥕', '🍅'],
  merienda:     ['🍵', '🍪', '🍎', '🥛', '🍌'],
  cena:         ['🐟', '🥦', '🥔', '🍋', '🥬'],
  pre_entreno:  ['🍌', '🥜', '🍞', '🍯', '🍓'],
  post_entreno: ['🍳', '🍗', '🍠', '🥑', '🥛'],
  permitidos:   ['🍫', '🍦', '🍕', '🍩', '🍟'],
}
// Íconos de categoría que no dicen nada como comida.
const GENERICOS = new Set(['🛒', '🍽️', '🍽'])

/** Cinco cosas para el plato: lo que más carga en ESA comida (no en otras) y, si falta, lo típico. */
function comidaDelPlato(tipo, frecuentes = []) {
  const propios = [...new Set(frecuentes.filter(a => !a.de_otra_comida).map(a => a.categoria_icono).filter(i => i && !GENERICOS.has(i)))].slice(0, 5)
  const tipicos = PLATO_DE[tipo] || PLATO_DE.almuerzo
  const items = propios.length >= 3 ? [...propios, ...tipicos.filter(t => !propios.includes(t))].slice(0, 5) : tipicos
  return { items, propio: propios.length >= 3 }
}

// La acción principal del buscador (visionHeroHTML de ACTIVA2): el plato
// vacío con los cubiertos. Al pasar por arriba (en el celular, al aparecer)
// el plato se llena con la comida en la que se está cargando. Sin la IA
// conectada queda a la vista como "muy pronto"; con la clave se activa solo.
function BannerFoto({ activo, quedan, limite, analizando, onSacar, etapa, frecuentes }) {
  const { items, propio } = useMemo(() => comidaDelPlato(etapa?.tipo, frecuentes), [etapa?.tipo, frecuentes])
  const [lleno, setLleno] = useState(false)
  // Sin mouse (celular) no hay "pasar por arriba": se llena solo al aparecer.
  useEffect(() => {
    if (!window.matchMedia?.('(hover: none)').matches) return
    const id = setTimeout(() => setLleno(true), 500)
    return () => clearTimeout(id)
  }, [])

  if (activo && quedan <= 0) {
    return (
      <div className="banner-foto agotado">
        <b>📷 Llegaste al límite de fotos por hoy</b>
        <small>Mañana se renueva. Mientras tanto, buscá el alimento acá arriba.</small>
      </div>
    )
  }
  const nombreComida = (etapa?.label || 'comida').toLowerCase()
  return (
    <div className="banner-foto-caja">
      <button className={'banner-foto' + (activo ? '' : ' pronto') + (lleno ? ' lleno' : '')}
        onClick={activo ? onSacar : () => setLleno(l => !l)}
        disabled={analizando} aria-disabled={!activo}
        aria-label={activo ? 'Sacar foto a la comida' : 'Foto del plato: muy pronto'}>
        <span className="plato-comida" aria-hidden="true">
          {items.map((e, i) => <i key={e + i} style={{ '--n': i }}>{e}</i>)}
        </span>
        {!activo && <span className="chip-pronto">Muy pronto</span>}
        <span className="banner-texto">
          {analizando ? <Loader size={30} className="girando" /> : <Camera size={30} />}
          <b>{analizando ? 'Mirando la foto…' : 'Sacar foto a la comida'}</b>
          <small>{activo ? `Te digo qué hay en el plato · te quedan ${quedan} de ${limite} hoy` : 'Le sacás una foto al plato y te digo qué tiene'}</small>
        </span>
        <span className="banner-pie">{propio ? `Tu ${nombreComida} de siempre` : `Una idea de ${nombreComida}`}</span>
      </button>
      {activo && <p className="ayuda banner-foto-nota">Sacale foto al plato: no a personas ni documentos. La foto se analiza con un servicio externo y no se guarda.</p>}
    </div>
  )
}

// Medidas de referencia de ACTIVA2 (grupo-editor.html), en gramos.
const MEDIDAS = [['🥄 Cdita', 5], ['🥄 Cda', 15], ['🥛 ½ taza', 100], ['🥛 Taza', 200]]
const MANO = [['✊ Puño', 150], ['✋ Palma', 110], ['🤲 Puñado', 30], ['👍 Pulgar', 15]]
const COCCION = { crudo: '🥗 Crudo', hervido: '💧 Hervido', plancha: '🔥 Plancha', horno: '🔥 Horno', frito: '🍳 Frito', vapor: '♨️ Vapor', salteado: '🍳 Salteado' }

// Plato dividido en 6 porciones (cada una ≈ 50 g): se toca para fijar la cantidad.
function PlatoSeis({ porciones, onElegir }) {
  const cx = 50, cy = 50, r = 46
  return (
    <svg viewBox="0 0 100 100" width="84" height="84" className="plato-seis" role="group" aria-label="Plato en 6 porciones">
      {Array.from({ length: 6 }, (_, i) => {
        const a0 = (-90 + i * 60) * Math.PI / 180, a1 = (-90 + (i + 1) * 60) * Math.PI / 180
        const d = `M${cx} ${cy} L${(cx + r * Math.cos(a0)).toFixed(2)} ${(cy + r * Math.sin(a0)).toFixed(2)} A${r} ${r} 0 0 1 ${(cx + r * Math.cos(a1)).toFixed(2)} ${(cy + r * Math.sin(a1)).toFixed(2)} Z`
        return <path key={i} d={d} className={i < porciones ? 'on' : ''} onClick={() => onElegir(i + 1)}><title>{(i + 1) * 50} g</title></path>
      })}
    </svg>
  )
}

// Elegir cuánto: en gramos o, si el alimento tiene, en unidades (1 huevo = 50 g).
function Cantidad({ alimento, onListo, onVolver }) {
  const [ficha, setFicha] = useState(false)
  const porUnidad = Number(alimento.gramos_por_unidad) || 0
  const [modo, setModo] = useState(porUnidad ? 'unidad' : 'g')
  const usual = Number(alimento.cantidad_usual) || 0
  const [valor, setValor] = useState(
    porUnidad ? (usual ? Math.round((usual / porUnidad) * 2) / 2 || 1 : 1) : (usual || 100)
  )
  const gramos = modo === 'unidad' ? valor * porUnidad : valor
  const a = aporte(alimento, gramos)
  const rapidos = modo === 'unidad' ? [0.5, 1, 2, 3] : [50, 100, 150, 200]

  return (
    <div className="cantidad">
      <button className="link" onClick={onVolver}><ArrowLeft size={16} /> Volver</button>
      <div className="cantidad-titulo marmol">
        <span className="etiqueta">Cantidad</span>
        <h2>{alimento.nombre}</h2>
      </div>
      {porUnidad > 0 && (
        <div className="opciones-fila">
          <button className={'opcion' + (modo === 'unidad' ? ' activa' : '')} onClick={() => { setModo('unidad'); setValor(1) }}>
            {alimento.nombre_unidad || 'unidad'} ({num(porUnidad)} g)
          </button>
          <button className={'opcion' + (modo === 'g' ? ' activa' : '')} onClick={() => { setModo('g'); setValor(100) }}>gramos</button>
        </div>
      )}
      <div className="cantidad-input">
        <button className="btn-icono grande" onClick={() => setValor(v => Math.max(0, +(v - (modo === 'unidad' ? 0.5 : 10)).toFixed(1)))} aria-label="Menos"><Minus size={18} /></button>
        <input type="number" inputMode="decimal" value={valor} onChange={e => setValor(Number(e.target.value))} />
        <span>{modo === 'unidad' ? (alimento.nombre_unidad || 'u') : 'g'}</span>
        <button className="btn-icono grande" onClick={() => setValor(v => +(v + (modo === 'unidad' ? 0.5 : 10)).toFixed(1))} aria-label="Más"><Plus size={18} /></button>
      </div>
      <div className="opciones-fila chips">
        {rapidos.map(r => <button key={r} className={'chip' + (valor === r ? ' activo' : '')} onClick={() => setValor(r)}>{r}{modo === 'g' ? ' g' : ''}</button>)}
      </div>
      {modo === 'g' && <>
        <div className="medidas">
          <span className="etiqueta">Medidas caseras</span>
          <div className="opciones-fila chips">{MEDIDAS.map(([l, g]) => <button key={l} className={'chip' + (valor === g ? ' activo' : '')} onClick={() => setValor(g)}>{l} <small>{g} g</small></button>)}</div>
          <span className="etiqueta">Con la mano</span>
          <div className="opciones-fila chips">{MANO.map(([l, g]) => <button key={l} className={'chip' + (valor === g ? ' activo' : '')} onClick={() => setValor(g)}>{l} <small>{g} g</small></button>)}</div>
        </div>
        <div className="plato-referencia">
          <PlatoSeis porciones={Math.min(6, Math.round(valor / 50))} onElegir={(n) => setValor(n * 50)} />
          <p>Plato dividido en 6<br />cada porción ≈ 50 g<br /><small>tocá para fijar la cantidad</small></p>
        </div>
      </>}
      <div className="aporte">
        <div><b>{num(a.cal)}</b><small>kcal</small></div>
        <div><b>{num(a.prot, 1)}</b><small>prot</small></div>
        <div><b>{num(a.carb, 1)}</b><small>carbos</small></div>
        <div><b>{num(a.gras, 1)}</b><small>grasas</small></div>
      </div>
      <button className="btn btn-primario ancho" disabled={!(gramos > 0)} onClick={() => onListo(alimento, gramos)}>
        Sumar al plato
      </button>
      <button className="link ver-ficha" onClick={() => setFicha(f => !f)}><Info size={15} /> {ficha ? 'Ocultar ficha completa' : 'Ver ficha completa: vitaminas y minerales'}</button>
      {ficha && <FichaAlimento id={alimento.id} gramos={gramos} />}
    </div>
  )
}

// Igual que visionAchicar() de ACTIVA2: la foto viaja chica (~150 KB).
function achicarImagen(file, maxLado = 1024, calidad = 0.72) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const escala = Math.min(1, maxLado / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * escala)
      c.height = Math.round(img.height * escala)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      resolve(c.toDataURL('image/jpeg', calidad))
    }
    img.onerror = () => reject(new Error('No se pudo leer la imagen'))
    img.src = URL.createObjectURL(file)
  })
}
