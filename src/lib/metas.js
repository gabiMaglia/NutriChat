// Calculadora de metas — copia de api/helpers/metas.php (si cambia una,
// cambia la otra). Se usa en el navegador para mostrar el cálculo mientras
// la persona completa sus datos; lo que se guarda lo calcula el servidor.
import { Flame, Dumbbell, Scale, Target, Zap, Salad } from 'lucide-react'

export const ACTIVIDADES = [
  { valor: 'sedentario',            label: 'Sedentario',          detalle: 'Poco o nada de ejercicio',   factor: 1.2 },
  { valor: 'levemente_activo',      label: 'Levemente activo',    detalle: '1 a 3 días por semana',      factor: 1.375 },
  { valor: 'moderadamente_activo',  label: 'Moderadamente activo',detalle: '3 a 5 días por semana',      factor: 1.55 },
  { valor: 'muy_activo',            label: 'Muy activo',          detalle: '6 a 7 días por semana',      factor: 1.725 },
  { valor: 'extremadamente_activo', label: 'Extremadamente activo',detalle: 'Doble turno o trabajo físico', factor: 1.9 },
]

export const OBJETIVOS = [
  { valor: 'bajar_grasa',   label: 'Bajar grasa',           emoji: '🔥', icono: Flame, pct: -0.18, prot: 2.2, gras: 0.9, ajuste: 'déficit del 18%' },
  { valor: 'ganar_masa',    label: 'Ganar músculo',         emoji: '💪', icono: Dumbbell, pct: 0.12,  prot: 2.0, gras: 1.0, ajuste: 'superávit del 12%' },
  { valor: 'recomposicion', label: 'Recomposición',         emoji: '⚖️', icono: Scale, pct: -0.05, prot: 2.2, gras: 0.9, ajuste: 'déficit leve del 5%' },
  { valor: 'mantenimiento', label: 'Mantenerme',            emoji: '🎯', icono: Target, pct: 0,     prot: 1.8, gras: 1.0, ajuste: 'sin ajuste' },
  { valor: 'rendimiento',   label: 'Rendimiento deportivo', emoji: '⚡', icono: Zap, pct: 0.08,  prot: 1.8, gras: 1.0, ajuste: 'superávit del 8%' },
  { valor: 'salud_general', label: 'Comer más sano',        emoji: '🥗', icono: Salad, pct: 0,     prot: 1.6, gras: 1.0, ajuste: 'sin ajuste' },
]

export function edadDesde(fechaNac) {
  if (!fechaNac) return null
  const d = new Date(fechaNac + 'T00:00:00')
  if (isNaN(d)) return null
  const hoy = new Date()
  let e = hoy.getFullYear() - d.getFullYear()
  const m = hoy.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && hoy.getDate() < d.getDate())) e--
  return e > 0 && e < 120 ? e : null
}

/** null si faltan datos; si no, { tmb, tdee, factor, objetivo, calorias_meta, proteinas_g, carbohidratos_g, grasas_g, agua_ml } */
export function calcularMetas({ peso_kg, altura_cm, fecha_nacimiento, sexo_biologico, nivel_actividad }, objetivo) {
  const peso = parseFloat(peso_kg), altura = parseFloat(altura_cm), edad = edadDesde(fecha_nacimiento)
  if (!(peso > 0) || !(altura > 0) || !edad) return null
  const factor = ACTIVIDADES.find(a => a.valor === nivel_actividad)?.factor ?? 1.2
  const obj = OBJETIVOS.find(o => o.valor === objetivo) ?? OBJETIVOS.find(o => o.valor === 'mantenimiento')

  const tmb  = Math.round(10 * peso + 6.25 * altura - 5 * edad + (sexo_biologico === 'femenino' ? -161 : 5))
  const tdee = Math.round(tmb * factor)
  const cal  = Math.round((tdee * (1 + obj.pct)) / 10) * 10
  const prot = Math.round(peso * obj.prot)
  const gras = Math.round(peso * obj.gras)
  const carb = Math.round(Math.max(0, cal - prot * 4 - gras * 9) / 4)
  const agua = Math.round((peso * 35) / 50) * 50
  return { tmb, tdee, factor, objetivo: obj, calorias_meta: cal, proteinas_g: prot, carbohidratos_g: carb, grasas_g: gras, agua_ml: agua }
}
