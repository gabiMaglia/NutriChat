import { useEffect, useState } from 'react'
import { X, UtensilsCrossed } from 'lucide-react'
import { num } from '../lib/fechas'

export function Barra({ valor, meta, color = 'var(--primary)', alto = 6 }) {
  const pct = meta > 0 ? Math.min(100, (valor / meta) * 100) : 0
  return (
    <div className="barra" style={{ height: alto }}>
      <div className="barra-relleno" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

// Macro como en las tarjetas de spendApp: etiqueta arriba, cifra grande, barra.
export function Macro({ label, valor, meta, color }) {
  return (
    <div className="macro">
      <span className="etiqueta">{label}</span>
      <span className="cifra">{num(valor)}<small> / {num(meta)} g</small></span>
      <Barra valor={valor} meta={meta} color={color} alto={5} />
    </div>
  )
}

/** Ícono dentro de un cuadrado redondeado teñido con su color. */
export function IconoTenido({ icono: Icono, color, size = 20, className = 'icono-etapa' }) {
  return (
    <span className={className} style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
      <Icono size={size} strokeWidth={1.9} />
    </span>
  )
}

export function Modal({ titulo, onCerrar, children, pie }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar()
    document.addEventListener('keydown', esc)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = '' }
  }, [onCerrar])
  return (
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={titulo}>
        <div className="modal-cabecera marmol">
          <h2>{titulo}</h2>
          <button className="btn-icono" onClick={onCerrar} aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="modal-cuerpo">{children}</div>
        {pie && <div className="modal-pie">{pie}</div>}
      </div>
    </div>
  )
}

// Aviso flotante: toast('Guardado') desde cualquier lado.
let mostrar = () => {}
export const toast = (texto, error = false) => mostrar({ texto, error, id: Date.now() })

export function Toasts() {
  const [t, setT] = useState(null)
  useEffect(() => { mostrar = setT }, [])
  useEffect(() => {
    if (!t) return
    const id = setTimeout(() => setT(null), 2600)
    return () => clearTimeout(id)
  }, [t])
  if (!t) return null
  return <div className={'toast' + (t.error ? ' error' : '')} key={t.id}>{t.texto}</div>
}

export function Vacio({ icono: Icono = UtensilsCrossed, children }) {
  return <div className="vacio"><Icono size={36} strokeWidth={1.5} /><div>{children}</div></div>
}
