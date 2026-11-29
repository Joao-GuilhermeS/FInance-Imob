import type { Data } from '../lib/domain'
import { EquipmentSection } from '../components/EquipmentSection'

export function Inventory({ data, refresh }: { data: Data; refresh: () => Promise<void> }) {
  return <>
    <section className="page-heading"><div><h1>Inventário</h1><p>Consulte a localização e o histórico dos equipamentos de obra.</p></div></section>
    <EquipmentSection data={data} refresh={refresh} />
  </>
}
