import { shiftDays } from './dashboard'
import { dateLabel, money, today } from './domain'
import type { Data, Expense } from './domain'
import { financialCategories } from './financial'
import { normalized } from './purchases'

/** Antecedência fixa do lembrete de contas a pagar. As parcelas a receber usam `profile.alert_days`. */
export const PAYABLE_REMINDER_DAYS = 5
export type DueStage = 'overdue' | 'today' | 'soon' | 'later'
export type PayableScope = 'attention' | 'overdue' | 'today' | 'soon' | 'all'
export type Payable = { expense: Expense; pending: number; days: number; stage: DueStage; supplier: string; property: string; category: string; search: string }

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to.slice(0, 10)}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)
export const payableReminderLimit = (reference = today()) => shiftDays(reference, PAYABLE_REMINDER_DAYS)

/** Todas as despesas com saldo pendente, da mais atrasada para a mais distante. */
export function openPayables(data: Data, reference = today()): Payable[] {
  const contacts = new Map(data.contacts.map(item => [item.id, item.name]))
  const properties = new Map(data.properties.map(item => [item.id, `${item.code} · ${item.name}`]))
  return data.expenses.filter(item => item.amount_cents > item.paid_cents).map(expense => {
    const pending = expense.amount_cents - expense.paid_cents
    const days = daysBetween(reference, expense.due_on)
    const supplier = contacts.get(expense.contact_id || '') || 'Fornecedor não informado'
    const property = properties.get(expense.property_id || '') || 'Empresa'
    const category = financialCategories[expense.category] || expense.category
    return {
      expense, pending, days, supplier, property, category,
      stage: (days < 0 ? 'overdue' : days === 0 ? 'today' : days <= PAYABLE_REMINDER_DAYS ? 'soon' : 'later') as DueStage,
      search: normalized([expense.description, expense.classification, expense.notes, supplier, property, category, dateLabel(expense.due_on), money(pending), (pending / 100).toFixed(2).replace('.', ',')].filter(Boolean).join(' ')),
    }
  }).sort((a, b) => a.expense.due_on.localeCompare(b.expense.due_on) || b.pending - a.pending || a.expense.id.localeCompare(b.expense.id))
}
export const inScope = (item: Payable, scope: PayableScope) => scope === 'all' || (scope === 'attention' ? item.stage !== 'later' : item.stage === scope)
/** Cada palavra precisa aparecer, em qualquer ordem e sem diferenciar acentos. */
export function searchPayables(items: Payable[], search: string) {
  const words = normalized(search).split(/\s+/).filter(Boolean)
  return words.length ? items.filter(item => words.every(word => item.search.includes(word))) : items
}
export function payableSummary(items: Payable[]) {
  const total = (scope: PayableScope) => items.reduce((sum, item) => inScope(item, scope) ? { count: sum.count + 1, amount: sum.amount + item.pending } : sum, { count: 0, amount: 0 })
  return { attention: total('attention'), overdue: total('overdue'), today: total('today'), soon: total('soon'), all: total('all') }
}
export function dueLabel(days: number): { label: string; tone: string } {
  if (days < 0) return { label: `Vencida há ${-days} ${days === -1 ? 'dia' : 'dias'}`, tone: 'danger' }
  if (days === 0) return { label: 'Vence hoje', tone: 'warning' }
  return { label: days === 1 ? 'Vence amanhã' : `Vence em ${days} dias`, tone: days <= PAYABLE_REMINDER_DAYS ? 'info' : 'neutral' }
}
