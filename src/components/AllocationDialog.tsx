import type { Data } from '../lib/domain'
import { rpc } from '../lib/api'
import { isOngoingWork, isWorker, workLabel } from '../lib/team'
import { FormDialog } from './FormDialog'

export type AllocationAction = { workerId: string; propertyId?: string } | { propertyId: string; workerId?: string } | { end: true; workerId: string }

export function AllocationDialog({ action, data, onClose, refresh }: { action: AllocationAction; data: Data; onClose: () => void; refresh: () => Promise<void> }) {
  const current = new Map(data.workerAllocations.filter(item => !item.ended_at).map(item => [item.worker_id, item]))
  const properties = new Map(data.properties.map(property => [property.id, property]))
  const worker = data.contacts.find(contact => contact.id === action.workerId)
  const active = worker && current.get(worker.id)
  const work = active && properties.get(active.property_id)
  const ending = 'end' in action
  const target = ending ? undefined : action.propertyId
  const fields = ending ? [] : [
    ...(worker ? [] : [{
      name: 'worker', label: 'Trabalhador', options: data.contacts.filter(isWorker)
        .filter(contact => current.get(contact.id)?.property_id !== target)
        .map(contact => {
          const allocated = properties.get(current.get(contact.id)?.property_id || '')
          return { value: contact.id, label: `${contact.name} · ${contact.profession}${allocated ? ` · ${workLabel(allocated)}` : ''}` }
        }),
    }]),
    ...(target ? [] : [{
      name: 'property', label: 'Obra de destino', options: data.properties.filter(isOngoingWork)
        .filter(property => property.id !== active?.property_id)
        .map(property => ({ value: property.id, label: workLabel(property) })),
    }]),
  ]
  return <FormDialog title={ending ? 'Encerrar vínculo' : active ? 'Transferir trabalhador' : 'Vincular trabalhador'}
    submitLabel={ending ? 'Encerrar vínculo' : active ? 'Transferir' : 'Vincular'} fields={fields} onClose={onClose}
    onSave={async values => {
      const workerId = action.workerId || values.worker
      await rpc('set_worker_allocation', {
        p_worker: workerId, p_property: ending ? null : target || values.property,
        p_expected: current.get(workerId)?.id || null,
      })
      await refresh()
    }}>
    {ending ? <p>Encerrar o vínculo de {worker?.name} com {work ? workLabel(work) : 'a obra atual'}?</p>
      : <p className="form-hint">Se houver uma alocação atual, ela será encerrada e ficará no histórico.</p>}
  </FormDialog>
}
