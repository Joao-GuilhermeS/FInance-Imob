import { useState } from 'react'
import { FormDialog } from './FormDialog'
import type { Field } from './FormDialog'
import { FinanceTable } from './FinanceUI'
import { rpc } from '../lib/api'
import { cents, money } from '../lib/domain'
import type { Data, Equipment, Property } from '../lib/domain'
import { workLabel } from '../lib/team'

const categories = { machine: 'Máquina', tool: 'Ferramenta', other: 'Outro' }
const costKinds = { purchase: 'Aquisição', rent: 'Locação' }
const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }))
const equipmentLabel = (item: Equipment) => `${item.asset_code} · ${item.name}`
const movedAt = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
})

type Action =
  | { type: 'save'; item?: Equipment }
  | { type: 'move'; item?: Equipment; target?: Property }
  | { type: 'return' | 'history'; item: Equipment }

function EquipmentDialog({ action, data, refresh, close }: {
  action: Action; data: Data; refresh: () => Promise<void>; close: () => void
}) {
  const item = action.item
  const properties = data.properties.filter(property => property.kind === 'house')
  const location = (id: string | null) => {
    const property = properties.find(work => work.id === id)
    return property ? workLabel(property) : id ? 'Imóvel não localizado' : 'Estoque'
  }

  if (action.type === 'history') {
    const history = data.equipmentMovements.filter(move => move.equipment_id === action.item.id)
      .sort((a, b) => b.moved_at.localeCompare(a.moved_at) || b.id.localeCompare(a.id))
    return <FormDialog title={`Histórico · ${action.item.name}`} fields={[]} onClose={close}
      onSave={async () => {}} submitLabel="Concluir">
      <FinanceTable headers={['Data e hora', 'Origem', 'Destino', 'Responsável']}
        empty={!history.length ? 'Nenhuma movimentação registrada' : undefined}>
        {history.map(move => <tr key={move.id}>
          <td>{movedAt.format(new Date(move.moved_at))}</td>
          <td>{location(move.from_property_id)}{move.from_service ? <small>{move.from_service}</small> : null}</td>
          <td>{location(move.to_property_id)}{move.to_service ? <small>{move.to_service}</small> : null}</td>
          <td>{move.actor_name || '—'}</td>
        </tr>)}
      </FinanceTable>
    </FormDialog>
  }

  const propertyOptions = properties.map(property => ({ value: property.id, label: workLabel(property) }))
  if (action.type === 'save') {
    const cost = item?.expense_id ? data.expenses.find(expense => expense.id === item.expense_id) : undefined
    const fields: Field[] = [
      { name: 'name', label: 'Nome do equipamento', value: item?.name, maxLength: 160 },
      { name: 'asset_code', label: 'Código / patrimônio', value: item?.asset_code, maxLength: 40 },
      { name: 'category', label: 'Categoria', value: item?.category, options: options(categories) },
      { name: 'description', label: 'Descrição', value: item?.description, type: 'textarea', required: false },
      { name: 'status', label: 'Status', value: item?.property_id ? 'allocated' : 'stock',
        options: options({ stock: 'Disponível em estoque', allocated: 'Alocado em obra' }) },
      { name: 'property', label: 'Imóvel / obra', value: item?.property_id || undefined, options: propertyOptions,
        visibleWhen: values => values.status === 'allocated' },
      { name: 'service', label: 'Serviço / etapa', value: item?.service, maxLength: 160,
        visibleWhen: values => values.status === 'allocated' },
      ...(item?.expense_id ? [] : [
        { name: 'cost', label: 'Custo (R$)', type: 'number', step: '0.01', min: '0', required: false },
        { name: 'cost_kind', label: 'Tipo de custo', value: 'purchase', options: options(costKinds),
          visibleWhen: (values: Record<string, string>) => Number(values.cost) > 0 },
      ]),
    ]
    return <FormDialog title={item ? 'Editar equipamento' : 'Cadastrar equipamento'} fields={fields} onClose={close}
      onSave={async values => {
        const amount = values.cost ? cents(values.cost) : null
        await rpc('save_equipment', {
          p_id: item?.id || null, p_request: values.request_id, p_revision: item?.revision || null,
          p_name: values.name, p_category: values.category, p_code: values.asset_code, p_description: values.description,
          p_property: values.status === 'allocated' ? values.property : null, p_service: values.service || '',
          p_cost: amount, p_cost_kind: amount ? values.cost_kind : null,
        })
        await refresh()
      }}>
      {cost && item?.cost_kind ? <p className="form-hint">{costKinds[item.cost_kind]} de {money(cost.amount_cents)} registrada em Compras e despesas.</p> : null}
    </FormDialog>
  }

  const returning = action.type === 'return'
  const target = action.type === 'move' ? action.target : undefined
  const available = data.equipment.filter(equipment => equipment.property_id !== target?.id)
  const fields: Field[] = returning ? [] : [
    ...(item ? [] : [{ name: 'equipment', label: 'Equipamento', options: available.map(equipment =>
      ({ value: equipment.id, label: `${equipmentLabel(equipment)} · ${location(equipment.property_id)}` })) }]),
    ...(target ? [] : [{ name: 'property', label: 'Imóvel / obra', value: item?.property_id || undefined, options: propertyOptions }]),
    { name: 'service', label: 'Serviço / etapa', value: item?.service, maxLength: 160 },
  ]
  const title = returning ? 'Devolver ao estoque' : item?.property_id ? 'Movimentar equipamento' : 'Alocar equipamento'
  return <FormDialog title={title} fields={fields} submitLabel={title} onClose={close}
    onSave={async values => {
      const equipment = item || available.find(candidate => candidate.id === values.equipment)
      if (!equipment) throw new Error('Selecione um equipamento disponível para movimentação.')
      await rpc('move_equipment', {
        p_id: equipment.id, p_revision: equipment.revision,
        p_property: returning ? null : target?.id || values.property,
        p_service: returning ? '' : values.service,
      })
      await refresh()
    }}>
    {returning && item ? <p>Devolver {equipmentLabel(item)} ao estoque?</p> : null}
    {target ? <p className="form-hint">Destino: {workLabel(target)}. Se o equipamento estiver em outra obra, a alocação será transferida.</p> : null}
  </FormDialog>
}

