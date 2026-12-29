/** @jsx jsx */
import { React, ReactRedux, jsx, type AllWidgetProps } from 'jimu-core'
import { Alert, Button, Checkbox, Label, Loading, WidgetPlaceholder } from 'jimu-ui'
import esriRequest from 'esri/request'
import FeatureLayer from 'esri/layers/FeatureLayer'
import { isAddress, labelText } from '../../../parcel-report/src/config'
import { findField, resolveAddressFields, useParcelLayer } from '../../../shared/fields'
import { download, panelStyle } from '../../../shared/picker'
import { captureMap, loadLogo } from '../../../parcel-report/src/runtime/capture'
import { reportPdf, yearLabel, type MapPicture, type RelatedSummary } from '../../../parcel-report/src/runtime/report-pdf'
import builtInLogo from '../../../parcel-report/src/runtime/assets/logo.png'
import { DEFAULT_PADDING, mapNote, mapWidth, paddingFor, PROPERTY_MAP_ASPECT, type Config } from '../config'
import { countParcels, openHiddenMap, parcelShapes, readRecord, selectionLayer, shapeAcres, type HiddenMap } from '../../../property-report/src/runtime/map'
import { containingNote, inClauses, isPersonal, members, quote, resolve, type Family, type Link } from './related'

const { useEffect, useMemo, useRef, useState } = React
const DEFAULT_FIELDS = { related: 'RELATED_PNUM', parent: 'PARENT_PNUM', type: 'REL_TYPE', label: 'REL_LABEL' }

/**
 * The link table's own spelling of the field names: publishing can change their case (Enterprise lowercases them),
 * and its queries are case-sensitive.
 */
const spelled = new Map<string, Promise<Config['relatedFields']>>()
function tableFields (url: string, want: Config['relatedFields']): Promise<Config['relatedFields']> {
  const key = url + '|' + JSON.stringify(want)
  if (!spelled.has(key)) {
    spelled.set(key, esriRequest(url.replace(/\/+$/, ''), { query: { f: 'json' }, responseType: 'json' }).then(res => {
      const names: string[] = (res.data?.fields ?? []).map((x: any) => String(x.name))
      const fix = (n: string): string => names.find(x => x.toLowerCase() === n.toLowerCase()) ?? n
      return { related: fix(want.related), parent: fix(want.parent), type: fix(want.type), label: fix(want.label) }
    }).catch(e => { spelled.delete(key); throw e }))
  }
  return spelled.get(key)!
}

/** Rows of the hosted link table that match a where clause. */
async function queryLinks (url: string, f: Config['relatedFields'], where: string): Promise<Link[]> {
  const res = await esriRequest(`${url.replace(/\/+$/, '')}/query`, {
    query: { where, outFields: [f.related, f.parent, f.type, f.label].join(','), returnGeometry: false, f: 'json' }, responseType: 'json'
  })
  if (res.data?.error) throw new Error(res.data.error.message)
  return (res.data?.features ?? []).map((x: any): Link => ({
    related: String(x.attributes[f.related] ?? '').trim(), parent: String(x.attributes[f.parent] ?? '').trim(),
    type: String(x.attributes[f.type] ?? '').trim(), label: String(x.attributes[f.label] ?? '').trim()
  }))
}

interface Related { family: Family, children: Link[] }

