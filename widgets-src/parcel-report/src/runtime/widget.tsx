/** @jsx jsx */
import { React, jsx, type AllWidgetProps } from 'jimu-core'
import { JimuMapViewComponent, type JimuMapView } from 'jimu-arcgis'
import { Alert, Button, Checkbox, Label, Loading, WidgetPlaceholder } from 'jimu-ui'
import { DEFAULT_STATS_LABEL, isAddress, labelText, type Config } from '../config'
import { DEFAULT_STATS_FIELDS, parcelStats, type StatsFields } from './stats'
import { findField, resolveAddressFields, useParcelLayer } from '../../../shared/fields'
import { ParcelSource } from '../../../shared/parcels'
import { download, panelStyle, usePicker } from '../../../shared/picker'
import { captureMap, loadLogo } from './capture'
import { reportPdf, yearLabel } from './report-pdf'
import builtInLogo from './assets/logo.png'

const { useEffect, useMemo, useState } = React

const Widget = (props: AllWidgetProps<any>): React.ReactElement => {
  const saved: Config = useMemo(() => props.config.asMutable ? props.config.asMutable({ deep: true }) : props.config, [props.config])
  const { layer, error: layerError } = useParcelLayer(props.useDataSources)
  const mapWidgetId = props.useMapWidgetIds?.[0]
  const [view, setView] = useState<any>(null)

  // Field names as the layer spells them, plus any it lacks.
  const { config, missing, statsFields } = useMemo(() => {
    const missing = new Set<string>()
    const addressFields = resolveAddressFields(saved.addressFields, layer, missing)
    const fields = saved.fields.map(f => {
      if (isAddress(f.format)) return f
      const name = layer ? findField(layer.fields, f.name) : f.name
      if (!name) missing.add(yearLabel(f.label, saved.taxYear))
      return { ...f, name: name ?? '' }
    })
    // Statistics fields the layer lacks are left out quietly: only the parts that need them are dropped.
    const wantedStats: StatsFields = { ...DEFAULT_STATS_FIELDS, ...(saved.statsFields ?? {}) }
    const statsFields = Object.fromEntries(Object.entries(wantedStats).map(([k, v]) => [k, v && layer ? (findField(layer.fields, v) ?? '') : v])) as unknown as StatsFields
    return { config: { ...saved, addressFields, fields }, missing: [...missing], statsFields }
  }, [saved, layer])
  const source = useMemo(() => {
    if (!layer || missing.length) return null
    const wanted = [...Object.values(config.addressFields), ...config.fields.filter(f => !isAddress(f.format)).map(f => f.name)]
    if (config.statsOffered !== false) wanted.push(...Object.values(statsFields))
    return new ParcelSource(layer.url, config.addressFields, [...new Set(wanted.filter(Boolean))], config.maxParcels)
  }, [layer, config, missing, statsFields])

  const hasExtra = config.fields.some(f => f.extra)
  const [extra, setExtra] = useState(config.extraOn)
  const [summary, setSummary] = useState(config.summaryOn)
  const [currentView, setCurrentView] = useState(config.currentViewOn)
  const [building, setBuilding] = useState(false)
  const [done, setDone] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => { setExtra(config.extraOn) }, [config.extraOn])
  useEffect(() => { setSummary(config.summaryOn) }, [config.summaryOn])
  useEffect(() => { setCurrentView(config.currentViewOn) }, [config.currentViewOn])
  // On unless turned off, including in apps saved before the legend existed.
  const [legend, setLegend] = useState(config.legendOn !== false)
  useEffect(() => { setLegend(config.legendOn !== false) }, [config.legendOn])
  const [withStats, setWithStats] = useState(!!config.statsOn)
  useEffect(() => { setWithStats(!!config.statsOn) }, [config.statsOn])
  const [labels, setLabels] = useState(config.labelsOn !== false)
  useEffect(() => { setLabels(config.labelsOn !== false) }, [config.labelsOn])

  const picker = usePicker({
    view,
    source,
    fields: config.addressFields,
    defaultDistance: config.defaultDistance,
    defaultUnit: config.defaultUnit,
    closed: props.state === 'CLOSED',
    onChange: () => { setDone(''); setNote('') }
  })
  const { subjects, distance, busy, error } = picker
  // A drawn area or a distance can bring in several parcels.
  const several = subjects.length > 1 || distance > 0 || subjects.some(s => !s.parcel)

  const create = async (): Promise<void> => {
    setBuilding(true)
    try {
      const parcels = await picker.find(true, false)
      if (!parcels) return
      if (!parcels.length) { picker.setError('There are no parcels in that area.'); return }
      let logo = null
      try {
        logo = await loadLogo(config.logoUrl || builtInLogo)
      } catch (e) {
        console.error(e)
        setNote('The logo could not be loaded, so the report was made without it. Check the logo address in the widget settings.')
      }
      const mapped = parcels.filter(p => p.geometry)
      const map = await captureMap(view, mapped.map(p => p.geometry), currentView, legend,
        labels ? mapped.map(p => labelText(p.attributes, config)) : null)
      if (map.legendFailed) setNote('The legend could not be made, so the report was made without it. Try again, or turn the legend off.')
      const fields = config.fields.filter(f => extra || !f.extra)
      const rows = parcels.map(p => p.attributes)
      const stats = withStats && config.statsOffered !== false && rows.length > 1
        ? parcelStats(rows, statsFields, config.addressFields, config.siteDefaultState, config.taxYear)
        : null
      const doc = reportPdf(rows, fields, config, map, logo, summary && several, map.legend, '', stats)
      const stamp = new Date().toLocaleDateString('en-CA') // YYYY-MM-DD
      const number = String(parcels[0].attributes[config.addressFields.parcel] ?? '').replace(/[^\w-]/g, '')
      const name = `parcel-report-${parcels.length === 1 && number ? number : `${parcels.length}-parcels-${stamp}`}.pdf`
      download(doc.output('arraybuffer'), 'application/pdf', name)
      setDone(`Downloaded ${name}, ${parcels.length.toLocaleString()} ${parcels.length === 1 ? 'parcel' : 'parcels'}.`)
    } catch (e) {
      console.error(e)
      picker.setError('The report could not be created. Try again.')
    } finally {
      setBuilding(false)
    }
  }

  if (!mapWidgetId || !props.useDataSources?.length) {
    return <WidgetPlaceholder name='Parcel Report' widgetId={props.id} message='Select a map and a parcel layer in the widget settings.' />
  }

  return (
    <div css={panelStyle} className='parcel-report'>
      <JimuMapViewComponent useMapWidgetId={mapWidgetId} onActiveViewChange={(v: JimuMapView) => { setView(v?.view ?? null) }} />
      {layerError && <Alert className='w-100 mb-2' type='error' withIcon open text={layerError} />}
      {layer && missing.length > 0 && <Alert className='w-100 mb-2' type='error' withIcon open
        text={`This widget needs updating. Choose these fields in its settings: ${missing.join(', ')}.`} />}

      <h3>1. Choose parcels</h3>
      {picker.choose(config.searchPlaceholder)}

      <h3>2. Include parcels within</h3>
      {picker.distanceRow}

      <h3>3. Create the report</h3>
      {hasExtra && <Label className='row-flex' check>
        <Checkbox checked={extra} onChange={e => { setExtra(e.target.checked) }} /> {config.extraLabel}
      </Label>}
      {several && subjects.length > 0 && <Label className='row-flex' check>
        <Checkbox checked={summary} onChange={e => { setSummary(e.target.checked) }} /> {config.summaryLabel}
      </Label>}
      {several && subjects.length > 0 && config.statsOffered !== false && <Label className='row-flex' check>
        <Checkbox checked={withStats} onChange={e => { setWithStats(e.target.checked) }} /> {config.statsLabel || DEFAULT_STATS_LABEL}
      </Label>}
      <Label className='row-flex' check>
        <Checkbox checked={currentView} onChange={e => { setCurrentView(e.target.checked) }} /> Use the current map view
      </Label>
      <Label className='row-flex' check>
        <Checkbox checked={legend} onChange={e => { setLegend(e.target.checked) }} /> Include a legend
      </Label>
      <Label className='row-flex' check>
        <Checkbox checked={labels} onChange={e => { setLabels(e.target.checked) }} /> Label report parcels
      </Label>
      <Button type='primary' disabled={!view || !source || !subjects.length || busy || building} onClick={() => { void create() }}>Create report (PDF)</Button>
      {(busy || building) && <div className='busy'><Loading type='DONUT' width={24} height={24} /></div>}
      {error && <Alert className='w-100 mt-2' type='error' withIcon open text={error} />}
      {note && <Alert className='w-100 mt-2' type='warning' withIcon open text={note} />}
      {done && <p role='status' className='mt-2'>{done}</p>}
    </div>
  )
}

export default Widget