export function EquipmentSection({ data, refresh, work }: { data: Data; refresh: () => Promise<void>; work?: Property }) {
  const [action, setAction] = useState<Action | null>(null)
  const items = work ? data.equipment.filter(item => item.property_id === work.id) : data.equipment
  const properties = new Map(data.properties.map(property => [property.id, property]))
  const expenses = new Map(data.expenses.map(expense => [expense.id, expense]))
  return <>
    <section className={work ? 'work-equipment' : 'panel'}>
      <div className="panel-heading">
        <div><h2>{work ? 'Equipamentos em uso' : 'Máquinas e ferramentas'}</h2></div>
        {work ? <button type="button" disabled={items.length === data.equipment.length}
          onClick={() => setAction({ type: 'move', target: work })}>Adicionar equipamento</button>
          : <button type="button" onClick={() => setAction({ type: 'save' })}>Cadastrar equipamento</button>}
      </div>
      <FinanceTable headers={['Equipamento', 'Categoria', 'Custo', 'Localização', 'Serviço / etapa', 'Ações']} numeric={['Custo']}
        empty={!items.length ? work ? 'Nenhum equipamento alocado nesta obra' : 'Nenhum equipamento cadastrado' : undefined}>
        {items.map(item => {
          const property = properties.get(item.property_id || '')
          const cost = expenses.get(item.expense_id || '')
          return <tr key={item.id}>
            <td><strong>{equipmentLabel(item)}</strong>{item.description ? <small>{item.description}</small> : null}</td>
            <td>{categories[item.category]}</td>
            <td>{cost ? money(cost.amount_cents) : '—'}{item.cost_kind ? <small>{costKinds[item.cost_kind]}</small> : null}</td>
            <td>{property ? workLabel(property) : item.property_id ? 'Imóvel não localizado' : 'Disponível em estoque'}</td>
            <td>{item.service || '—'}</td>
            <td><div className="row-actions">
              {!work ? <button type="button" className="small secondary" onClick={() => setAction({ type: 'save', item })}>Editar</button> : null}
              <button type="button" className="small secondary" onClick={() => setAction({ type: 'history', item })}>Histórico</button>
              {!work && data.properties.some(property => property.kind === 'house') ? <button type="button" className="small secondary"
                onClick={() => setAction({ type: 'move', item })}>{item.property_id ? 'Movimentar' : 'Alocar'}</button> : null}
              {item.property_id ? <button type="button" className="small secondary"
                onClick={() => setAction({ type: 'return', item })}>Devolver ao estoque</button> : null}
            </div></td>
          </tr>
        })}
      </FinanceTable>
    </section>
    {action ? <EquipmentDialog action={action} data={data} refresh={refresh} close={() => setAction(null)} /> : null}
  </>
}
