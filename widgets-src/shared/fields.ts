import { DataSourceManager, React } from 'jimu-core'
import { FIELD_INFO, type AddressFields } from './addresses'

export interface LayerField { name: string, alias: string }
export interface LayerInfo { url: string, fields: LayerField[] }

/** Reads the address and field list of the layer picked in the widget's settings. */
export function useParcelLayer (useDataSources: any): { layer: LayerInfo | null, error: string } {
  const source = useDataSources?.[0]
  const id = source?.dataSourceId
  const [state, setState] = React.useState<{ layer: LayerInfo | null, error: string }>({ layer: null, error: '' })
  React.useEffect(() => {
    let current = true
    setState({ layer: null, error: '' })
    if (!id) return
    DataSourceManager.getInstance().createDataSourceByUseDataSource(source).then((ds: any) => {
      const url = ds?.url ?? ds?.getDataSourceJson?.()?.url
      const fields = Object.values(ds?.getSchema?.()?.fields ?? {}).map((f: any) => ({ name: f.name ?? f.jimuName, alias: f.alias ?? f.name }))
      if (!url || !fields.length) throw new Error('No layer address or fields')
      if (current) setState({ layer: { url, fields }, error: '' })
    }).catch((e: any) => {
      console.error(e)
      if (current) setState({ layer: null, error: 'The parcel layer could not be opened. Check that it still exists and is shared.' })
    })
    return () => { current = false }
  }, [id])
  return state
}

/** The layer's own spelling of a field name, ignoring case, or undefined if it has no such field. */
export const findField = (fields: LayerField[], name: string): string | undefined =>
  name ? fields.find(f => f.name.toLowerCase() === name.toLowerCase())?.name : undefined

/** The address fields as the layer spells them. Adds the label of any it lacks to `missing`. */
export function resolveAddressFields (saved: AddressFields, layer: LayerInfo | null, missing: Set<string>): AddressFields {
  const out: any = {}
  for (const [key, label, optional] of FIELD_INFO) {
    const name = saved[key]
    const real = layer ? findField(layer.fields, name) : name
    out[key] = real ?? ''
    if (!real && (name || !optional)) missing.add(label)
  }
  return out
}
