import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Search } from 'lucide-react'
import type { Data, Expense, Installment } from '../lib/domain'
import { dateLabel, money, today } from '../lib/domain'
import { dueLabel, dueLimit, dueSummary, inScope, openPayables, openReceivables, PAYABLE_REMINDER_DAYS, searchDue } from '../lib/due'
import type { Due, DueScope, Payable } from '../lib/due'
import { DataTable } from './DataTable'

const PAGE = 10
type View = 'both' | 'pay' | 'receive'
type Section<D> = {
  id: string; title: string; hint: string; link: { to: string; label: string }
  /** Singular e plural do que está na lista. */
  noun: [string, string]
  horizon: number; labels: { attention: string; overdue: string }
  main?: boolean; open: D[]; search: string; onClear: () => void; children: (items: D[]) => ReactNode
}

/** Quadros por prazo e lista de um lado da agenda. Os quadros somam os valores e filtram a lista. */
function DueSection<D extends Due<unknown>>({ id, title, hint, link, noun, horizon, labels, main, open, search, onClear, children }: Section<D>) {
  const [scope, setScope] = useState<DueScope>('attention')
  const [expanded, setExpanded] = useState('')
  const count = (value: number) => `${value} ${noun[value === 1 ? 0 : 1]}`
  const summary = useMemo(() => dueSummary(open), [open])
  const found = useMemo(() => searchDue(open, search), [open, search])
  const items = found.filter(item => inScope(item, scope))
  const searching = Boolean(search.trim())
  const elsewhere = searching ? found.length - items.length : 0
  const selection = `${scope}:${search}`
  const limit = expanded === selection ? items.length : PAGE
  const soon = `Próximos ${horizon} ${horizon === 1 ? 'dia' : 'dias'}`
  const tiles: [DueScope, string][] = [
    ['attention', `${labels.attention} até ${horizon ? dateLabel(dueLimit(horizon)).slice(0, 5) : 'hoje'}`], ['overdue', labels.overdue], ['today', 'Vencem hoje'],
    ...(horizon ? [['soon', soon] as [DueScope, string]] : []), ['all', 'Todas em aberto'],
  ]
  const nothing: Record<DueScope, string> = {
    attention: `Nenhuma ${noun[0]} vencida ou a vencer até ${dateLabel(dueLimit(horizon)).slice(0, 5)}`, overdue: `Nenhuma ${noun[0]} vencida`, today: `Nenhuma ${noun[0]} vence hoje`,
    soon: `Nenhuma ${noun[0]} vence nos próximos dias`, all: `Nenhuma ${noun[0]} em aberto`,
  }
  return <section className="due-section" aria-labelledby={id}>
    <div className="section-heading"><div><h2 id={id}>{title}</h2><p>{hint}</p></div><Link className="inline-link" to={link.to}>{link.label}<ArrowRight size={16} aria-hidden="true" /></Link></div>
    <div className={`due-tiles${main ? ' main' : ''}${horizon ? '' : ' short'}`} role="group" aria-label={`Filtrar ${title.toLocaleLowerCase('pt-BR')} por prazo`}>{tiles.map(([value, label]) =>
      <button type="button" key={value} className={`due-tile ${value}${summary[value].count ? '' : ' none'}`} aria-pressed={scope === value} onClick={() => setScope(value)}>
        <span>{label}</span><strong>{money(summary[value].amount)}</strong><small>{count(summary[value].count)}</small>
      </button>)}</div>
    <section className="panel" aria-label={`Lista de ${title.toLocaleLowerCase('pt-BR')}`}>
      {searching && items.length ? <div className="due-found"><p>{count(items.length)}{elsewhere ? `, e mais ${elsewhere} em outros prazos` : ''}</p>{elsewhere ? <button type="button" className="small text-button" onClick={() => setScope('all')}>Ver todos os prazos</button> : null}</div> : null}
      {items.length ? children(items.slice(0, limit)) : <div className="empty">{searching
        ? <><h3>Nenhuma {noun[0]} encontrada {elsewhere ? 'neste prazo' : `para “${search.trim()}”`}</h3>{elsewhere ? <p>A pesquisa encontrou {count(elsewhere)} com outro vencimento.</p> : <p>A pesquisa considera todas as {noun[1]} em aberto.</p>}{elsewhere ? <button type="button" onClick={() => setScope('all')}>Ver todos os prazos</button> : <button type="button" className="secondary" onClick={onClear}>Limpar pesquisa</button>}</>
        : <><CheckCircle2 size={28} aria-hidden="true" /><h3>{nothing[scope]}</h3>{summary.all.count ? <><p>Há {count(summary.all.count)} em aberto no total.</p><button type="button" className="secondary" onClick={() => setScope('all')}>Ver todas em aberto</button></> : null}</>}</div>}
      {items.length > limit ? <button type="button" className="text-button due-more" onClick={() => setExpanded(selection)}>Mostrar mais {count(items.length - limit)}</button> : null}
    </section>
  </section>
}

