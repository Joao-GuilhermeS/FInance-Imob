import { describe, expect, it } from 'vitest'
import { emptyData } from './domain'
import type { Data, Expense, Property, TeamPayment } from './domain'
import { isOngoingWork, teamCosts } from './team'

describe('alocação de equipe', () => {
  it('inclui construção e acabamento, excluindo planejamento, obras concluídas e terrenos', () => {
    for (const status of ['planning', 'building', 'finishing', 'completed']) {
      expect(isOngoingWork({ kind: 'house', construction_status: status } as Property))
        .toBe(['building', 'finishing'].includes(status))
    }
    expect(isOngoingWork({ kind: 'land', construction_status: 'building' } as Property)).toBe(false)
  })

  it('atribui custos e pagamentos líquidos à obra original após transferência', () => {
    const expense: Expense = { id: 'daily', property_id: 'first', contact_id: 'worker', category: 'labor', description: 'Diária',
      amount_cents: 10000, paid_cents: 0, due_on: '2026-11-25', quantity: 1, unit: 'diária' }
    const payment: TeamPayment = { id: 'payment', expense_id: expense.id, property_id: 'first',
      occurred_on: '2026-11-26', amount_cents: -6000, reversal_of: null }
    const data: Data = { ...emptyData, expenses: [expense, { ...expense, id: 'materials', category: 'materials', contact_id: null }],
      teamPayments: [payment, { ...payment, id: 'reversal', amount_cents: 1000, reversal_of: payment.id }],
      workerAllocations: [{ id: 'current', worker_id: 'worker', property_id: 'second', started_at: '2026-11-27', ended_at: null }] }
    const totals = teamCosts(data)
    expect(totals.byWork.get('first')).toEqual({ cost: 10000, paid: 5000 })
    expect(totals.byWorker.get('first:worker')).toEqual({ cost: 10000, paid: 5000 })
    expect(totals.byWorker.has('second:worker')).toBe(false)
  })
})
