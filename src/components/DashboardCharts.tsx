import { BarChart3 } from 'lucide-react'
import { money } from '../lib/domain'
export { CashFlowChart } from './CashFlowChart'

export function ExpenseBars({ items }: { items: { label: string; value: number }[] }) {
  const total = items.reduce((sum, item) => sum + item.value, 0)
  const largest = Math.max(1, ...items.map(item => item.value))
  return <section className="panel"><div className="panel-heading"><div><h2>Despesas por categoria</h2><p>Saídas de caixa registradas no período</p></div>{total ? <div className="expense-total"><small>Total de saídas</small><strong>{money(total)}</strong></div> : null}</div>
    {total ? <ul className="expense-bars">{[...items].sort((a, b) => b.value - a.value).map(item => <li key={item.label}><span>{item.label}</span><strong>{money(item.value)}</strong><small>{(item.value / total * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</small><i aria-hidden="true"><i style={{ width: `${Math.max(0, item.value) / largest * 100}%` }} /></i></li>)}</ul>
      : <div className="chart-empty"><BarChart3 size={30} aria-hidden="true" /><strong>Nenhuma saída registrada</strong><p>A distribuição respeita o período selecionado.</p></div>}
  </section>
}
