import { Children, cloneElement, Fragment, isValidElement, useEffect, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'

export type TableLayout = {
  headers: string[]
  /** Colunas de valores, alinhadas à direita. */
  numeric?: string[]
  /** No celular, colunas que formam o topo do cartão. Por padrão: a primeira e a última numérica. */
  title?: string
  value?: string
  /** Cartão mais baixo no celular, com a ação ao lado dos detalhes. */
  compact?: boolean
}
type Element = ReactElement<{ children?: ReactNode; className?: string }>

function flatten(node: ReactNode): Element[] {
  return Children.toArray(node).flatMap(item => !isValidElement(item) ? [] : item.type === Fragment ? flatten((item as Element).props.children) : [item as Element])
}

/** Tabela no computador e cartões no celular, a partir das mesmas linhas `<tr><td>`. */
export function DataTable({ headers, numeric = [], title = headers[0], value = numeric.at(-1), compact, children }: TableLayout & { children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [scrolls, setScrolls] = useState(false)
  useEffect(() => {
    const node = wrap.current!
    const observer = new ResizeObserver(() => setScrolls(node.scrollWidth > node.clientWidth + 1))
    observer.observe(node); observer.observe(node.firstElementChild!)
    return () => observer.disconnect()
  }, [])
  const kinds = headers.map(header => [
    header === title ? 'title' : header === value ? 'value' : header === 'Situação' ? 'status' : /^(Aç(ão|ões)|Cadastro|Comprovantes|Situação \/ recibo)$/.test(header) ? 'actions' : '',
    numeric.includes(header) ? 'numeric' : '',
  ].filter(Boolean).join(' '))
  return <div ref={wrap} className={`table-wrap${scrolls ? ' scrolls' : ''}`}>
    <table className={`data-table${compact ? ' compact' : ''}`} role="table">
      <thead role="rowgroup"><tr role="row">{headers.map((header, index) => <th key={header} scope="col" role="columnheader" className={kinds[index]}>{header}</th>)}</tr></thead>
      <tbody role="rowgroup">{flatten(children).map(row => cloneElement(row as ReactElement<Record<string, unknown>>, { role: 'row' }, flatten(row.props.children).map((cell, index) =>
        cloneElement(cell as ReactElement<Record<string, unknown>>, {
          key: headers[index], role: 'cell', 'data-label': headers[index],
          className: [cell.props.className, kinds[index]].filter(Boolean).join(' ') || undefined,
        }, <div className="cell">{cell.props.children}</div>))))}</tbody>
    </table>
  </div>
}
