import type { ComponentType, ReactNode } from 'react'

export function AdminViews<T extends string>({ id, label, value, onChange, items }: {
  id: string
  label: string
  value: T
  onChange: (value: T) => void
  items: { value: T; label: string; icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }> }[]
}) {
  return <div className="admin-view-tabs" role="tablist" aria-label={label}>
    {items.map((item, index) => <button
      key={item.value}
      type="button"
      role="tab"
      id={`${id}-tab-${item.value}`}
      aria-controls={`${id}-panel-${item.value}`}
      aria-selected={value === item.value}
      tabIndex={value === item.value ? 0 : -1}
      onClick={() => onChange(item.value)}
      onKeyDown={event => {
        const rtl = document.documentElement.dir === 'rtl'
        let next = index
        if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = items.length - 1
        else if (event.key === 'ArrowRight') next = (index + (rtl ? -1 : 1) + items.length) % items.length
        else if (event.key === 'ArrowLeft') next = (index + (rtl ? 1 : -1) + items.length) % items.length
        else return
        event.preventDefault()
        onChange(items[next].value)
        document.getElementById(`${id}-tab-${items[next].value}`)?.focus()
      }}
    ><item.icon size={18} aria-hidden={true}/><span>{item.label}</span></button>)}
  </div>
}

export function AdminViewPanel({ id, value, active, children }: {
  id: string; value: string; active: boolean; children: ReactNode
}) {
  return <div className="admin-view-panel" role="tabpanel" id={`${id}-panel-${value}`}
    aria-labelledby={`${id}-tab-${value}`} hidden={!active} data-view={value} tabIndex={0}>
    {children}
  </div>
}
