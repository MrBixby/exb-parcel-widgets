import { React } from 'jimu-core'
import { Select } from 'jimu-ui'

let count = 0

/** Esri's Select, named for screen readers: the component drops aria-label, so its button is labelled here. */
export const Dropdown = ({ label, className, style, ...rest }: any): React.ReactElement => {
  const box = React.useRef<HTMLDivElement>(null)
  const id = React.useMemo(() => `parcel-dropdown-${Date.now().toString(36)}-${count++}`, [])
  React.useEffect(() => {
    const button = box.current?.querySelector('[role=combobox]')
    if (!button) return
    if (!button.id) button.id = `${id}-button`
    button.setAttribute('aria-labelledby', `${id} ${button.id}`)
  })
  return <div ref={box} className={className} style={{ width: '100%', ...style }}>
    <span id={id} hidden>{label}</span>
    <Select style={{ width: '100%' }} {...rest} />
  </div>
}
