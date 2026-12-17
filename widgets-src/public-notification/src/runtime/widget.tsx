/** @jsx jsx */
import { React, jsx, type AllWidgetProps } from 'jimu-core'
import { JimuMapViewComponent, type JimuMapView } from 'jimu-arcgis'
import { Alert, Button, Checkbox, Label, Loading, NumericInput, Option, WidgetPlaceholder } from 'jimu-ui'
import { Dropdown } from '../../../shared/dropdown'
import type { Config } from '../config'
import { resolveAddressFields, useParcelLayer } from '../../../shared/fields'
import { ParcelSource } from '../../../shared/parcels'
import { download, panelStyle, usePicker } from '../../../shared/picker'
import { AUDIENCES, recipients, toCsv, toMailings, type Audience } from './mailings'
import { countTiny, LABEL_FORMATS, labelPdf } from './label-pdf'

const { useMemo, useState } = React

const Widget = (props: AllWidgetProps<any>): React.ReactElement => {
  const saved: Config = useMemo(() => props.config.asMutable ? props.config.asMutable({ deep: true }) : props.config, [props.config])
  const { layer, error: layerError } = useParcelLayer(props.useDataSources)
  const mapWidgetId = props.useMapWidgetIds?.[0]
  const [view, setView] = useState<any>(null)

  // Field names as the layer spells them, plus any it lacks.
  const { config, missing } = useMemo(() => {
    const missing = new Set<string>()
    const addressFields = resolveAddressFields(saved.addressFields, layer, missing)
    return { config: { ...saved, addressFields }, missing: [...missing] }
  }, [saved, layer])
  const source = useMemo(() => layer && !missing.length
    ? new ParcelSource(layer.url, config.addressFields, Object.values(config.addressFields).filter(Boolean), config.maxParcels)
    : null, [layer, config, missing])

  const [includeSubject, setIncludeSubject] = useState(true)
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const [audience, setAudience] = useState<Audience>('owner')
  const [merge, setMerge] = useState(true)
  const [format, setFormat] = useState('60')
  const [start, setStart] = useState(1)

  const picker = usePicker({
    view,
    source,
    fields: config.addressFields,
    defaultDistance: config.defaultDistance,
    defaultUnit: config.defaultUnit,
    closed: props.state === 'CLOSED',
    onChange: () => { setSkipped(new Set()) }
  })
  const { results, subjects, busy, error } = picker

  const mailings = useMemo(() =>
    toMailings((results ?? []).flatMap(p => recipients(p.attributes, config, audience)), merge),
  [results, audience, merge, config])
  const keyOf = (m: { parcels: string[], lines: string[] }): string => `${m.parcels[0] ?? ''}|${m.lines.join('|')}`
  const chosen = mailings.filter(m => !skipped.has(keyOf(m)))
  const printable = chosen.filter(m => m.status !== 'none')
  const incomplete = chosen.filter(m => m.status === 'incomplete').length
  const none = chosen.length - printable.length

  const labelFormat = LABEL_FORMATS.find(f => f.id === format)
  const perPage = labelFormat ? labelFormat.across * labelFormat.down : 1
  const tiny = labelFormat ? countTiny(printable.map(m => m.lines), labelFormat) : 0

  const save = (): void => {
    const stamp = new Date().toLocaleDateString('en-CA') // YYYY-MM-DD
    const who = { owner: 'owners', property: 'properties', resident: 'residents', both: 'owners-residents' }[audience]
    const base = `notification-${who}-${stamp}`
    if (labelFormat) {
      const first = Math.min(Math.max(1, Math.floor(start) || 1), perPage)
      download(labelPdf(printable.map(m => m.lines), labelFormat, first) as BlobPart, 'application/pdf', `${base}-labels.pdf`)
    } else {
      download(toCsv(chosen), 'text/csv;charset=utf-8', `${base}.csv`)
    }
  }

  if (!mapWidgetId || !props.useDataSources?.length) {
    return <WidgetPlaceholder name='Public Notification' widgetId={props.id} message='Select a map and a parcel layer in the widget settings.' />
  }

  return (
    <div css={panelStyle} className='public-notification'>
      <JimuMapViewComponent useMapWidgetId={mapWidgetId} onActiveViewChange={(v: JimuMapView) => { setView(v?.view ?? null) }} />
      {layerError && <Alert className='w-100 mb-2' type='error' withIcon open text={layerError} />}
      {layer && missing.length > 0 && <Alert className='w-100 mb-2' type='error' withIcon open
        text={`This widget needs updating. Choose these fields in its settings: ${missing.join(', ')}.`} />}

      <h3>1. Choose a property or area</h3>
      {picker.choose(config.searchPlaceholder)}

      <h3>2. Set the distance</h3>
      {picker.distanceRow}
      <Label className='row-flex' check>
        <Checkbox checked={includeSubject} onChange={e => { picker.clearResults(); setIncludeSubject(e.target.checked) }} /> Include the chosen parcels
      </Label>
      <Button type='primary' disabled={!view || !source || !subjects.length || busy} onClick={() => { void picker.find(includeSubject) }}>Find parcels</Button>
      {busy && <div className='busy'><Loading type='DONUT' width={24} height={24} /></div>}
      {error && <Alert className='w-100 mt-2' type='error' withIcon open text={error} />}

      {results && <React.Fragment>
        <h3>3. Export</h3>
        <p role='status'>{results.length.toLocaleString()} {results.length === 1 ? 'parcel' : 'parcels'}, {printable.length.toLocaleString()} {printable.length === 1 ? 'label' : 'labels'}</p>
        <Dropdown className='mb-2' label='Address labels to' value={audience} onChange={e => { setAudience(e.target.value as Audience); setSkipped(new Set()) }}>
          {AUDIENCES.map(([id, label]) => <Option key={id} value={id}>{label}</Option>)}
        </Dropdown>
        <Label className='row-flex' check>
          <Checkbox checked={merge} onChange={e => { setMerge(e.target.checked); setSkipped(new Set()) }} /> Combine identical addresses
        </Label>
        {none > 0 && <Alert className='w-100 mb-2' type='warning' withIcon open
          text={`${none} ${none === 1 ? 'address has' : 'addresses have'} no street or house number and will not get a label. The CSV lists ${none === 1 ? 'it' : 'them'}.`} />}
        {incomplete > 0 && <Alert className='w-100 mb-2' type='warning' withIcon open
          text={`${incomplete} ${incomplete === 1 ? 'label is' : 'labels are'} missing a name, city, state or ZIP. Check before mailing.`} />}
        <ul className='results' aria-label='Addresses to export'>
          {mailings.map((m, i) => {
            const key = keyOf(m)
            return <li key={`${i}-${key}`}>
              <Checkbox aria-label={`Include ${m.lines[0] ?? m.parcels[0] ?? 'parcel'}`} checked={!skipped.has(key)} onChange={e => {
                const next = new Set(skipped)
                if (e.target.checked) next.delete(key)
                else next.add(key)
                setSkipped(next)
              }} />
              <div>
                {m.lines.map((l, n) => <div key={n}>{l}</div>)}
                <div className='fine'>{m.parcels.join(', ')}</div>
                {m.status !== 'ok' && <div className='fine flag'>{m.status === 'none' ? 'No mailing address' : 'Incomplete address'}</div>}
              </div>
            </li>
          })}
        </ul>
        <Dropdown className='mb-2' label='Export format' value={format} onChange={e => { setFormat(e.target.value); setStart(1) }}>
          {LABEL_FORMATS.map(f => <Option key={f.id} value={f.id}>{`PDF labels: ${f.name}`}</Option>)}
          <Option value='csv'>CSV spreadsheet</Option>
        </Dropdown>
        {labelFormat && <div className='row-flex'>
          <span>Start at label</span>
          <NumericInput aria-label='Start at label' min={1} max={perPage} value={start} style={{ width: 90 }} onChange={v => { setStart(Number(v) || 1) }} />
          <span className='fine'>of {perPage}, to finish a used sheet</span>
        </div>}
        {tiny > 0 && <Alert className='w-100 mb-2' type='warning' withIcon open
          text={`${tiny} ${tiny === 1 ? 'address is' : 'addresses are'} too long to print clearly at this size. Choose a larger label.`} />}
        <Button type='primary' disabled={format === 'csv' ? !chosen.length : !printable.length} onClick={save}>Download</Button>
        {format !== 'csv' && <p className='fine mt-2'>Print at 100% or “Actual size”, not “Fit to page”.</p>}
      </React.Fragment>}
    </div>
  )
}

export default Widget
