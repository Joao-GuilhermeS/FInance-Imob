import { NavLink, useLocation } from 'react-router-dom'
import { Menu } from 'lucide-react'
import type { Role } from '../lib/domain'
import { appRoutes, mobileShortcuts } from '../lib/navigation'

export function MobileBar({ role, menuOpen, onMenu }: { role: Role; menuOpen: boolean; onMenu: () => void }) {
  const location = useLocation()
  return <nav className="mobile-bar" aria-label="Atalhos">
    {mobileShortcuts[role].map(({ path, label }) => {
      const route = appRoutes.find(item => item.path === path)!
      const active = location.pathname === path || route.aliases?.includes(location.pathname)
      return <NavLink key={path} to={path} end aria-current={active ? 'page' : undefined} className={active ? 'active' : ''}><route.icon size={21} aria-hidden="true" />{label}</NavLink>
    })}
    <button type="button" aria-label="Abrir menu" aria-expanded={menuOpen} aria-controls="app-sidebar" onClick={onMenu}><Menu size={21} aria-hidden="true" />Menu</button>
  </nav>
}
