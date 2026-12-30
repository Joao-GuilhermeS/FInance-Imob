import type { Page } from '@playwright/test'

/** Botões, links, campos e colunas que a pessoa consegue alcançar na tela, com menus e seções recolhidas abertos. */
export async function controls(page: Page): Promise<string[]> {
  const menu = page.getByRole('button', { name: 'Abrir menu' })
  if (await menu.isVisible()) { await menu.click(); await page.waitForTimeout(250) }
  const navigation = await collect(page, '#app-sidebar')
  if (await page.locator('.menu-overlay').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(250) }
  return [...navigation, ...await collect(page, '.topbar'), ...await collect(page, '.mobile-bar'), ...await collect(page, '#main')].sort()
}

function collect(page: Page, selector: string) {
  return page.evaluate(root => {
    const clean = (value?: string | null) => (value || '').replace(/\s+/g, ' ').trim()
    const area = document.querySelector<HTMLElement>(root)
    if (!area) return []
    for (const node of area.querySelectorAll('details')) node.open = true
    for (const node of area.querySelectorAll('.filter-extra')) node.classList.add('open')
    for (const node of area.querySelectorAll('.filters')) node.classList.add('is-open')
    const found: string[] = []
    const seen = new Set<Element>()
    const read = (scope: Element) => {
      for (const node of scope.querySelectorAll<HTMLElement>('button,a[href],input,select,textarea,summary,th')) {
        if (seen.has(node) || !node.getClientRects().length || getComputedStyle(node).visibility === 'hidden') continue
        seen.add(node)
        const name = clean(node.getAttribute('aria-label') || node.textContent)
        if (node.matches('a')) {
          const url = new URL((node as HTMLAnchorElement).href)
          found.push(`${root} link ${url.origin === location.origin ? url.pathname + url.search : url.href}${root === '#main' ? ` "${name}"` : ''}`)
        } else if (node.matches('input,select,textarea')) {
          const field = node as HTMLInputElement
          const label = clean(field.getAttribute('aria-label') || field.labels?.[0]?.firstChild?.textContent)
          const options = field instanceof HTMLSelectElement ? ` [${[...field.options].map(item => clean(item.textContent)).join(' | ')}]` : ''
          found.push(`${root} campo ${field.type} "${label}"${options}`)
        } else found.push(`${root} ${node.matches('button') ? 'botão' : node.matches('th') ? 'coluna' : 'seção'} "${name}"`)
      }
    }
    read(area)
    for (const popup of area.querySelectorAll<HTMLElement>('[popover]')) { popup.showPopover(); read(popup); popup.hidePopover() }
    return found
  }, selector)
}

const skip = /Exportar|CSV|PDF|Gerando|Hoje|Esta semana|Este (mês|ano)|Limpar|Restaurar|Personalizado/

/** Abre cada ação da tela e registra o formulário exibido. */
export async function dialogs(page: Page): Promise<string[]> {
  const names = await page.evaluate(() => [...new Set([...document.querySelectorAll<HTMLElement>('#main button:not([popovertarget], [aria-pressed], [aria-expanded])')]
    .filter(node => !(node as HTMLButtonElement).disabled)
    .map(node => (node.getAttribute('aria-label') || node.textContent || '').replace(/\s+/g, ' ').trim()))])
  const found: string[] = []
  for (const name of names.filter(item => !skip.test(item))) {
    await page.evaluate(label => {
      const node = [...document.querySelectorAll<HTMLButtonElement>('#main button:not([popovertarget])')].find(item => !item.disabled && (item.getAttribute('aria-label') || item.textContent || '').replace(/\s+/g, ' ').trim() === label)
      const popup = node?.closest<HTMLElement>('[popover]')
      popup?.showPopover()
      node?.click()
    }, name)
    await page.waitForTimeout(40)
    if (!await page.locator('dialog[open]').count()) continue
    found.push(...await page.evaluate(trigger => {
      const clean = (value?: string | null) => (value || '').replace(/\s+/g, ' ').trim()
      const node = document.querySelector('dialog[open]')!
      const prefix = `${trigger} → ${clean(node.querySelector('h2')?.textContent)}`
      return [prefix, ...[...node.querySelectorAll<HTMLInputElement>('input,select,textarea')].map(item => `${prefix}: ${item.type} ${item.name} "${clean(item.labels?.[0]?.firstChild?.textContent)}"${item.required ? ' obrigatório' : ''}`),
        ...[...node.querySelectorAll('button')].map(item => `${prefix}: botão "${clean(item.getAttribute('aria-label') || item.textContent)}"`)]
    }, name))
    await page.locator('dialog[open]').getByRole('button', { name: 'Fechar' }).first().click()
    await page.waitForTimeout(20)
  }
  return found.sort()
}

/** Textos e valores exibidos na área principal. */
export function texts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const walker = document.createTreeWalker(document.querySelector('#main')!, NodeFilter.SHOW_TEXT)
    const found = new Set<string>()
    while (walker.nextNode()) { const value = walker.currentNode.textContent!.replace(/\s+/g, ' ').trim(); if (value && !walker.currentNode.parentElement!.closest('svg,option')) found.add(value) }
    return [...found].sort()
  })
}

/** Itens da referência que faltam na lista atual, contando repetições. */
export function missing(reference: string[], current: string[]) {
  const left = new Map<string, number>()
  for (const item of current) left.set(item, (left.get(item) || 0) + 1)
  return reference.filter(item => { const count = left.get(item) || 0; left.set(item, count - 1); return count <= 0 })
}
