// Constantes y cálculos de la pantalla de nutrición (vienen de nutricion.html de ACTIVA2).
import { Coffee, Sun, CupSoda, Moon, Zap, Dumbbell, Cookie, Utensils } from 'lucide-react'

export const ETAPAS = [
  { tipo: 'desayuno',     label: 'Desayuno',     emoji: '🌅', hora: '08:00', icono: Coffee, color: '#E8965A', imagen: '/comidas/desayuno.webp', base: '#1F0F04' },
  { tipo: 'almuerzo',     label: 'Almuerzo',     emoji: '☀️', hora: '13:00', icono: Sun, color: '#8DB33A', imagen: '/comidas/almuerzo.webp', base: '#0C1604' },
  { tipo: 'merienda',     label: 'Merienda',     emoji: '🍵', hora: '17:00', icono: CupSoda, color: '#8B7CC4', imagen: '/comidas/merienda.webp', base: '#120D18' },
  { tipo: 'cena',         label: 'Cena',         emoji: '🌙', hora: '21:00', icono: Moon, color: '#4D9FD6', imagen: '/comidas/cena.webp', base: '#020916' },
  { tipo: 'pre_entreno',  label: 'Pre-entreno',  emoji: '⚡', hora: '10:00', icono: Zap, color: '#E8663A', imagen: '/comidas/pre_entreno.webp', base: '#120601' },
  { tipo: 'post_entreno', label: 'Post-entreno', emoji: '💪', hora: '12:00', icono: Dumbbell, color: '#3FB6C4', imagen: '/comidas/post_entreno.webp', base: '#011012' },
  { tipo: 'permitidos',   label: 'Permitidos',   emoji: '✅', hora: '15:00', icono: Cookie, color: '#5DAE3E', imagen: '/comidas/permitidos.webp', base: '#081203' },
]
export const etapa = (tipo) => ETAPAS.find(e => e.tipo === tipo) ?? { tipo, label: tipo, emoji: '🍽️', icono: Utensils, color: '#6E8BAA' }

/** Comida que corresponde a la hora: 5-11 desayuno, 11-16 almuerzo, 16-20 merienda, el resto cena. */
export function momentoDelDia(fecha = new Date()) {
  const h = fecha.getHours()
  return h >= 5 && h < 11 ? 'desayuno' : h >= 11 && h < 16 ? 'almuerzo' : h >= 16 && h < 20 ? 'merienda' : 'cena'
}

// Mismos umbrales que NutricionController::clasificar del servidor.
export const PATRONES = {
  balanceado:    { label: 'Balanceado',     emoji: '⚖️', color: 'var(--positive)' },
  low_carb:      { label: 'Low carb',       emoji: '🥑', color: '#D4A848' },
  keto:          { label: 'Cetogénico',     emoji: '🥓', color: '#8B7CC4' },
  alto_carbo:    { label: 'Alto en carbos', emoji: '🍚', color: 'var(--accent)' },
  personalizado: { label: 'Personalizado',  emoji: '🍽️', color: 'var(--text-2)' },
}
export function clasificarPatron(prot, carb, gras) {
  const total = prot * 4 + carb * 4 + gras * 9
  if (total <= 0) return null
  const c = (carb * 4) / total, p = (prot * 4) / total, g = (gras * 9) / total
  if (c < 0.10 && g > 0.60) return 'keto'
  if (c < 0.25) return 'low_carb'
  if (c > 0.55) return 'alto_carbo'
  if (c >= 0.45 && c <= 0.55 && p >= 0.20 && p <= 0.35 && g >= 0.20 && g <= 0.35) return 'balanceado'
  return 'personalizado'
}

/** Totales de una lista de alimentos ya cargados (traen calorias_real, etc.). */
export function totalesDe(alimentos = []) {
  return alimentos.reduce((t, a) => ({
    cal:  t.cal  + Number(a.calorias_real || 0),
    prot: t.prot + Number(a.proteinas_real || 0),
    carb: t.carb + Number(a.carbohidratos_real || 0),
    gras: t.gras + Number(a.grasas_real || 0),
  }), { cal: 0, prot: 0, carb: 0, gras: 0 })
}

/** Lo que aporta una cantidad de un alimento del catálogo (valores por 100 g). */
export function aporte(alimento, gramos) {
  const f = (Number(gramos) || 0) / 100
  return {
    cal:  Number(alimento.calorias || 0) * f,
    prot: Number(alimento.proteinas_g || 0) * f,
    carb: Number(alimento.carbohidratos_g || 0) * f,
    gras: Number(alimento.grasas_g || 0) * f,
  }
}

export const METAS_DEFECTO = { calorias_meta: 2000, proteinas_g: 120, carbohidratos_g: 220, grasas_g: 65, agua_ml: 2500 }

/** Metas del objetivo activo, completando con valores neutros lo que falte (bug N1 de ACTIVA2). */
export function metasDe(objetivo) {
  const m = { ...METAS_DEFECTO }
  for (const k of Object.keys(m)) {
    const v = objetivo?.[k]
    if (v !== null && v !== undefined && v !== '' && Number(v) > 0) m[k] = Number(v)
  }
  return m
}
