import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, onSesionExpirada, sesion } from '../lib/api'

const AuthCtx = createContext(null)

// Guarda la sesión y el perfil (datos + objetivo + metas). Cualquier pantalla
// que cambie el perfil llama a recargarPerfil() para que todas lo vean.
export function AuthProvider({ children }) {
  const [perfil, setPerfil] = useState(null)
  const [cargando, setCargando] = useState(!!sesion.token())

  const salir = useCallback(() => {
    sesion.borrar()
    setPerfil(null)
  }, [])

  const recargarPerfil = useCallback(async () => {
    const p = await api.perfil()
    setPerfil(p)
    return p
  }, [])

  useEffect(() => {
    onSesionExpirada(salir)
    // Sin sesión: un saludo a la API alcanza para que, si el servidor todavía
    // no está instalado, mande al asistente (lo resuelve lib/api.js).
    if (!sesion.token()) { api.salud().catch(() => {}); return }
    recargarPerfil().catch(salir).finally(() => setCargando(false))
  }, [recargarPerfil, salir])

  const entrar = async (email, password) => {
    const r = await api.login(email, password)
    sesion.guardar(r.token)
    return recargarPerfil()
  }

  const crearCuenta = async (datos) => {
    const r = await api.registro(datos)
    sesion.guardar(r.token)
    return recargarPerfil()
  }

  return (
    <AuthCtx.Provider value={{ perfil, cargando, logueado: !!perfil, entrar, crearCuenta, salir, recargarPerfil, setPerfil }}>
      {children}
    </AuthCtx.Provider>
  )
}

export const useAuth = () => useContext(AuthCtx)
