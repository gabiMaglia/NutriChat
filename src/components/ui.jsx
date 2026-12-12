import { useEffect, useState } from 'react'
import { num } from '../lib/fechas'

export function Barra({ valor, meta, color = 'var(--accent)', alto = 6 }) {
  const pct = meta > 0 ? Math.min(100, (valor / meta) * 100) : 0
  return (
    <div className="barra" style={{ height: alto }}>
      <div className="barra-relleno" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

export function Macro({ label, valor, meta, color }) {
  return (
    <div className="macro">
      <div className="macro-top">
        <span className="macro-label">{label}</span>
        <span className="macro-val"><b>{num(valor)}</b>/{num(meta)} g</span>
      </div>
      <Barra valor={valor} meta={meta} color={color} alto={5} />
    </div>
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
        <div className="modal-cabecera">
          <h2>{titulo}</h2>
          <button className="btn-icono" onClick={onCerrar} aria-label="Cerrar">✕</button>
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

export function Vacio({ icono = '🍽️', children }) {
  return <div className="vacio"><div className="vacio-icono">{icono}</div><div>{children}</div></div>
}
