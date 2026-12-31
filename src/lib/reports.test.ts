import { describe, expect, it } from 'vitest'
import { emptyData } from './domain'
import type { Data } from './domain'
import { buildReport, initialReportFilters, statementReport } from './reports'

function fixture(): Data {
  return { ...emptyData,
    contacts: [{ id: 'supplier', name: '=Fornecedor', kind: 'supplier', document: '', email: '', phone: '', address: '' }],
    properties: [{ id: 'house', name: 'Casa', code: 'C01', kind: 'house', address: '', acquisition_cents: 10000, asking_cents: 50000, budget_cents: 0, commercial_status: 'available', construction_status: 'building' }],
    accounts: [{ id: 'bank', name: 'Banco', opening_cents: 999999, segment: 'general' }],
    expenses: [{ id: 'e', property_id: 'house', contact_id: 'supplier', description: 'Cimento', category: 'materials', amount_cents: 5000, paid_cents: 2000, purchased_on: '2026-11-01', due_on: '2026-12-01', quantity: 1, unit: 'registro' }, { id: 'old', property_id: 'house', contact_id: 'supplier', description: 'Legado', category: 'services', amount_cents: 1000, paid_cents: 0, due_on: '2026-11-05', quantity: 1, unit: 'registro' }],
    ledger: [{ id: 'pay', account_id: 'bank', property_id: 'house', contact_id: 'supplier', installment_id: null, expense_id: 'e', description: 'Pagamento', category: 'materials', amount_cents: -3000, occurred_on: '2026-11-02', method: 'Pix', reversal_of: null }, { id: 'reverse', account_id: 'bank', property_id: 'house', contact_id: 'supplier', installment_id: null, expense_id: 'e', description: 'Estorno', category: 'materials', amount_cents: 1000, occurred_on: '2026-11-03', method: 'Pix', reversal_of: 'pay' }],
  }
}
const filters = () => ({ ...initialReportFilters(), from: '2026-11-01', to: '2026-11-30' })
describe('relatórios financeiros', () => {
  it('preserva centavos numéricos e estornos sem somar saldos iniciais', () => {
    const report = statementReport(fixture(), filters())
    expect(report.rows.map(row => row[6]).sort()).toEqual([-3000, 1000])
    expect(report.notes.join(' ')).toContain('20,00')
  })
  it('reconcilia o fluxo agrupado com o extrato', () => {
    const r = buildReport(fixture(), 'monthly', filters())
    expect(r.rows.reduce((sum, row) => sum + Number(row[4]), 0)).toBe(-2000)
  })
  it('filtra compras pela compra e obrigações pelo vencimento', () => {
    expect(buildReport(fixture(), 'purchases', filters()).rows.map(row => row[2])).toEqual(['Cimento'])
    expect(buildReport(fixture(), 'payables', filters()).rows.map(row => row[2])).toEqual(['Legado'])
    expect(buildReport(fixture(), 'purchases', filters()).rows[0][8]).toBe(3000)
  })
  it('não inclui compras antigas sem data em categorias do mês', () => {
    expect(buildReport(fixture(), 'categories', filters()).rows).toEqual([['Materiais', 5000]])
  })
  it('isola segmento e fornecedor', () => {
    expect(buildReport(fixture(), 'suppliers', { ...filters(), contact: 'supplier' }).rows).toHaveLength(1)
    expect(buildReport(fixture(), 'suppliers', { ...filters(), segment: 'land' }).rows).toHaveLength(0)
    expect(buildReport(fixture(), 'suppliers', { ...filters(), contact: 'unknown' }).rows).toHaveLength(0)
  })
  it('não fabrica lucro sem contrato e conta aquisição uma vez', () => {
    const row = buildReport(fixture(), 'profitability', filters()).rows[0]
    expect(row[3]).toBe(16000); expect(row[6]).toBe('Sem venda ativa')
    expect(row[7]).toBe(-2000)
  })
  function sale(): Data {
    const installment = { sale_id: 's', number: 1, amount_cents: 10000, due_on: '2026-11-10', received_cents: 4000, outstanding_cents: 6000, client_name: 'Cliente', property_code: 'C01', status: 'active' as const, schedule_version: 1 }
    const entry = { account_id: 'bank', property_id: 'house', installment_id: 'i1', expense_id: null, description: 'Parcela', category: 'sale', method: 'Pix', reversal_of: null }
    const base = fixture()
    return { ...base,
      contacts: [...base.contacts, { ...base.contacts[0], id: 'client', name: 'Cliente', kind: 'client' }],
      sales: [{ id: 's', contact_id: 'client', property_id: 'house', total_cents: 20000, sold_on: '2026-11-01', contacts: { name: 'Cliente' }, properties: { name: 'Casa', code: 'C01' } }],
      installments: [{ ...installment, id: 'i1' }, { ...installment, id: 'i2', number: 2, received_cents: 0, outstanding_cents: 10000 }],
      ledger: [...base.ledger, { ...entry, id: 'p1', amount_cents: 4000, occurred_on: '2026-11-08' }, { ...entry, id: 'p2', amount_cents: 3000, occurred_on: '2026-11-09' }, { ...entry, id: 'p3', amount_cents: -3000, occurred_on: '2026-11-10', reversal_of: 'p2' }],
    }
  }
  const cells = (report: ReturnType<typeof statementReport>, label: string) => report.rows.map(row => row[report.columns.findIndex(column => column.label === label)])
  it('mostra o valor da parcela ao lado do valor pago', () => {
    for (const report of [buildReport(sale(), 'receipts', filters()), statementReport(sale(), { ...filters(), contact: 'client' })]) {
      expect(cells(report, 'Valor da parcela')).toEqual([10000, 10000, 10000])
      expect(cells(report, 'Valor pago')).toEqual([-3000, 3000, 4000])
      expect(cells(report, 'Saldo da parcela')).toEqual([6000, 6000, 6000])
      expect(cells(report, 'Parcela')).toEqual(['1/2', '1/2', '1/2'])
      expect(cells(report, 'Situação').slice(0, 2)).toEqual(['Estorno', 'Estornado'])
      expect(report.document?.summary).toEqual([['Pagamentos recebidos', 7000], ['Estornos', -3000], ['Total pago líquido', 4000]])
    }
  })
  it('omite o total de parcelas depois de um acordo', () => {
    const data = sale(); data.installments[1] = { ...data.installments[1], schedule_version: 2 }
    expect(cells(buildReport(data, 'receipts', filters()), 'Parcela')[0]).toBe('1')
  })
  it('mantém o valor da parcela na pesquisa por cliente com outras receitas', () => {
    const data = sale(); data.ledger.push({ ...data.ledger[0], id: 'other', expense_id: null, contact_id: 'client', category: 'other_income', amount_cents: 500 })
    const report = statementReport(data, { ...filters(), contact: 'client' })
    expect(cells(report, 'Valor da parcela')).toEqual([10000, 10000, 10000, ''])
    expect(cells(statementReport(data, filters()), 'Valor da parcela')).not.toContain(10000)
  })
  it('retorna fluxo vazio para intervalo inválido', () => {
    expect(buildReport(fixture(), 'monthly', { ...filters(), from: '2026-12-01' }).rows).toEqual([])
  })
})
