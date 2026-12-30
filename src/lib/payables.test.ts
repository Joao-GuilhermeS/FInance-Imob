import { describe, expect, it } from 'vitest'
import { emptyData } from './domain'
import type { Data, Expense } from './domain'
import { dueLabel, inScope, openPayables, payableReminderLimit, payableSummary, searchPayables } from './payables'

const reference = '2026-12-29'
const expense = (id: string, due_on: string, changes: Partial<Expense> = {}): Expense => ({ id, due_on, property_id: null, contact_id: null, description: id, category: 'materials', amount_cents: 1000, paid_cents: 0, quantity: 1, unit: 'un', ...changes })
const data = (...expenses: Expense[]): Data => ({ ...emptyData, expenses,
  contacts: [{ id: 'supplier', kind: 'supplier', name: 'Cerâmica Ipê', document: '', email: '', address: '', phone: '' }],
  properties: [{ id: 'house', code: 'C-01', name: 'Casa Jatobá', kind: 'house', acquisition_cents: 0, asking_cents: 0, budget_cents: 0, commercial_status: 'available', construction_status: 'planning', address: '' }] })

describe('contas a pagar na central de notificações', () => {
  it('lembra a partir de 5 dias antes do vencimento, inclusive na virada do ano', () => {
    const items = openPayables(data(expense('six', '2027-01-04'), expense('five', '2027-01-03'), expense('today', reference), expense('late', '2026-12-28')), reference)
    expect(items.map(item => [item.expense.id, item.days, item.stage])).toEqual([['late', -1, 'overdue'], ['today', 0, 'today'], ['five', 5, 'soon'], ['six', 6, 'later']])
    expect(items.filter(item => inScope(item, 'attention')).map(item => item.expense.id)).toEqual(['late', 'today', 'five'])
    expect(payableReminderLimit(reference)).toBe('2027-01-03')
  })
  it('ignora quitadas e considera só o saldo das parciais, em qualquer categoria', () => {
    const items = openPayables(data(expense('paid', reference, { paid_cents: 1000 }), expense('partial', reference, { paid_cents: 400 }), expense('refund', '2026-12-01', { category: 'refund' }), expense('later', '2027-02-01')), reference)
    expect(payableSummary(items)).toEqual({ attention: { count: 2, amount: 1600 }, overdue: { count: 1, amount: 1000 }, today: { count: 1, amount: 600 }, soon: { count: 0, amount: 0 }, all: { count: 3, amount: 2600 } })
  })
  it('pesquisa por palavras em qualquer ordem, sem acento, por valor e por data', () => {
    const items = openPayables(data(expense('Porcelanato', '2027-01-03', { contact_id: 'supplier', property_id: 'house', amount_cents: 125050 }), expense('Frete', reference)), reference)
    for (const search of ['ipe porcelanato', 'jatoba', 'C-01', '1.250,50', '1250,50', 'R$ 1.250,50', '03/01', 'materiais ceramica']) expect(searchPayables(items, search).map(item => item.expense.id)).toEqual(['Porcelanato'])
    expect(searchPayables(items, '  ')).toHaveLength(2)
    expect(searchPayables(items, 'ipe frete')).toHaveLength(0)
  })
  it('descreve o prazo em linguagem direta', () => {
    expect([-3, -1, 0, 1, 5, 6].map(days => dueLabel(days))).toEqual([
      { label: 'Vencida há 3 dias', tone: 'danger' }, { label: 'Vencida há 1 dia', tone: 'danger' }, { label: 'Vence hoje', tone: 'warning' },
      { label: 'Vence amanhã', tone: 'info' }, { label: 'Vence em 5 dias', tone: 'info' }, { label: 'Vence em 6 dias', tone: 'neutral' }])
  })
})
