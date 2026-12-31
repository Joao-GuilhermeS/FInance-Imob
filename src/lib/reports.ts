import type { Data, Entry, Installment } from './domain'
import { dateLabel, installmentLabel, installmentOutstanding, money, today } from './domain'
import { defaultLedgerFilters, entryDetails, filterLedger, financialCategories, financialIndex, financialRecord, ledgerTotals } from './financial'
import type { LedgerFilters } from './financial'
import type { Report, ReportColumn } from './report-export'
import { cashBuckets, validPeriod } from './dashboard'

export const reportTypes = { statement: 'Extrato financeiro', monthly: 'Fluxo de caixa por período', sales: 'Vendas e contratos', receivables: 'Carteira de parcelas', receipts: 'Recebimentos de parcelas', payables: 'Contas a pagar', purchases: 'Compras e despesas', labor: 'Mão de obra e serviços', categories: 'Despesas por categoria', profitability: 'Custo e resultado por imóvel', suppliers: 'Ficha de fornecedor' }
export type ReportKind = keyof typeof reportTypes
export type ReportFilters = LedgerFilters & { status: string }
const text = (label: string): ReportColumn => ({ label })
const amount = (label: string): ReportColumn => ({ label, kind: 'money' })
const total = (label: string): ReportColumn => ({ label, kind: 'money', total: true })
const remarks: ReportColumn = { label: 'Observações', optional: true }
const day = (label: string): ReportColumn => ({ label, kind: 'date' })
export function initialReportFilters(): ReportFilters { return { ...defaultLedgerFilters(), status: '' } }
type Content = Pick<Report, 'title' | 'columns' | 'rows'> & { criteria: [string, string][]; summary?: [string, number][]; remarks?: string }
/** As notas alimentam a tela, o XLSX e o CSV; o PDF usa os mesmos dados separados por assunto. */
function compose({ title, columns, rows, criteria, summary = [], remarks = '' }: Content): Report {
  const notes = [criteria.map(item => item.join(': ')).join(' · '), summary.map(([label, value]) => `${label}: ${money(value)}`).join(' · '), remarks].filter(Boolean)
  return { title, notes, columns, rows, document: { criteria, summary, remarks } }
}
/** "9/24" quando o cronograma é o original; após um acordo a numeração continua, e o total deixaria de fazer sentido. */
function installmentNumber(item: Installment, schedule: Installment[]) {
  if (item.number === 0) return 'Entrada'
  return schedule.some(other => (other.schedule_version ?? 1) !== 1) ? String(item.number) : `${item.number}/${Math.max(...schedule.map(other => other.number))}`
}
function entryStatus(entry: Entry, reversed: boolean, regular = 'Confirmado') { return entry.reversal_of ? 'Estorno' : reversed ? 'Estornado' : regular }
function installmentsReport(data: Data, filters: LedgerFilters, entries: Entry[], title: string): Report {
  const index = financialIndex(data), schedules = new Map<string, Installment[]>()
  for (const item of data.installments) schedules.set(item.sale_id, [...(schedules.get(item.sale_id) || []), item])
  const reversals = entries.filter(entry => entry.reversal_of).reduce((sum, entry) => sum + entry.amount_cents, 0), net = ledgerTotals(entries).result
  return compose({
    title, criteria: filterCriteria(data, filters),
    summary: [['Pagamentos recebidos', net - reversals], ['Estornos', reversals], ['Total pago líquido', net]],
    remarks: 'Valor da parcela é o valor contratado; valor pago é o que o cliente pagou naquela data. Saldo e situação refletem a posição atual da parcela, incluindo pagamentos fora do período. Estornos aparecem com sinal negativo.',
    columns: [day('Pagamento'), text('Cliente'), text('Imóvel'), text('Referente a quê?'), text('Parcela'), day('Vencimento'), amount('Valor da parcela'), total('Valor pago'), amount('Saldo da parcela'), text('Situação'), text('Forma'), text('Conta'), remarks],
    rows: entries.map(entry => {
      const detail = entryDetails(entry, index), item = detail.installment
      return [entry.occurred_on, detail.contact?.name || item?.client_name || '', detail.property?.code || item?.property_code || '', entry.description,
        item ? installmentNumber(item, schedules.get(item.sale_id)!) : '', item?.due_on || '', item ? item.amount_cents : '', entry.amount_cents, item ? installmentOutstanding(item) : '',
        entryStatus(entry, detail.reversed, item && installmentLabel(item).label), entry.method, detail.account?.name || '', entry.notes || '']
    }),
  })
}
/** Extrato por data de caixa. Se a pesquisa só trouxer parcelas, usa o formato de parcelas; na pesquisa por pessoa com outros lançamentos, acrescenta o valor da parcela. */
export function statementReport(data: Data, filters: LedgerFilters): Report {
  const index = financialIndex(data), entries = filterLedger(data, filters), totals = ledgerTotals(entries)
  if (entries.length && entries.every(entry => entryDetails(entry, index).installment)) return installmentsReport(data, filters, entries, 'Extrato financeiro')
  const priced = Boolean(filters.contact) && entries.some(entry => entryDetails(entry, index).installment)
  return compose({
    title: 'Extrato financeiro', criteria: filterCriteria(data, filters),
    summary: [['Entradas', totals.income], ['Saídas', totals.outcome], ['Resultado de caixa', totals.result]],
    remarks: 'Estornos permanecem no histórico com sinal inverso. Resultado de caixa não equivale a lucro líquido contábil.',
    columns: [day('Data'), text('Referente a quê?'), text('Categoria'), text('Pessoa'), text('Imóvel'), text('Conta'), ...(priced ? [amount('Valor da parcela')] : []), total('Valor'), text('Forma'), text('Situação'), remarks],
    rows: entries.map(entry => { const detail = entryDetails(entry, index); return [entry.occurred_on, entry.description, financialCategories[detail.category] || detail.category, detail.contact?.name || '', detail.property?.code || 'Empresa', detail.account?.name || '', ...(priced ? [detail.installment?.amount_cents ?? ''] : []), entry.amount_cents, entry.method, entryStatus(entry, detail.reversed), entry.notes || ''] }),
  })
}
const segments: Record<string, string> = { land: 'Terrenos', house: 'Casas', company: 'Empresa' }
const operations: Record<string, string> = { in: 'Entradas no caixa', out: 'Saídas do caixa', reversal: 'Somente estornos' }
export function filterCriteria(data: Data, filters: LedgerFilters): [string, string][] {
  const property = data.properties.find(p => p.id === filters.property)
  const criteria: [string, string][] = [
    ['Período', `${filters.from ? dateLabel(filters.from) : 'início'} a ${filters.to ? dateLabel(filters.to) : 'atual'}`],
    ['Segmento', segments[filters.segment] || 'Consolidado'],
    ['Imóvel', property ? `${property.code} · ${property.name}` : filters.property],
    ['Pessoa', data.contacts.find(p => p.id === filters.contact)?.name || filters.contact],
    ['Conta', data.accounts.find(a => a.id === filters.account)?.name || filters.account],
    ['Categoria', financialCategories[filters.category] || filters.category],
    ['Operação', operations[filters.operation] || filters.operation],
    ['Busca', filters.search],
  ]
  return criteria.filter(item => item[1])
}
export function filterDescription(data: Data, filters: LedgerFilters) { return filterCriteria(data, filters).map(item => item.join(': ')).join(' · ') }
export function buildReport(data: Data, kind: ReportKind, filters: ReportFilters): Report {
  const index = financialIndex(data)
  const criteria: [string, string][] = kind === 'profitability' ? [['Período', 'Posição atual'], ...filterCriteria(data, { ...filters, from: '', to: '', contact: '' }).slice(1)] : filterCriteria(data, filters)
  const status = kind === 'receivables' && { paid: 'Pagas', late: 'Vencidas', pending: 'A receber' }[filters.status]
  if (status) criteria.push(['Situação', status])
  const period = (date: string | null | undefined) => !(filters.from || filters.to) || Boolean(date && (!filters.from || date >= filters.from) && (!filters.to || date <= filters.to))
  const propertyMatches = (id: string | null) => (!filters.property || id === filters.property) && (!filters.segment || (index.properties.get(id || '')?.kind || 'company') === filters.segment)
  const personMatches = (id: string | null) => !filters.contact || id === filters.contact
  const expenses = data.expenses.filter(e => propertyMatches(e.property_id) && personMatches(e.contact_id))
  const report = (columns: ReportColumn[], rows: Report['rows'], extra = ''): Report => compose({ title: reportTypes[kind], criteria, remarks: extra, columns, rows })
  if (kind === 'statement') return statementReport(data, filters)
  if (kind === 'monthly') {
    if (!validPeriod({ from: filters.from, to: filters.to })) return report([text('Período'), amount('Entradas'), amount('Saídas'), amount('Resultado')], [], 'Selecione um período válido de até dez anos.')
    return report([day('De'), day('Até'), total('Entradas'), total('Saídas'), total('Resultado')], cashBuckets(filterLedger(data, filters), { from: filters.from, to: filters.to }).map(b => [b.from, b.to, b.income, b.outcome, b.result]), 'Movimentações por data de caixa, incluindo estornos. Até 12 intervalos proporcionais ao período selecionado; não inclui saldos iniciais.')
  }
  if (kind === 'sales') return report([day('Venda'), text('Cliente'), text('Imóvel'), amount('Contratado'), text('Situação')], data.sales.filter(s => propertyMatches(s.property_id) && personMatches(s.contact_id) && period(s.sold_on)).map(s => [s.sold_on, s.contacts.name, s.properties.code, s.total_cents, s.status === 'cancelled' ? 'Cancelada' : 'Ativa']), 'Filtro por data da venda. Valor contratado é separado de recebimentos; contratos cancelados são identificados.')
  if (kind === 'receipts') {
    const selected = { ...filters, category: 'sale' }
    return installmentsReport(data, selected, filterLedger(data, selected), reportTypes.receipts)
  }
  if (kind === 'receivables') return report([text('Cliente'), text('Imóvel'), text('Parcela'), day('Vencimento'), amount('Valor'), total('Recebido líquido'), total('Saldo'), text('Situação')], data.installments.filter(i => propertyMatches(data.sales.find(s => s.id === i.sale_id)?.property_id || null) && personMatches(data.sales.find(s => s.id === i.sale_id)?.contact_id || null) && period(i.due_on)).filter(i => !filters.status || (filters.status === 'paid' ? installmentLabel(i).label === 'Paga' : filters.status === 'late' ? installmentOutstanding(i) > 0 && i.due_on < today() : installmentOutstanding(i) > 0)).map(i => [i.client_name, i.property_code, i.number === 0 ? 'Entrada' : i.number, i.due_on, i.amount_cents, i.received_cents, installmentOutstanding(i), installmentLabel(i).label]), 'Filtro por vencimento; valores recebidos e saldos refletem a posição atual, incluindo pagamentos fora do período. Parcelas encerradas preservam seu status.')
  if (kind === 'profitability') return report([text('Imóvel'), amount('Terreno / aquisição'), amount('Demais custos'), amount('Custo acumulado'), amount('Contratado ativo'), amount('Recebido líquido'), amount('Resultado bruto previsto'), amount('Caixa registrado')], data.properties.filter(p => propertyMatches(p.id)).map(p => { const r = financialRecord(data, 'property', p.id); return [p.code, p.acquisition_cents, r.cost - p.acquisition_cents, r.cost, r.contracted, r.received, r.forecast === null ? 'Sem venda ativa' : r.forecast, r.cash] }), 'Posição atual acumulada de cada imóvel; independe do período. Não aplica filtro por pessoa. Aquisição contada uma vez; custos incorridos, ainda que não pagos. Resultado bruto previsto = contrato ativo − custo acumulado; caixa registrado exclui saldo inicial.')
  if (kind === 'categories') {
    const categories = new Map<string, number>()
    for (const e of expenses.filter(e => !['acquisition', 'refund'].includes(e.category) && period(e.purchased_on))) categories.set(e.category, (categories.get(e.category) || 0) + e.amount_cents)
    return report([text('Categoria'), total('Custo registrado')], [...categories].map(([category, value]) => [financialCategories[category] || category, value]), 'Por data da compra/contratação, independente do pagamento. Aquisições e devoluções não integram custos operacionais. Registros antigos sem data ficam fora de períodos delimitados.')
  }
  const items = expenses.filter(e => kind === 'payables' ? e.amount_cents > e.paid_cents && period(e.due_on) : period(e.purchased_on) && (kind === 'suppliers' || !['acquisition', 'refund'].includes(e.category)) && (kind !== 'labor' || ['labor', 'services'].includes(e.category)))
  return report([day('Compra'), day('Vencimento'), text('Referente a quê?'), text('Categoria'), text('Fornecedor'), text('Imóvel'), total('Valor'), total('Pago atual'), total('Saldo atual'), remarks], items.map(e => [e.purchased_on || '', e.due_on, e.description, financialCategories[e.category] || e.category, index.contacts.get(e.contact_id || '')?.name || 'Sem fornecedor', index.properties.get(e.property_id || '')?.code || 'Empresa', e.amount_cents, e.paid_cents, Math.max(e.amount_cents - e.paid_cents, 0), e.notes || '']), kind === 'payables' ? 'Filtro por vencimento. Saldo atual inclui pagamentos fora do período.' : 'Filtro por data da compra/contratação. Pago e saldo refletem a posição atual; pagamentos detalhados disponíveis no extrato por fornecedor. Registros sem data ficam fora de períodos delimitados.')
}
