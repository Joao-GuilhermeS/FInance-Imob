import { expect, test } from '@playwright/test'
import { open, signIn, viewports } from './session'

for (const [device, viewport] of Object.entries(viewports)) test(`contas a pagar na central de notificações no ${device}`, async ({ page }) => {
  await page.setViewportSize(viewport)
  await signIn(page, 'finance')
  await open(page, '/alertas')
  const payables = page.getByRole('region', { name: 'Contas a pagar', exact: true })
  const rows = payables.locator('tbody tr')
  const tile = (name: RegExp) => payables.getByRole('button', { name })
  await expect(tile(/^A pagar até 03\/01/)).toHaveAttribute('aria-pressed', 'true')
  await expect(rows.first()).toContainText('Vencida há')
  await expect(page.locator('.notification-button')).toHaveAttribute('aria-label', /contas a pagar vencidas ou a vencer em até 5 dias/)
  // A pesquisa avisa quando a conta existe em outro prazo e leva até ela.
  await tile(/^Todas em aberto/).click()
  const last = await rows.last().locator('td').nth(1).locator('.cell').textContent()
  await tile(/^Vencidas/).click()
  await payables.getByLabel('Pesquisar contas a pagar').fill(last!)
  await payables.getByRole('button', { name: 'Ver todos os prazos' }).click()
  await expect(rows.first()).toContainText(last!)
  await rows.first().getByRole('button', { name: 'Pagar', exact: true }).click()
  await expect(page.locator('dialog[open]')).toContainText('Pagar despesa')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
})
