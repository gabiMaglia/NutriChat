import { NavLink, Outlet } from 'react-router-dom'

const LINKS = [
  { to: '/',        label: 'Hoy',     icono: '🍽️' },
  { to: '/resumen', label: 'Resumen', icono: '📊' },
  { to: '/grupos',  label: 'Grupos',  icono: '⭐' },
  { to: '/perfil',  label: 'Perfil',  icono: '👤' },
]

export default function Layout() {
  return (
    <div className="app">
      <main className="contenido">
        <Outlet />
      </main>
      <nav className="nav-inferior">
        {LINKS.map(l => (
          <NavLink key={l.to} to={l.to} end className={({ isActive }) => 'nav-item' + (isActive ? ' activo' : '')}>
            <span className="nav-icono">{l.icono}</span>
            <span>{l.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
