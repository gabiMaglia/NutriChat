// Fechas en hora local (no UTC: a las 22 h en Argentina, toISOString ya es "mañana").

export function hoyStr() { return aStr(new Date()) }

export function aStr(d) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function sumarDias(fecha, n) {
  const d = new Date(fecha + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return aStr(d)
}

export function fechaLarga(fecha) {
  const d = new Date(fecha + 'T12:00:00')
  const s = d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function fechaCorta(fecha) {
  const d = new Date(fecha + 'T12:00:00')
  return d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' })
}

export const num = (n, dec = 0) => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: dec, minimumFractionDigits: 0 })
