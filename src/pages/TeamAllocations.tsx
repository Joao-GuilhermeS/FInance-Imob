import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EquipmentSection } from '../components/EquipmentSection'
import { AllocationDialog } from '../components/AllocationDialog'
import type { AllocationAction } from '../components/AllocationDialog'
import { FinanceTable, LedgerTable } from '../components/FinanceUI'
import { dateLabel, money } from '../lib/domain'
import type { Data, Role } from '../lib/domain'
import { filterLedger } from '../lib/financial'
import { initialReportFilters, statementReport } from '../lib/reports'
import { ReportExport } from '../components/ReportExport'
import { isOngoingWork, isWorker, teamCosts, workLabel } from '../lib/team'

type Props = { data: Data; refresh: () => Promise<void> }
const allocationDate = (value: string) => new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const zero = { cost: 0, paid: 0 }

export function TeamAllocations({ data, refresh }: Props) {
  const [action, setAction] = useState<AllocationAction | null>(null)
  const works = data.properties.filter(isOngoingWork)
  const workers = new Map(data.contacts.filter(isWorker).map(worker => [worker.id, worker]))
  const active = data.workerAllocations.filter(item => !item.ended_at && workers.has(item.worker_id))
  const totals = teamCosts(data)

  return <>
    <section className="page-heading"><div><h1>Alocação de equipe</h1><p>Trabalhadores vinculados e custos de mão de obra nas obras em andamento.</p></div></section>
    {!works.length ? <section className="panel"><div className="empty"><h3>Nenhuma obra em andamento</h3></div></section> : null}
    {works.map(work => {
      const allocations = active.filter(item => item.property_id === work.id)
      const total = totals.byWork.get(work.id) || zero
      return <section className="panel" key={work.id}>
        <div className="panel-heading">
          <div><h2>{workLabel(work)}</h2><p>Custo de mão de obra {money(total.cost)} · Pago líquido {money(total.paid)}</p></div>
          <button type="button" disabled={allocations.length === workers.size} onClick={() => setAction({ propertyId: work.id })}>Vincular trabalhador</button>
        </div>
        <FinanceTable headers={['Trabalhador', 'Função', 'Custo registrado', 'Pago líquido', 'Ações']} numeric={['Custo registrado', 'Pago líquido']}
          empty={!allocations.length ? 'Nenhum trabalhador vinculado' : undefined}>
          {allocations.map(allocation => {
            const worker = workers.get(allocation.worker_id)!
            const cost = totals.byWorker.get(`${work.id}:${worker.id}`) || zero
            return <tr key={allocation.id}>
              <td><Link className="inline-link" to={`/fornecedores/trabalhador?pessoa=${encodeURIComponent(worker.id)}`}>{worker.name}</Link></td>
              <td>{worker.profession}</td><td>{money(cost.cost)}</td><td>{money(cost.paid)}</td>
              <td><button type="button" className="small secondary" aria-label={`Encerrar vínculo de ${worker.name}`}
                onClick={() => setAction({ end: true, workerId: worker.id })}>Encerrar vínculo</button></td>
            </tr>
          })}
        </FinanceTable>
        <EquipmentSection data={data} refresh={refresh} work={work} />
      </section>
    })}
    {action ? <AllocationDialog action={action} data={data} refresh={refresh} onClose={() => setAction(null)} /> : null}
  </>
}

export function WorkerRecord({ data, refresh, role }: Props & { role: Role }) {
  const [params] = useSearchParams()
  const worker = data.contacts.find(contact => contact.id === params.get('pessoa') && isWorker(contact))
  if (!worker) return <section className="panel"><div className="empty"><h3>Trabalhador não encontrado</h3><Link to="/fornecedores">Voltar para fornecedores e trabalhadores</Link></div></section>
  return <WorkerDetails key={worker.id} data={data} refresh={refresh} role={role} workerId={worker.id} />
}