function PayablesTable({ items, onPay, onDocuments }: { items: Payable[]; onPay: (item: Expense) => void; onDocuments: (item: Expense) => void }) {
  return <DataTable headers={['Situação', 'Vencimento', 'Conta', 'Fornecedor / imóvel', 'Saldo a pagar', 'Ações']} numeric={['Saldo a pagar']} title="Conta">{items.map(({ item, pending, days, stage, supplier, property, category }) => {
    const due = dueLabel(days)
    return <tr key={item.id}><td><span className={`badge ${due.tone}`}>{due.label}</span></td><td>{dateLabel(item.due_on)}</td>
      <td className="purchase-description"><strong>{item.description}</strong><small>{category}</small></td><td>{supplier}<small>{property}</small></td>
      <td><strong className={stage === 'overdue' ? 'negative' : undefined}>{money(pending)}</strong>{item.paid_cents > 0 ? <small>de {money(item.amount_cents)}</small> : null}</td>
      <td><div className="row-actions"><button type="button" className={stage === 'overdue' || stage === 'today' ? 'small' : 'small secondary'} onClick={() => onPay(item)}>Pagar</button><button type="button" className="small secondary" onClick={() => onDocuments(item)}>Comprovantes</button></div></td></tr>
  })}</DataTable>
}

/** Agenda de vencimentos: uma pesquisa para contas a pagar e parcelas a receber, cada uma com seu prazo de aviso. */
export function DueAgenda({ data, alertDays, onPay, onDocuments, parcelTable }: { data: Data; alertDays: number; onPay: (item: Expense) => void; onDocuments: (item: Expense) => void; parcelTable: (items: Installment[]) => ReactNode }) {
  const [search, setSearch] = useState('')
  const [view, setView] = useState<View>('both')
  const reference = today()
  const payables = useMemo(() => openPayables(data, reference), [data, reference])
  const receivables = useMemo(() => openReceivables(data, alertDays, reference), [data, alertDays, reference])
  const matches = useMemo(() => search.trim() ? { pay: searchDue(payables, search).length, receive: searchDue(receivables, search).length } : null, [payables, receivables, search])
  const views: [View, string][] = [['both', 'Pagar e receber'], ['pay', 'Só a pagar'], ['receive', 'Só a receber']]
  const clear = () => setSearch('')
  return <>
    <div className="list-toolbar due-toolbar"><label className="search"><Search size={18} aria-hidden="true" /><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Pessoa, conta, imóvel, valor ou data" aria-label="Pesquisar contas a pagar e parcelas a receber" /></label>
      <div className="segmented" role="group" aria-label="Mostrar vencimentos">{views.map(([value, label]) => <button type="button" key={value} aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>)}</div>
      <p role="status">{matches ? `Encontradas: ${matches.pay} a pagar e ${matches.receive} a receber` : ''}</p></div>
    <div hidden={view === 'receive'}><DueSection id="payables-title" title="Contas a pagar" hint={`O lembrete começa ${PAYABLE_REMINDER_DAYS} dias antes do vencimento e continua até o pagamento.`} link={{ to: '/compras', label: 'Compras e despesas' }}
      noun={['conta', 'contas']} horizon={PAYABLE_REMINDER_DAYS} labels={{ attention: 'A pagar', overdue: 'Vencidas' }} main open={payables} search={search} onClear={clear}>{items => <PayablesTable items={items} onPay={onPay} onDocuments={onDocuments} />}</DueSection></div>
    <div hidden={view === 'pay'}><DueSection id="receivables-title" title="Parcelas a receber" hint={alertDays ? `O aviso começa ${alertDays} ${alertDays === 1 ? 'dia' : 'dias'} antes do vencimento, conforme Configurações.` : 'O aviso começa no dia do vencimento, conforme Configurações.'} link={{ to: '/parcelas', label: 'Parcelas e recebimentos' }}
      noun={['parcela', 'parcelas']} horizon={alertDays} labels={{ attention: 'A receber', overdue: 'Parcelas em atraso' }} open={receivables} search={search} onClear={clear}>{items => parcelTable(items.map(due => due.item))}</DueSection></div>
  </>
}
