/** @jsx jsx */
import { React, ReactRedux, jsx, type AllWidgetProps } from 'jimu-core'
import { Alert, Button, Loading, WidgetPlaceholder } from 'jimu-ui'
import { isAddress, labelText } from '../../../parcel-report/src/config'
import { findField, resolveAddressFields, useParcelLayer } from '../../../shared/fields'
import { download, panelStyle } from '../../../shared/picker'
import { captureMap, loadLogo } from '../../../parcel-report/src/runtime/capture'
import { reportPdf, yearLabel, type MapPicture } from '../../../parcel-report/src/runtime/report-pdf'
import builtInLogo from '../../../parcel-report/src/runtime/assets/logo.png'
import { DEFAULT_PADDING, mapNote, mapWidth, paddingFor, PROPERTY_MAP_ASPECT, type Config } from '../config'
import { countParcels, openHiddenMap, parcelShapes, readRecord, selectionLayer, shapeAcres, type HiddenMap } from './map'

const { useEffect, useMemo, useRef, useState } = React

const Widget = (props: AllWidgetProps<any>): React.ReactElement => {
  const saved: Config = useMemo(() => props.config.asMutable ? props.config.asMutable({ deep: true }) : props.config, [props.config])
  const { layer, error: layerError } = useParcelLayer(props.useDataSources)
  const dataSourceId: string | undefined = props.useDataSources?.[0]?.dataSourceId
  // The record picked in the app, for example from a Search widget's results.
  const selectedId: string | undefined = ReactRedux.useSelector((state: any) => state.dataSourcesInfo?.[dataSourceId ?? '']?.selectedIds?.[0])

  // Field names as the table spells them, plus any it lacks.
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

  const [record, setRecord] = useState<Record<string, any> | null>(null)
  /** null while checking whether the parcel is on the parcel map. */
  const [onMap, setOnMap] = useState<boolean | null>(null)
  const [building, setBuilding] = useState(false)
  const [done, setDone] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const hidden = useRef<Promise<HiddenMap> | null>(null)
  useEffect(() => () => { void hidden.current?.then(h => { h.destroy() }).catch(() => {}) }, [])
  // A new web map or text size in the settings needs a new hidden map.
  useEffect(() => { const old = hidden.current; hidden.current = null; void old?.then(h => { h.destroy() }).catch(() => {}) }, [config.webMapId, config.webMapPortal, config.mapTextSize])

  const mapsOn = !!(config.webMapId && config.parcelLayerUrl && config.parcelLayerField)
  const number = record ? String(record[config.addressFields.parcel] ?? '').trim() : ''

  useEffect(() => {
    setRecord(null); setOnMap(null); setDone(''); setNote(''); setError('')
    if (!layer || selectedId === undefined || selectedId === null || missing.length) return
    let current = true
    readRecord(layer.url, selectedId).then(async attrs => {
      if (!current) return
      if (!attrs) { setError('The selected property could not be read. Select it again.'); return }
      setRecord(attrs)
      const pin = String(attrs[config.addressFields.parcel] ?? '').trim()
      if (!mapsOn || !pin) { setOnMap(false); return }
      try {
        const n = await countParcels(config.parcelLayerUrl, config.parcelLayerField, pin)
        if (current) setOnMap(n > 0)
      } catch (e) {
        console.error(e)
        if (current) { setOnMap(false); setNote('The parcel map could not be checked, so the report will have no map.') }
      }
    }).catch(e => {
      console.error(e)
      if (current) setError('The selected property could not be read. Check that the table is still shared.')
    })
    return () => { current = false }
  }, [layer, selectedId, missing.length, mapsOn, config.addressFields.parcel, config.parcelLayerUrl, config.parcelLayerField])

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
      let map: MapPicture | null = null
      if (onMap) {
        try {
          hidden.current = hidden.current ?? openHiddenMap(config.webMapId, config.webMapPortal, mapWidth(config.mapTextSize), PROPERTY_MAP_ASPECT)
          const { view } = await hidden.current.catch(e => { hidden.current = null; throw e })
          const shapes = await parcelShapes(config.parcelLayerUrl, config.parcelLayerField, number, view.spatialReference)
          if (shapes.length) {
            const outline = selectionLayer(shapes)
            view.map.add(outline)
            try {
              const label = labelText(record, config as any)
              // No legend: a note under the map says where the parcel lines and imagery come from.
              // Small parcels get more surrounding area than large ones (see the Padding settings).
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
      const doc = reportPdf([record], config.fields, config as any, map, logo, false, null, mapNote(config))
      const name = `property-report-${number.replace(/[^\w-]/g, '') || 'property'}.pdf`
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

  return (
    <div css={panelStyle} className='property-report'>
      {layerError && <Alert className='w-100 mb-2' type='error' withIcon open text={layerError} />}
      {layer && missing.length > 0 && <Alert className='w-100 mb-2' type='error' withIcon open
        text={`This widget needs updating. Choose these fields in its settings: ${missing.join(', ')}.`} />}
      {!record && !error && <p className='fine'>{selectedId ? 'Reading the selected property…' : 'Search for a property to generate its report.'}</p>}
      {record && <React.Fragment>
        {/* Number and address on the left, the button on the right; the button wraps below when the widget is narrow. */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <p className='m-0'><strong>{number || 'No parcel number'}</strong>{street && <React.Fragment><br />{street}</React.Fragment>}</p>
          <Button type='primary' disabled={building || onMap === null} onClick={() => { void create() }}>Download PDF Report</Button>
        </div>
        {onMap === false && !note && <p className='fine mt-2 mb-0'>This property isn't on the parcel map, so its report has no map.</p>}
      </React.Fragment>}
      {(building || (record && onMap === null)) && <div className='busy'><Loading type='DONUT' width={24} height={24} /></div>}
      {error && <Alert className='w-100 mt-2' type='error' withIcon open text={error} />}
      {note && <Alert className='w-100 mt-2' type='warning' withIcon open text={note} />}
      {done && <p role='status' className='mt-2'>{done}</p>}
    </div>
  )
}

export default Widget
