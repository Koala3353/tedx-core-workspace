import { useRef } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { SegmentedTabs, Switch, announce } from '../../components/stage'
import type { WidgetId } from '../../app/widgetCatalog'
import { allowedWidgets, moveWidget, type Layout, type LayoutAudience } from './layout'
import { widgetInfo } from './widgets'

/**
 * The list of Today sections: shown ones first, in order, with move up/down and a size choice;
 * hidden ones after them. The switch shows or hides a section. Changes apply through onChange.
 */
export function SectionEditor({ layout, audience, onChange, disabled = false, label = 'Sections on Today' }: {
  layout: Layout; audience: LayoutAudience; onChange: (layout: Layout) => void; disabled?: boolean; label?: string
}) {
  const list = useRef<HTMLOListElement>(null)
  const catalog = allowedWidgets(audience)
  const hidden = catalog.filter(c => !layout.widgets.some(w => w.id === c.id))
  const name = (id: WidgetId) => widgetInfo[id].label

  function move(id: WidgetId, direction: -1 | 1) {
    const next = moveWidget(layout, id, direction), index = next.widgets.findIndex(w => w.id === id)
    onChange(next)
    announce(`${name(id)} moved to position ${index + 1} of ${next.widgets.length}`)
    // Keep focus on the same control after the row moves; at the ends, on the other arrow.
    requestAnimationFrame(() => {
      const row = list.current?.querySelector(`[data-section="${id}"]`)
      const target = row?.querySelector<HTMLButtonElement>(`button[data-direction="${direction}"]:not(:disabled)`) ?? row?.querySelector<HTMLButtonElement>('button[data-direction]:not(:disabled)')
      target?.focus()
    })
  }
  function toggle(id: WidgetId, on: boolean) {
    onChange(on ? { ...layout, widgets: [...layout.widgets, { id, size: 'compact' }] } : { ...layout, widgets: layout.widgets.filter(w => w.id !== id) })
    announce(on ? `${name(id)} shown, at the end` : `${name(id)} hidden`)
  }
  function resize(id: WidgetId, size: 'wide' | 'compact') {
    onChange({ ...layout, widgets: layout.widgets.map(w => w.id === id ? { ...w, size } : w) })
  }

  return <ol className="sx-list" ref={list} aria-label={label} data-disabled={disabled || undefined}>
    {layout.widgets.map((w, index) => {
      const info = widgetInfo[w.id]
      return <li key={w.id} className="sx-row" data-section={w.id}>
        <span className="sx-row__move">
          <button type="button" className="sx-move press" data-direction="-1" aria-label={`Move ${info.label} up`} disabled={disabled || index === 0} onClick={() => move(w.id, -1)}><ChevronUp size={18} strokeWidth={2} aria-hidden="true" /></button>
          <button type="button" className="sx-move press" data-direction="1" aria-label={`Move ${info.label} down`} disabled={disabled || index === layout.widgets.length - 1} onClick={() => move(w.id, 1)}><ChevronDown size={18} strokeWidth={2} aria-hidden="true" /></button>
        </span>
        <span className="sx-row__txt"><span className="sx-row__title">{info.label}</span><span className="sx-row__meta">{info.hint}</span></span>
        <span className="sx-row__size">
          <SegmentedTabs as="radio" size="sm" label={`Width of ${info.label}`} value={w.size} onChange={size => { if (!disabled) resize(w.id, size) }}
            options={[{ value: 'wide', label: 'Full' }, { value: 'compact', label: 'Half' }]} />
        </span>
        <Switch checked label={`Show ${info.label}`} disabled={disabled} onChange={on => toggle(w.id, on)} />
      </li>
    })}
    {hidden.map(c => {
      const info = widgetInfo[c.id]
      return <li key={c.id} className="sx-row sx-row--off" data-section={c.id}>
        <span className="sx-row__move" aria-hidden="true" />
        <span className="sx-row__txt"><span className="sx-row__title">{info.label}</span><span className="sx-row__meta">Hidden · {info.hint.toLowerCase()}</span></span>
        <span className="sx-row__size" />
        <Switch checked={false} label={`Show ${info.label}`} disabled={disabled} onChange={on => toggle(c.id, on)} />
      </li>
    })}
  </ol>
}
