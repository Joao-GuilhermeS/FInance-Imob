import { expect, test } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { controls, dialogs, missing, texts } from './inventory'
import { open, roles, routes, signIn, viewports } from './session'

// A referência foi gravada na versão anterior ao redesign (commit 3db2ec1) com GRAVAR_REFERENCIA=1.
// O teste garante que nenhum botão, link, campo, coluna, formulário ou texto dela deixou de existir.
const record = Boolean(process.env.GRAVAR_REFERENCIA)
type Reference = Record<string, { controls: string[]; dialogs?: string[]; texts?: string[] }>

// Mudanças intencionais do redesign: o que saiu e o que passou a cumprir a mesma função.
const decorative = ['GESTÃO DA OPERAÇÃO', 'SEU CENTRO DE DECISÕES', 'ANÁLISE E EXPORTAÇÃO', 'HISTÓRICO FINANCEIRO', 'FICHA DO CLIENTE', 'FICHA DO IMÓVEL', 'TERRENO', 'CASA', '—', 'Período de análise', 'Indicadores e movimentações', 'R$']
const renamed: Record<string, string> = { 'Editar imóvel': 'Editar', 'Editar venda': 'Editar', 'Central de alertas': 'Central de notificações' }
const replaced: [RegExp, string[]][] = [
  [/^\.topbar botão "Abrir menu"$/, ['.mobile-bar botão "Abrir menu"']],
  [/^#main campo select-one "Filtrar parcelas"/, ['Todas as parcelas', 'Em aberto', 'Em atraso', 'Pagas', 'Encerradas por acordo'].map(name => `#main botão "${name}"`)],
  // Fatias da rosca de despesas: categoria, valor e percentual agora ficam sempre visíveis nas barras.
  [/^#main botão ".+R\$ [\d.,]+%"$/, []],
]
// Os quadros de parcelas passaram a mostrar valor e quantidade juntos e a filtrar a agenda.
const reworded: Record<string, string[]> = {
  // As datas do período passaram ao formato brasileiro.
  '/relatorios': ['Período: 2026-12-01 a 2026-12-29 · Segmento: Consolidado'],
  '/alertas': ['Agenda de cobrança', 'Parcelas vencidas e próximas de vencer · atualização a cada consulta', 'Priorize os recebimentos do dia', 'Próximos vencimentos', 'Nos próximos 7 dias', 'R$ 19.806,60 em aberto', '1', '2'],
}
const accepted = (item: string, current: string[]) => replaced.some(([rule, substitutes]) => rule.test(item) && substitutes.every(name => current.includes(name)))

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
      expect.soft(missing(reference[path].controls, current.controls).filter(item => !accepted(item, current.controls)), `controles em ${path}`).toEqual([])
      expect.soft(missing(reference[path].dialogs || [], current.dialogs || []), `formulários em ${path}`).toEqual([])
      expect.soft(missing(reference[path].texts || [], current.texts || []).filter(item => !decorative.includes(item) && !reworded[path]?.includes(item) && !current.texts?.includes(renamed[item]) && !current.texts?.includes(`R$ ${item}`)), `textos em ${path}`).toEqual([])
    }
    if (record) { mkdirSync('tests/ui/reference', { recursive: true }); writeFileSync(file, `${JSON.stringify(reference, null, 1)}\n`) }
    expect(errors).toEqual([])
  })
}
