import { expect, it } from 'vitest'
import { appRoutes, mobileShortcuts, navigationGroups } from './navigation'
it('organiza 18 módulos reais sem estoque e mantém destinos exclusivos e grupos válidos', () => {
  const visible = appRoutes.filter(item => item.group)
  expect(visible).toHaveLength(18)
  expect(new Set(appRoutes.map(item => item.path)).size).toBe(appRoutes.length)
  expect(visible.every(item => navigationGroups.includes(item.group!))).toBe(true)
  expect(appRoutes.some(item => item.path.includes('estoque'))).toBe(false)
})
it('restringe financeiro a seus perfis e preserva reservas/fichas em links internos', () => {
  expect(appRoutes.find(item => item.path === '/financeiro/casas')?.roles).not.toContain('works')
  expect(appRoutes.find(item => item.path === '/financeiro/terrenos')?.roles).not.toContain('sales')
  expect(appRoutes.find(item => item.path === '/clientes')?.roles).not.toContain('works')
  expect(appRoutes.find(item => item.path === '/reservas')?.group).toBeUndefined()
  expect(appRoutes.find(item => item.path === '/fichas')?.roles).toContain('finance')
})
it('oferece no celular quatro atalhos distintos, todos liberados para o perfil', () => {
  for (const [role, shortcuts] of Object.entries(mobileShortcuts)) {
    expect(new Set(shortcuts.map(item => item.path)).size).toBe(4)
    for (const { path } of shortcuts) expect(appRoutes.find(item => item.path === path)?.roles).toContain(role)
  }
})
