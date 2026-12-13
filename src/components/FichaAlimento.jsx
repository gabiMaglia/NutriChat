import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { num } from '../lib/fechas'

// Ficha completa de un alimento (abrirFicha de ACTIVA2): todo lo que tiene
// cargado, por 100 g y por la porción elegida. Solo muestra los valores
// que existen: un dato vacío no quiere decir "cero".
const GRUPOS = [
  ['Macronutrientes', [
    ['calorias', 'Calorías', 'kcal', 0], ['proteinas_g', 'Proteínas', 'g', 1], ['carbohidratos_g', 'Carbohidratos', 'g', 1],
    ['azucares_g', '  de los cuales azúcares', 'g', 1], ['fibra_g', 'Fibra', 'g', 1], ['grasas_g', 'Grasas', 'g', 1],
    ['grasas_sat_g', '  saturadas', 'g', 1], ['grasas_mono_g', '  monoinsaturadas', 'g', 1], ['grasas_poli_g', '  poliinsaturadas', 'g', 1],
    ['grasas_trans_g', '  trans', 'g', 1], ['colesterol_mg', 'Colesterol', 'mg', 0], ['alcohol_g', 'Alcohol', 'g', 1], ['agua_g', 'Agua', 'g', 0],
  ]],
  ['Minerales', [
    ['sodio_mg', 'Sodio', 'mg', 0], ['potasio_mg', 'Potasio', 'mg', 0], ['calcio_mg', 'Calcio', 'mg', 0], ['hierro_mg', 'Hierro', 'mg', 1],
    ['magnesio_mg', 'Magnesio', 'mg', 0], ['zinc_mg', 'Zinc', 'mg', 1], ['fosforo_mg', 'Fósforo', 'mg', 0],
  ]],
  ['Vitaminas', [
    ['vit_a_ug', 'Vitamina A', 'µg', 0], ['vit_c_mg', 'Vitamina C', 'mg', 1], ['vit_d_ug', 'Vitamina D', 'µg', 1], ['vit_e_mg', 'Vitamina E', 'mg', 1],
    ['vit_k_ug', 'Vitamina K', 'µg', 1], ['vit_b1_mg', 'B1 (tiamina)', 'mg', 2], ['vit_b2_mg', 'B2 (riboflavina)', 'mg', 2], ['vit_b3_mg', 'B3 (niacina)', 'mg', 1],
    ['vit_b6_mg', 'B6', 'mg', 2], ['vit_b9_ug', 'B9 (folato)', 'µg', 0], ['vit_b12_ug', 'B12', 'µg', 2],
  ]],
]
const PROCESO = {
  natural: 'Natural', procesado: 'Procesado', ultraprocesado: 'Ultraprocesado', alcohol: 'Alcohol', fast_food: 'Comida rápida',
  snack_salado: 'Snack salado', snack_dulce: 'Snack dulce', energetica: 'Energizante', hidratacion: 'Hidratación', suplemento: 'Suplemento',
}

export default function FichaAlimento({ id, gramos }) {
  const [a, setA] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { api.alimento(id).then(setA).catch(e => setError(e.message)) }, [id])

  if (error) return <div className="error">{error}</div>
  if (!a) return <div className="spinner centrado" />
  const g = Number(gramos) || 0
  const conPorcion = g > 0 && g !== 100

  return (
    <div className="ficha">
      <div className="ficha-chips">
        {a.categoria && <span className="chip-mini">{a.categoria_icono} {a.categoria}</span>}
        {a.tipo_procesamiento && <span className="chip-mini">{PROCESO[a.tipo_procesamiento] || a.tipo_procesamiento}</span>}
        {a.coccion && <span className="chip-mini">{a.coccion}</span>}
        {Number(a.gramos_por_unidad) > 0 && <span className="chip-mini">1 {a.nombre_unidad || 'unidad'} = {num(a.gramos_por_unidad)} g</span>}
        {!Number(a.publicado) && <span className="chip-mini apagado">Privado: lo ves solo vos</span>}
      </div>
      {GRUPOS.map(([titulo, campos]) => {
        const filas = campos.filter(([k]) => a[k] !== null && a[k] !== undefined && a[k] !== '' && !(Number(a[k]) === 0 && titulo !== 'Macronutrientes'))
        if (!filas.length) return null
        return (
          <section className="tarjeta ficha-grupo" key={titulo}>
            <div className="ficha-fila ficha-cabeza"><span className="etiqueta">{titulo}</span><span>100 g</span>{conPorcion && <span>{num(g)} g</span>}</div>
            {filas.map(([k, label, unidad, dec]) => (
              <div className={'ficha-fila' + (label.startsWith('  ') ? ' sub' : '')} key={k}>
                <span>{label.trim()}</span>
                <span>{num(a[k], dec)} {unidad}</span>
                {conPorcion && <span>{num(a[k] * g / 100, dec)} {unidad}</span>}
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}
