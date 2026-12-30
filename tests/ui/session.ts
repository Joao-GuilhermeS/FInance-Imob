import type { Page } from '@playwright/test'
import { fixtures } from './fixtures.mjs'

export type Role = 'admin' | 'finance' | 'sales' | 'works'
export const roles: Role[] = ['admin', 'finance', 'sales', 'works']
export const viewports = { desktop: { width: 1366, height: 768 }, mobile: { width: 375, height: 812 } }
const all = ['/', '/terrenos', '/casas', '/fornecedores', '/configuracoes', '/imoveis', '/pessoas']
const works = ['/inventario', '/alocacao-de-equipe', '/compras', '/servicos', '/obras']
const commercial = ['/clientes', '/vendas', '/reservas']
const finance = ['/alertas', '/parcelas', '/financeiro', '/financeiro/terrenos', '/financeiro/casas', '/relatorios', '/fichas']
const people = fixtures as unknown as Record<string, Record<string, string>[]>
const worker = `/fornecedores/trabalhador?pessoa=${people.contacts.find(item => item.kind === 'worker')!.id}`
const records = [`/fichas?tipo=cliente&id=${people.contacts[0].id}`, `/fichas?tipo=imovel&id=${people.property_availability.find(item => item.kind === 'house')!.id}`]
export const routes: Record<Role, string[]> = {
  admin: [...all, ...works, worker, ...commercial, ...finance, ...records, '/usuarios'],
  finance: [...all, ...works, worker, ...commercial, ...finance, ...records],
  sales: [...all, ...commercial],
  works: [...all, ...works, worker],
}

/** Abre o sistema com sessão e respostas fictícias; qualquer outra chamada externa é bloqueada. */
export async function signIn(page: Page, role: Role, theme: 'light' | 'dark' = 'light') {
  const id = people.profiles[0].id
  const expires = Date.parse('2027-06-01') / 1000
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const session = {
    access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: id, exp: expires, role: 'authenticated' })}.x`,
    refresh_token: 'x', token_type: 'bearer', expires_in: 9e6, expires_at: expires,
    user: { id, aud: 'authenticated', role: 'authenticated', email: 'pessoa@exemplo.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  }
  await page.clock.setFixedTime(new Date('2026-12-29T15:00:00Z'))
  await page.addInitScript(([value, mode]) => {
    localStorage.setItem('sb-mock-auth-token', value)
    localStorage.setItem('financeimob.theme', mode)
  }, [JSON.stringify(session), theme])
  await page.route(url => url.hostname !== '127.0.0.1' && !url.hostname.endsWith('.gstatic.com') && url.hostname !== 'fonts.googleapis.com', async route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    const request = route.request(), url = new URL(request.url())
    if (url.hostname !== 'mock.supabase.co') return route.abort()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers })
    const table = url.pathname.split('/').pop()!
    if (table === 'profiles') {
      const profile = { ...people.profiles[0], role }
      return route.fulfill({ status: 200, headers, json: request.headers().accept?.includes('object') ? profile : [profile] })
    }
    const offset = Number(url.searchParams.get('offset') || 0)
    return route.fulfill({ status: 200, headers, json: (people[table] ?? []).slice(offset, offset + 500) })
  })
}

export async function open(page: Page, path: string) {
  await page.goto(path)
  await page.locator('#main h1').first().or(page.locator('#main .empty').first()).first().waitFor()
  await page.locator('#main[aria-busy="false"]').waitFor()
}
