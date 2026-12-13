import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './context/Auth'
import Layout from './components/Layout'
import Login from './pages/Login'
import Registro from './pages/Registro'
import Hoy from './pages/Hoy'
import Resumen from './pages/Resumen'
import Grupos from './pages/Grupos'
import GrupoEditor from './pages/GrupoEditor'
import Perfil from './pages/Perfil'
import CambiarClave from './pages/CambiarClave'
import Admin from './pages/Admin'
import Restablecer from './pages/Restablecer'

function Cargando() {
  return <div className="pantalla-centro"><div className="spinner" /></div>
}

export default function App() {
  const { logueado, cargando, perfil, esAdmin } = useAuth()
  if (cargando) return <Cargando />

  if (!logueado) {
    return (
      <Routes>
        <Route path="/entrar" element={<Login />} />
        <Route path="/restablecer" element={<Restablecer />} />
        <Route path="*" element={<Navigate to="/entrar" replace />} />
      </Routes>
    )
  }

  // Cuenta creada por un admin: primero se elige una clave propia.
  if (perfil.cambiar_clave) {
    return (
      <Routes>
        <Route path="/clave" element={<CambiarClave obligatoria />} />
        <Route path="*" element={<Navigate to="/clave" replace />} />
      </Routes>
    )
  }

  // Sin datos básicos no hay metas: primero se completan.
  if (!perfil.perfil_completo) {
    return (
      <Routes>
        <Route path="/completar" element={<Registro />} />
        <Route path="*" element={<Navigate to="/completar" replace />} />
      </Routes>
    )
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Hoy />} />
        <Route path="/resumen" element={<Resumen />} />
        <Route path="/grupos" element={<Grupos />} />
        <Route path="/grupos/nuevo" element={<GrupoEditor />} />
        <Route path="/grupos/:id" element={<GrupoEditor />} />
        <Route path="/perfil" element={<Perfil />} />
        {esAdmin && <Route path="/admin" element={<Admin />} />}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
