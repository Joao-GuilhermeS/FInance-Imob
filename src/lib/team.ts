import type { Contact, Data, Property } from './domain'
import { workerProfessions } from './registry'

export const isWorker = (contact: Contact) => contact.kind === 'worker' && workerProfessions.includes(contact.profession || '')
export const isOngoingWork = (property: Property) => property.kind === 'house' && ['building', 'finishing'].includes(property.construction_status)
export const workLabel = (property: Property) => `${property.code} · ${property.name}`

export function teamCosts(data: Data) {
  const workers = new Set(data.contacts.filter(isWorker).map(worker => worker.id))
  const previousWorkers = new Set(data.workerAllocations.map(allocation => allocation.worker_id))
  const labor = new Map(data.expenses.filter(expense => !['acquisition', 'refund'].includes(expense.category)
    && (['labor', 'services'].includes(expense.category) || workers.has(expense.contact_id || '') || previousWorkers.has(expense.contact_id || '')))
    .map(expense => [expense.id, expense]))
  const byWork = new Map<string, { cost: number; paid: number }>()
  const byWorker = new Map<string, { cost: number; paid: number }>()
  function add(totals: typeof byWork, key: string, cost: number, paid: number) {
    const total = totals.get(key) || { cost: 0, paid: 0 }
    total.cost += cost
    total.paid += paid
    totals.set(key, total)
  }
  for (const expense of labor.values()) {
    if (!expense.property_id) continue
    add(byWork, expense.property_id, expense.amount_cents, 0)
    if (expense.contact_id) add(byWorker, `${expense.property_id}:${expense.contact_id}`, expense.amount_cents, 0)
  }
  for (const payment of [...data.ledger, ...data.teamPayments]) {
    const expense = labor.get(payment.expense_id || '')
    const property = payment.property_id || expense?.property_id
    if (!expense || !property) continue
    add(byWork, property, 0, -payment.amount_cents)
    if (expense.contact_id) add(byWorker, `${property}:${expense.contact_id}`, 0, -payment.amount_cents)
  }
  return { byWork, byWorker }
}
