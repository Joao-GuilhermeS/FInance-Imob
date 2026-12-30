import { useEffect, useId, useRef } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'

/** Menu "…" para as ações menos usadas de uma linha ou cartão. `danger` fica separado, em vermelho. */
export function RowMenu({ label, children, danger }: { label: string; children?: ReactNode; danger?: ReactNode }) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = menu.current!
    const close = () => { if (node.matches(':popover-open')) node.hidePopover() }
    function toggle(event: Event) {
      if ((event as ToggleEvent).newState !== 'open') { removeEventListener('scroll', close, true); removeEventListener('resize', close); return }
      const anchor = trigger.current!.getBoundingClientRect()
      const below = anchor.bottom + 6 + node.offsetHeight <= innerHeight - 8
      node.style.top = `${Math.max(8, below ? anchor.bottom + 6 : anchor.top - 6 - node.offsetHeight)}px`
      node.style.left = `${Math.max(8, anchor.right - node.offsetWidth)}px`
      node.querySelector('button')?.focus({ preventScroll: true })
      addEventListener('scroll', close, true); addEventListener('resize', close)
    }
    node.addEventListener('toggle', toggle)
    return () => { node.removeEventListener('toggle', toggle); removeEventListener('scroll', close, true); removeEventListener('resize', close) }
  }, [])
  function choose(event: MouseEvent) { if ((event.target as HTMLElement).closest('button')) menu.current!.hidePopover() }
  return <>
    <button ref={trigger} type="button" className="small secondary row-menu-trigger" popoverTarget={id} aria-label={label} title="Mais ações"><MoreHorizontal size={17} aria-hidden="true" /></button>
    <div ref={menu} id={id} popover="auto" className="row-menu" onClick={choose}>{children}{danger ? <div className={children ? 'danger-group' : undefined}>{danger}</div> : null}</div>
  </>
}
