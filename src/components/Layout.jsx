import { NavLink, Outlet } from 'react-router-dom'
import { UtensilsCrossed, ChartColumn, Star, User } from 'lucide-react'

const LINKS = [
  { to: '/',        label: 'Hoy',     Icono: UtensilsCrossed },
  { to: '/resumen', label: 'Resumen', Icono: ChartColumn },
  { to: '/grupos',  label: 'Grupos',  Icono: Star },
  { to: '/perfil',  label: 'Perfil',  Icono: User },
]

// Barra flotante con textura de mármol, como la de spendApp.
export default function Layout() {
  return (
    <div className="app">
      <main className="contenido">
        <Outlet />
      </main>
      <nav className="nav-inferior marmol">
        {LINKS.map(({ to, label, Icono }) => (
          <NavLink key={to} to={to} end className={({ isActive }) => 'nav-item' + (isActive ? ' activo' : '')}>
            <Icono size={22} strokeWidth={1.8} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