const Widget = (props: AllWidgetProps<any>): React.ReactElement => {
  const saved: Config = useMemo(() => props.config.asMutable ? props.config.asMutable({ deep: true }) : props.config, [props.config])
  const { layer, error: layerError } = useParcelLayer(props.useDataSources)
  const dataSourceId: string | undefined = props.useDataSources?.[0]?.dataSourceId
  const selectedId: string | undefined = ReactRedux.useSelector((state: any) => state.dataSourcesInfo?.[dataSourceId ?? '']?.selectedIds?.[0])

  const { config, missing } = useMemo(() => {
    const missing = new Set<string>()
    const addressFields = resolveAddressFields(saved.addressFields, layer, missing)
    const fields = saved.fields.map(f => {
      if (isAddress(f.format)) return f
      const name = layer ? findField(layer.fields, f.name) : f.name
      if (!name) missing.add(yearLabel(f.label, saved.taxYear))
      return { ...f, name: name ?? '' }
    })
    return { config: { ...saved, addressFields, fields }, missing: [...missing] }
  }, [saved, layer])

  const relFields = { ...DEFAULT_FIELDS, ...(config.relatedFields ?? {}) }
  const relatedOn = !!config.relatedTableUrl
  const mapsOn = !!(config.webMapId && config.parcelLayerUrl && config.parcelLayerField)

  const [record, setRecord] = useState<Record<string, any> | null>(null)
  const [related, setRelated] = useState<Related | null>(null)
  /** The parcel the map shows (the record's own or the one that contains it); '' for no map; null while checking. */
  const [mapPin, setMapPin] = useState<string | null>(null)
  const [includeRelated, setIncludeRelated] = useState(false)
  const [includeMap, setIncludeMap] = useState(saved.mapStartsOn !== false)
  const [building, setBuilding] = useState(false)
  const [done, setDone] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const hidden = useRef<Promise<HiddenMap> | null>(null)
  useEffect(() => () => { void hidden.current?.then(h => { h.destroy() }).catch(() => {}) }, [])
  useEffect(() => { const old = hidden.current; hidden.current = null; void old?.then(h => { h.destroy() }).catch(() => {}) }, [config.webMapId, config.webMapPortal, config.mapTextSize])

  const number = record ? String(record[config.addressFields.parcel] ?? '').trim() : ''

  useEffect(() => {
    setRecord(null); setRelated(null); setMapPin(null); setIncludeRelated(false); setDone(''); setNote(''); setError('')
    if (!layer || selectedId === undefined || selectedId === null || missing.length) return
    let current = true
    const notes: string[] = []
    ;(async () => {
      const attrs = await readRecord(layer.url, selectedId)
      if (!current) return
      if (!attrs) { setError('The selected property could not be read. Select it again.'); return }
      setRecord(attrs)
      const pin = String(attrs[config.addressFields.parcel] ?? '').trim()
      let rel: Related | null = null
      if (relatedOn && pin) {
        try {
          const f = await tableFields(config.relatedTableUrl, relFields)
          const links = await queryLinks(config.relatedTableUrl, f, `${f.related} = ${quote(pin)} OR ${f.parent} = ${quote(pin)}`)
          const family = resolve(pin, links, config.soloTypes ?? ['BOLL'])
          let all = links
          if (family.role === 'child' && family.canInclude) all = await queryLinks(config.relatedTableUrl, f, `${f.parent} = ${quote(family.parent!)}`)
          rel = { family, children: family.parent ? members(family.parent, all) : [] }
        } catch (e) {
          console.error(e)
          notes.push('Related records could not be looked up, so the report covers only this property.')
        }
      }
      if (!current) return
      setRelated(rel)
      // The record's own parcel when it has one, otherwise the parcel that contains it.
      let shown = ''
      if (mapsOn && pin) {
        try {
          const candidates = [pin, ...(rel?.family.parent && rel.family.parent !== pin ? [rel.family.parent] : [])]
          for (const c of candidates) { if (await countParcels(config.parcelLayerUrl, config.parcelLayerField, c) > 0) { shown = c; break } }
        } catch (e) {
          console.error(e)
          notes.push('The parcel map could not be checked, so the report will have no map.')
        }
      }
      if (!current) return
      setMapPin(shown)
      setNote(notes.join(' '))
    })().catch(e => {
      console.error(e)
      if (current) setError('The selected property could not be read. Check that the table is still shared.')
    })
    return () => { current = false }
  }, [layer, selectedId, missing.length, mapsOn, relatedOn, config.addressFields.parcel, config.parcelLayerUrl, config.parcelLayerField, config.relatedTableUrl])

  const family = related?.family
  const count = related?.children.length ?? 0
  const offerRelated = !!family?.canInclude && (family.role === 'parent' ? count > 0 : true)
  // With related records the parent comes first, so the map is always the parent's.
  const reportMapPin = includeRelated && offerRelated && family?.parent ? family.parent : mapPin
  // Records added to the report: a parent's children, or a child's parent plus its siblings (the same number).
  const relatedCount = count

  /** Every record in the report, parent first; null entries were not found in the property table. */
  const familyRecords = async (): Promise<Array<Record<string, any>>> => {
    const parent = family!.parent!
    const pins = [parent, ...related!.children.map(c => c.related)]
    const field = config.addressFields.parcel
    const found = new Map<string, Record<string, any>>()
    const table = new FeatureLayer({ url: layer!.url })
    for (const where of inClauses(field, pins)) {
      const res = await table.queryFeatures({ where, outFields: ['*'], returnGeometry: false })
      res.features.forEach((f: any) => { found.set(String(f.attributes[field] ?? '').trim(), f.attributes) })
    }
    return pins.map(p => found.get(p)).filter(Boolean) as Array<Record<string, any>>
  }

  const summaryFor = (rows: Array<Record<string, any>>): RelatedSummary => {
    const field = config.addressFields.parcel
    const byPin = new Map(related!.children.map(c => [c.related, c]))
    const valueFields = (config.valueFields?.length ? config.valueFields : ['sar1_mbor', 'tax']).map(n => layer ? (findField(layer.fields, n) ?? n) : n)
    const valueLabels = valueFields.map(n => {
      const f = config.fields.find(x => x.name.toLowerCase() === n.toLowerCase())
      return f ? yearLabel(f.label, config.taxYear) : n
    })
    const classField = layer ? (findField(layer.fields, config.classField || 'prtyclasstext') ?? config.classField) : config.classField
    const parent = family!.parent!
    const n = rows.length - 1
    const hasPersonal = related!.children.some(c => isPersonal(c.type))
    const hasCert = related!.children.some(c => /NEZ|IFT|OPRA|PILOT/i.test(c.type))
    return {
      heading: `Parcel ${parent} and ${n} related ${n === 1 ? 'record' : 'records'}`,
      valueLabels,
      rows: rows.map(r => {
        const pin = String(r[field] ?? '').trim()
        const link = byPin.get(pin)
        return {
          pin, cls: String(r[classField] ?? '').trim(), rel: pin === parent ? 'Parent parcel' : (link?.label || 'Related record'),
          values: valueFields.map(v => r[v]), personal: !!link && isPersonal(link.type), selected: pin === number
        }
      }),
      note: [
        number !== parent ? `The selected record, ${number}, is in bold.` : '',
        hasPersonal ? 'Personal property is totaled separately and is not part of the parcel\'s real property value. Personal property is matched to the parcel by its address.' : '',
        hasCert ? 'Certificate properties (NEZ, IFT, OPRA) pay a specific tax instead of the regular property tax; their values are shown for reference.' : ''
      ].filter(Boolean).join(' ')
    }
  }

  const create = async (): Promise<void> => {
    if (!record) return
    setBuilding(true); setDone(''); setError('')
    const notes: string[] = []
    try {
      let logo = null
      try {
        logo = await loadLogo(config.logoUrl || builtInLogo)
      } catch (e) {
        console.error(e)
        notes.push('The logo could not be loaded, so the report was made without it. Check the logo address in the widget settings.')
      }
      let rows = [record]
      let summary: RelatedSummary | null = null
      if (includeRelated && offerRelated) {
        try {
          rows = await familyRecords()
          if (!rows.some(r => String(r[config.addressFields.parcel] ?? '').trim() === number)) rows.push(record)
          summary = summaryFor(rows)
        } catch (e) {
          console.error(e)
          rows = [record]
          notes.push('The related records could not be read, so the report covers only this property.')
        }
      }
      const pin = summary ? family!.parent! : mapPin
      let map: MapPicture | null = null
      if (includeMap && pin) {
        try {
          hidden.current = hidden.current ?? openHiddenMap(config.webMapId, config.webMapPortal, mapWidth(config.mapTextSize), PROPERTY_MAP_ASPECT)
          const { view } = await hidden.current.catch(e => { hidden.current = null; throw e })
          const shapes = await parcelShapes(config.parcelLayerUrl, config.parcelLayerField, pin, view.spatialReference)
          if (shapes.length) {
            const outline = selectionLayer(shapes)
            view.map.add(outline)
            try {
              const labelRecord = rows.find(r => String(r[config.addressFields.parcel] ?? '').trim() === pin) ?? record
              const label = pin === number || labelRecord !== record ? labelText(labelRecord, config as any) : pin
              const pad = 1 + paddingFor(shapeAcres(shapes), config.padding ?? DEFAULT_PADDING) / 100
              map = await captureMap(view, shapes, false, false, config.labelsOn && label ? shapes.map(() => label) : null, PROPERTY_MAP_ASPECT, pad)
            } finally {
              view.map.remove(outline)
              outline.destroy()
            }
          }
        } catch (e) {
          console.error(e)
          notes.push('The map could not be drawn, so the report was made without it. Try again.')
        }
      }
      const small = [map && pin !== number ? containingNote(pin) : '', mapNote(config)].filter(Boolean).join(' ')
      const doc = reportPdf(rows, config.fields, config as any, map, logo, false, null, small, null, summary)
      const name = `property-report-${number.replace(/[^\w-]/g, '') || 'property'}${summary ? '-related' : ''}.pdf`
      download(doc.output('arraybuffer'), 'application/pdf', name)
      setDone(`Downloaded ${name}${map ? '' : ', without a map'}.`)
    } catch (e) {
      console.error(e)
      setError('The report could not be created. Try again.')
    } finally {
      setNote(notes.join(' '))
      setBuilding(false)
    }
  }

  if (!dataSourceId) {
    return <WidgetPlaceholder name='Property Report' widgetId={props.id} message='Select the property table in the widget settings.' />
  }
  const street = record ? String(record[config.addressFields.siteAddress] ?? '').trim() : ''
  const checking = !!record && mapPin === null
  const check = { display: 'flex', gap: 6, alignItems: 'center', margin: '6px 0 0' }

  return (
    <div css={panelStyle} className='property-report'>
      {layerError && <Alert className='w-100 mb-2' type='error' withIcon open text={layerError} />}
      {layer && missing.length > 0 && <Alert className='w-100 mb-2' type='error' withIcon open
        text={`This widget needs updating. Choose these fields in its settings: ${missing.join(', ')}.`} />}
      {!record && !error && <p className='fine'>{selectedId ? 'Reading the selected property…' : 'Search for a property to generate its report.'}</p>}
      {record && <React.Fragment>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <p className='m-0'><strong>{number || 'No parcel number'}</strong>{street && <React.Fragment><br />{street}</React.Fragment>}</p>
          <Button type='primary' disabled={building || checking} onClick={() => { void create() }}>Download PDF Report</Button>
        </div>
        {!checking && offerRelated && <Label check style={check}>
          <Checkbox checked={includeRelated} disabled={building} onChange={e => { setIncludeRelated(e.target.checked) }} />
          Include related records ({relatedCount})</Label>}
        {!checking && mapsOn && !!reportMapPin && <Label check style={check}>
          <Checkbox checked={includeMap} disabled={building} onChange={e => { setIncludeMap(e.target.checked) }} /> Include map</Label>}
        {!checking && includeMap && !!reportMapPin && reportMapPin !== number &&
          <p className='fine mt-1 mb-0'>The map will show parcel {reportMapPin}, the parcel that contains this property.</p>}
        {!checking && mapsOn && !reportMapPin && !note && <p className='fine mt-2 mb-0'>This property isn't on the parcel map, so its report has no map.</p>}
      </React.Fragment>}
      {(building || checking) && <div className='busy'><Loading type='DONUT' width={24} height={24} /></div>}
      {error && <Alert className='w-100 mt-2' type='error' withIcon open text={error} />}
      {note && <Alert className='w-100 mt-2' type='warning' withIcon open text={note} />}
      {done && <p role='status' className='mt-2'>{done}</p>}
    </div>
  )
}

export default Widget