function WorkerDetails({ data, refresh, role, workerId }: Props & { role: Role; workerId: string }) {
  const [action, setAction] = useState<AllocationAction | null>(null)
  const [property, setProperty] = useState('')
  const worker = data.contacts.find(contact => contact.id === workerId)!
  const history = data.workerAllocations.filter(item => item.worker_id === workerId)
    .sort((left, right) => right.started_at.localeCompare(left.started_at))
  const current = history.find(item => !item.ended_at)
  const properties = new Map(data.properties.map(item => [item.id, item]))
  const label = (id: string | null) => {
    const work = id ? properties.get(id) : undefined
    return work ? workLabel(work) : id ? 'Obra não localizada' : 'Sem obra vinculada'
  }
  const expenses = new Map(data.expenses.filter(item => item.contact_id === workerId).map(item => [item.id, item]))
  const filters = { ...initialReportFilters(), from: '', to: '', contact: workerId, property }
  const finance = role !== 'works'
  const paymentLedger = { ...data, ledger: data.ledger.filter(entry => entry.expense_id && expenses.has(entry.expense_id)) }
  const movements = finance ? filterLedger(paymentLedger, filters) : []
  const workPayments = data.teamPayments.filter(payment => expenses.has(payment.expense_id) && (!property || payment.property_id === property))
    .sort((left, right) => right.occurred_on.localeCompare(left.occurred_on) || left.id.localeCompare(right.id))
  const hasDestination = data.properties.some(item => isOngoingWork(item) && item.id !== current?.property_id)

  return <>
    <section className="page-heading keep-title">
      <div><h1>{worker.name}</h1><p>{worker.profession}</p></div>
      <Link className="inline-link" to="/fornecedores">Fornecedores e trabalhadores</Link>
    </section>
    <section className="panel">
      <div className="panel-heading">
        <div><h2>Obra atual</h2><p>{current ? label(current.property_id) : 'Sem alocação ativa'}</p></div>
        <div className="row-actions">
          {hasDestination ? <button type="button" onClick={() => setAction({ workerId })}>{current ? 'Transferir' : 'Vincular à obra'}</button> : null}
          {current ? <button type="button" className="secondary" onClick={() => setAction({ end: true, workerId })}>Encerrar vínculo</button> : null}
        </div>
      </div>
      <FinanceTable headers={['Obra', 'Início do vínculo', 'Fim do vínculo']} empty={!history.length ? 'Nenhuma alocação registrada' : undefined}>
        {history.map(item => <tr key={item.id}><td>{label(item.property_id)}</td><td>{allocationDate(item.started_at)}</td>
          <td>{item.ended_at ? allocationDate(item.ended_at) : 'Ativo'}</td></tr>)}
      </FinanceTable>
    </section>
    <section className="panel">
      <div className="panel-heading"><div><h2>Histórico de pagamentos</h2></div>
        {finance ? <ReportExport report={statementReport(paymentLedger, filters)} /> : null}
      </div>
      <div className="panel-filter">
        <label>Obra<select value={property} onChange={event => setProperty(event.target.value)}>
          <option value="">Todas</option>
          {data.properties.map(item => <option key={item.id} value={item.id}>{workLabel(item)}</option>)}
        </select></label>
      </div>
      {finance ? <LedgerTable entries={movements} data={data} propertyColumn /> :
        <FinanceTable headers={['Data', 'Despesa', 'Obra', 'Valor', 'Movimentação']} numeric={['Valor']} title="Despesa"
          empty={!workPayments.length ? 'Nenhum pagamento encontrado' : undefined}>
          {workPayments.map(item => <tr key={item.id}>
            <td>{dateLabel(item.occurred_on)}</td><td>{expenses.get(item.expense_id)?.description}</td><td>{label(item.property_id)}</td>
            <td>{money(-item.amount_cents)}</td><td>{item.reversal_of ? 'Estorno' : 'Pagamento'}</td>
          </tr>)}
        </FinanceTable>}
    </section>
    {action ? <AllocationDialog action={action} data={data} refresh={refresh} onClose={() => setAction(null)} /> : null}
  </>
}
