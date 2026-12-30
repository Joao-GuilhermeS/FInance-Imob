import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Search } from 'lucide-react'
import type { Data, Expense } from '../lib/domain'
import { dateLabel, money, today } from '../lib/domain'
import { dueLabel, inScope, openPayables, payableReminderLimit, PAYABLE_REMINDER_DAYS, payableSummary, searchPayables } from '../lib/payables'
import type { PayableScope } from '../lib/payables'
import { DataTable } from './DataTable'

const PAGE = 10
const bills = (count: number) => `${count} ${count === 1 ? 'conta' : 'contas'}`
const emptyScope: Record<PayableScope, string> = {
  attention: `Nenhuma conta vencida ou a vencer nos próximos ${PAYABLE_REMINDER_DAYS} dias`, overdue: 'Nenhuma conta vencida', today: 'Nenhuma conta vence hoje',
  soon: `Nenhuma conta vence nos próximos ${PAYABLE_REMINDER_DAYS} dias`, all: 'Nenhuma conta em aberto',
}

/** Contas a pagar por urgência. Os quadros de prazo resumem os valores e filtram a lista. */
export function PayablesAgenda({ data, onPay, onDocuments }: { data: Data; onPay: (item: Expense) => void; onDocuments: (item: Expense) => void }) {
  const [scope, setScope] = useState<PayableScope>('attention')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const reference = today()
  const open = useMemo(() => openPayables(data, reference), [data, reference])
  const summary = useMemo(() => payableSummary(open), [open])
  const found = useMemo(() => searchPayables(open, search), [open, search])
  const items = found.filter(item => inScope(item, scope))
  const elsewhere = search.trim() ? found.length - items.length : 0
  function choose(value: PayableScope) { setScope(value); setLimit(PAGE) }
  const tiles: [PayableScope, string][] = [
    ['attention', `A pagar até ${dateLabel(payableReminderLimit(reference)).slice(0, 5)}`], ['overdue', 'Vencidas'], ['today', 'Vencem hoje'],
    ['soon', `Próximos ${PAYABLE_REMINDER_DAYS} dias`], ['all', 'Todas em aberto'],
  ]
  return <section className="payables" aria-labelledby="payables-title">
    <div className="section-heading"><div><h2 id="payables-title">Contas a pagar</h2><p>O lembrete começa {PAYABLE_REMINDER_DAYS} dias antes do vencimento e continua até o pagamento.</p></div><Link className="inline-link" to="/compras">Compras e despesas<ArrowRight size={16} aria-hidden="true" /></Link></div>
    <div className="due-tiles" role="group" aria-label="Filtrar contas a pagar por prazo">{tiles.map(([value, label]) =>
      <button type="button" key={value} className={`due-tile ${value}${summary[value].count ? '' : ' none'}`} aria-pressed={scope === value} onClick={() => choose(value)}>
        <span>{label}</span><strong>{money(summary[value].amount)}</strong><small>{bills(summary[value].count)}</small>
      </button>)}</div>
    <section className="panel" aria-label="Lista de contas a pagar">
      <div className="payables-toolbar"><label className="search"><Search size={18} aria-hidden="true" /><input type="search" value={search} onChange={event => { setSearch(event.target.value); setLimit(PAGE) }} placeholder="Conta, fornecedor, imóvel, valor ou data" aria-label="Pesquisar contas a pagar" /></label>
        <p role="status">{bills(items.length)}{elsewhere ? `, e mais ${elsewhere} em outros prazos` : ''}</p>
        {elsewhere && items.length ? <button type="button" className="small text-button" onClick={() => choose('all')}>Ver todos os prazos</button> : null}</div>
      {items.length ? <DataTable headers={['Situação', 'Vencimento', 'Conta', 'Fornecedor / imóvel', 'Saldo a pagar', 'Ações']} numeric={['Saldo a pagar']} title="Conta">{items.slice(0, limit).map(({ expense, pending, days, stage, supplier, property, category }) => {
        const due = dueLabel(days)
        return <tr key={expense.id}><td><span className={`badge ${due.tone}`}>{due.label}</span></td><td>{dateLabel(expense.due_on)}</td>
          <td className="purchase-description"><strong>{expense.description}</strong><small>{category}</small></td><td>{supplier}<small>{property}</small></td>
          <td><strong className={stage === 'overdue' ? 'negative' : undefined}>{money(pending)}</strong>{expense.paid_cents > 0 ? <small>de {money(expense.amount_cents)}</small> : null}</td>
          <td><div className="row-actions"><button type="button" className={stage === 'overdue' || stage === 'today' ? 'small' : 'small secondary'} onClick={() => onPay(expense)}>Pagar</button><button type="button" className="small secondary" onClick={() => onDocuments(expense)}>Comprovantes</button></div></td></tr>
      })}</DataTable> : <div className="empty">{search.trim() ? <><h3>Nenhuma conta encontrada {elsewhere ? 'neste prazo' : `para “${search.trim()}”`}</h3><p>{elsewhere ? `A pesquisa encontrou ${bills(elsewhere)} com outro vencimento.` : 'Confira a escrita ou pesquise por outra informação da conta.'}</p>{elsewhere ? <button type="button" onClick={() => choose('all')}>Ver todos os prazos</button> : <button type="button" className="secondary" onClick={() => setSearch('')}>Limpar pesquisa</button>}</>
        : <><CheckCircle2 size={28} aria-hidden="true" /><h3>{emptyScope[scope]}</h3><p>{summary.all.count && scope !== 'all' ? `Há ${bills(summary.all.count)} em aberto no total.` : 'As despesas registradas com saldo pendente aparecem aqui.'}</p>{summary.all.count && scope !== 'all' ? <button type="button" className="secondary" onClick={() => choose('all')}>Ver todas em aberto</button> : null}</>}</div>}
      {items.length > limit ? <button type="button" className="text-button payables-more" onClick={() => setLimit(items.length)}>Mostrar mais {bills(items.length - limit)}</button> : null}
    </section>
  </section>
}
