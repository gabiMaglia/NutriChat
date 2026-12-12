import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './context/Auth'
import Layout from './components/Layout'
import Login from './pages/Login'
import Registro from './pages/Registro'
import Hoy from './pages/Hoy'
import Resumen from './pages/Resumen'
import Grupos from './pages/Grupos'
import Perfil from './pages/Perfil'

function Cargando() {
  return <div className="pantalla-centro"><div className="spinner" /></div>
}

export default function App() {
  const { logueado, cargando, perfil } = useAuth()
  if (cargando) return <Cargando />

  if (!logueado) {
    return (
      <Routes>
        <Route path="/entrar" element={<Login />} />
        <Route path="/crear-cuenta" element={<Registro />} />
        <Route path="*" element={<Navigate to="/entrar" replace />} />
      </Routes>
    )
  }

  // Sin datos básicos no hay metas: primero se completan.
  if (!perfil.perfil_completo) {
    return (
      <Routes>
        <Route path="/completar" element={<Registro soloDatos />} />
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
        <Route path="/perfil" element={<Perfil />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
