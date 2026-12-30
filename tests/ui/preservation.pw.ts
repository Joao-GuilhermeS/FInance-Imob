import { expect, test } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { controls, dialogs, missing, texts } from './inventory'
import { open, roles, routes, signIn, viewports } from './session'

// A referência foi gravada na versão anterior ao redesign (commit 3db2ec1) com GRAVAR_REFERENCIA=1.
// O teste garante que nenhum botão, link, campo, coluna, formulário ou texto dela deixou de existir.
const record = Boolean(process.env.GRAVAR_REFERENCIA)
type Reference = Record<string, { controls: string[]; dialogs?: string[]; texts?: string[] }>
const removed: RegExp[] = []

for (const role of roles) for (const [device, viewport] of Object.entries(viewports)) {
  test(`${role} no ${device} mantém ações, campos e textos`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await signIn(page, role)
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const file = `tests/ui/reference/${role}-${device}.json`
    const reference: Reference = record ? {} : JSON.parse(readFileSync(file, 'utf8'))
    for (const path of routes[role]) {
      await open(page, path)
      const current: Reference[string] = device === 'desktop' ? { controls: [], texts: await texts(page) } : { controls: [] }
      current.controls = await controls(page)
      if (device === 'desktop') { await open(page, path); current.dialogs = await dialogs(page) }
      if (record) { reference[path] = current; continue }
      expect.soft(missing(reference[path].controls, current.controls), `controles em ${path}`).toEqual([])
      expect.soft(missing(reference[path].dialogs || [], current.dialogs || []), `formulários em ${path}`).toEqual([])
      expect.soft(missing(reference[path].texts || [], current.texts || []).filter(item => !removed.some(rule => rule.test(item))), `textos em ${path}`).toEqual([])
    }
    if (record) { mkdirSync('tests/ui/reference', { recursive: true }); writeFileSync(file, `${JSON.stringify(reference, null, 1)}\n`) }
    expect(errors).toEqual([])
  })
}
