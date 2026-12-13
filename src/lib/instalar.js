import { useEffect, useState } from 'react'

// Botón "Instalar": Chrome/Android avisan con beforeinstallprompt cuando la
// app se puede instalar. En iPhone no existe ese aviso: ahí se instala desde
// Compartir → "Agregar a inicio".
let aviso = null
const oyentes = new Set()
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  aviso = e
  oyentes.forEach(fn => fn(e))
})

/** Devuelve una función para instalar, o null si no se puede (o ya está instalada). */
export function useInstalar() {
  const [e, setE] = useState(aviso)
  useEffect(() => { oyentes.add(setE); return () => oyentes.delete(setE) }, [])
  if (!e) return null
  return async () => {
    e.prompt()
    await e.userChoice
    aviso = null
    setE(null)
  }
}
