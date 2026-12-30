import { shiftDays } from './dashboard'
import { dateLabel, installmentOutstanding, money, today } from './domain'
import type { Data, Expense, Installment } from './domain'
import { financialCategories } from './financial'
import { normalized } from './purchases'

/** Antecedência fixa do lembrete de contas a pagar. As parcelas a receber usam `profile.alert_days`. */
export const PAYABLE_REMINDER_DAYS = 5
export type DueStage = 'overdue' | 'today' | 'soon' | 'later'
export type DueScope = 'attention' | 'overdue' | 'today' | 'soon' | 'all'
/** Vencimento em aberto, a pagar ou a receber. `item` é o registro original. */
export type Due<T> = { item: T; pending: number; days: number; stage: DueStage; search: string }
export type Payable = Due<Expense> & { supplier: string; property: string; category: string }
export type Receivable = Due<Installment>

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to.slice(0, 10)}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)
export const dueLimit = (horizon: number, reference = today()) => shiftDays(reference, horizon)
const stageOf = (days: number, horizon: number): DueStage => days < 0 ? 'overdue' : days === 0 ? 'today' : days <= horizon ? 'soon' : 'later'
const searchText = (due: string, pending: number, values: (string | undefined)[]) =>
  normalized([...values, dateLabel(due), money(pending), (pending / 100).toFixed(2).replace('.', ',')].filter(Boolean).join(' '))
const byDueDate = <T extends { id: string; due_on: string }>(a: Due<T>, b: Due<T>) =>
  a.item.due_on.localeCompare(b.item.due_on) || b.pending - a.pending || a.item.id.localeCompare(b.item.id)

/** Todas as despesas com saldo pendente, da mais atrasada para a mais distante. */
export function openPayables(data: Data, reference = today()): Payable[] {
  const contacts = new Map(data.contacts.map(item => [item.id, item.name]))
  const properties = new Map(data.properties.map(item => [item.id, `${item.code} · ${item.name}`]))
  return data.expenses.filter(item => item.amount_cents > item.paid_cents).map(item => {
    const pending = item.amount_cents - item.paid_cents
    const days = daysBetween(reference, item.due_on)
    const supplier = contacts.get(item.contact_id || '') || 'Fornecedor não informado'
    const property = properties.get(item.property_id || '') || 'Empresa'
    const category = financialCategories[item.category] || item.category
    return { item, pending, days, supplier, property, category, stage: stageOf(days, PAYABLE_REMINDER_DAYS),
      search: searchText(item.due_on, pending, [item.description, item.classification, item.notes, supplier, property, category]) }
  }).sort(byDueDate)
}
/** Todas as parcelas com saldo a receber, na mesma ordem. `horizon` vem de Configurações. */
export function openReceivables(data: Data, horizon: number, reference = today()): Receivable[] {
  const sales = new Map(data.sales.map(item => [item.id, item]))
  return data.installments.filter(item => installmentOutstanding(item) > 0).map(item => {
    const pending = installmentOutstanding(item)
    const days = daysBetween(reference, item.due_on)
    return { item, pending, days, stage: stageOf(days, horizon),
      search: searchText(item.due_on, pending, [item.client_name, item.property_code, sales.get(item.sale_id)?.properties?.name, item.number === 0 ? 'entrada' : `parcela ${String(item.number).padStart(2, '0')}`]) }
  }).sort(byDueDate)
}
export const inScope = (due: { stage: DueStage }, scope: DueScope) => scope === 'all' || (scope === 'attention' ? due.stage !== 'later' : due.stage === scope)
/** Cada palavra precisa aparecer, em qualquer ordem e sem diferenciar acentos. */
export function searchDue<T extends { search: string }>(items: T[], search: string) {
  const words = normalized(search).split(/\s+/).filter(Boolean)
  return words.length ? items.filter(item => words.every(word => item.search.includes(word))) : items
}
export function dueSummary(items: { stage: DueStage; pending: number }[]) {
  const total = (scope: DueScope) => items.reduce((sum, item) => inScope(item, scope) ? { count: sum.count + 1, amount: sum.amount + item.pending } : sum, { count: 0, amount: 0 })
  return { attention: total('attention'), overdue: total('overdue'), today: total('today'), soon: total('soon'), all: total('all') }
}
export function dueLabel(days: number): { label: string; tone: string } {
  if (days < 0) return { label: `Vencida há ${-days} ${days === -1 ? 'dia' : 'dias'}`, tone: 'danger' }
  if (days === 0) return { label: 'Vence hoje', tone: 'warning' }
  return { label: days === 1 ? 'Vence amanhã' : `Vence em ${days} dias`, tone: days <= PAYABLE_REMINDER_DAYS ? 'info' : 'neutral' }
}
