import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { FilterX, SlidersHorizontal } from 'lucide-react'

/** Busca e período à vista; os demais filtros abrem em "Filtros". No celular, só a busca fica à vista. */
export function FilterPanel({ label, title, search, period, shortcuts, active, resetLabel, onReset, children, message }: { label: string; title: string; search: ReactNode; period: ReactNode; shortcuts?: ReactNode; active: number; resetLabel: string; onReset: () => void; children: ReactNode; message?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return <section className={`panel filters${open ? ' is-open' : ''}`} aria-label={label}>
    <h2 className="sr-only">{title}</h2>
    <div className="filter-row">
      {search}
      <div className="filter-period">{period}</div>
      <button type="button" className="secondary filter-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(current => !current)}><SlidersHorizontal size={16} aria-hidden="true" />Filtros{active ? <span className="badge">{active}<span className="sr-only"> em uso</span></span> : null}</button>
      <button type="button" className="secondary filter-reset" onClick={onReset}><FilterX size={16} aria-hidden="true" />{resetLabel}</button>
    </div>
    {shortcuts ? <div className="filter-shortcuts">{shortcuts}</div> : null}
    {active && !open ? <p className="filter-active" role="status">{active === 1 ? '1 filtro em uso' : `${active} filtros em uso`}</p> : null}
    <div id={id} className={`filter-extra${open ? ' open' : ''}`}>{children}</div>
    {message}
  </section>
}
