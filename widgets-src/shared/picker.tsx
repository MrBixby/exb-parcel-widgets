/** @jsx jsx */
import { React, jsx, css } from 'jimu-core'
import { Button, NumericInput, Option, TextInput } from 'jimu-ui'
import { Dropdown } from './dropdown'
import Graphic from 'esri/Graphic'
import GraphicsLayer from 'esri/layers/GraphicsLayer'
import SketchViewModel from 'esri/widgets/Sketch/SketchViewModel'
import * as reactiveUtils from 'esri/core/reactiveUtils'
import type { AddressFields } from './addresses'
import { bufferAll, type Parcel, type ParcelSource } from './parcels'
import { UNITS, distanceText, type Unit } from './units'

const { useEffect, useRef, useState } = React

type Tool = 'pick' | 'point' | 'polyline' | 'polygon' | 'rectangle'
const TOOLS: Array<[Tool, string]> = [
  ['pick', 'Pick parcel'], ['point', 'Point'], ['polyline', 'Line'], ['polygon', 'Polygon'], ['rectangle', 'Rectangle']
]
const HINTS: Record<Tool, string> = {
  pick: 'Click parcels on the map to add them. Select the button again when you are done.',
  point: 'Click the map.',
  polyline: 'Click to add points. Double-click to finish.',
  polygon: 'Click to add points. Double-click to finish.',
  rectangle: 'Drag on the map to draw.'
}
export interface Subject { key: string, label: string, parcel?: Parcel, geometry: any }

const fill = (color: number[], outline: number[], width: number): any =>
  ({ type: 'simple-fill', color, outline: { color: outline, width } })
export const SYMBOLS: Record<string, any> = {
  // [red, green, blue, opacity]: opacity 0 is see-through, 1 is solid. The last number is the outline width.
  result: fill([0, 122, 194, 0.12], [0, 160, 255, 1], 2),
  area: fill([0, 0, 0, 0], [200, 60, 0, 1], 2),
  polygon: fill([255, 170, 0, 0.12], [255, 85, 0, 1], 3),
  polyline: { type: 'simple-line', color: [200, 60, 0, 1], width: 3 },
  point: { type: 'simple-marker', color: [200, 60, 0, 1], size: 9, outline: { color: [255, 255, 255, 1], width: 1 } }
}

export const panelStyle = css`
  height: 100%; overflow: auto; padding: 12px;
  background: var(--sys-color-surface-paper, #fff); color: var(--sys-color-surface-paper-text, #151515);
  h3 { font-size: 0.9375rem; font-weight: 600; margin: 16px 0 8px; color: inherit; }
  h3:first-of-type { margin-top: 0; }
  .row-flex { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 8px; }
  label.row-flex { flex-wrap: nowrap; }
  .suggestions, .subjects, .results { list-style: none; margin: 0 0 8px; padding: 0; }
  .suggestions, .results { border: 1px solid #8a8a8a; }
  .suggestions button { display: block; width: 100%; padding: 6px 8px; text-align: left; background: none; color: inherit; border: 0; cursor: pointer; }
  .suggestions button:hover, .suggestions button:focus-visible { background: rgba(0, 122, 194, 0.15); }
  .subjects li { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 2px 0; }
  .results { max-height: 260px; overflow: auto; }
  .results li { display: flex; gap: 8px; padding: 6px 8px; border-bottom: 1px solid rgba(128, 128, 128, 0.35); }
  .results li:last-of-type { border-bottom: 0; }
  .fine { font-size: 0.8125rem; }
  .flag { font-weight: 600; }
  .busy { position: relative; height: 32px; }
`

export function download (data: BlobPart, type: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => { URL.revokeObjectURL(url) }, 10000)
}

interface Options {
  view: any
  source: ParcelSource | null
  fields: AddressFields
  defaultDistance: number
  defaultUnit: Unit
  closed: boolean
  /** Called whenever the chosen parcels or distance change, so old output can be cleared. */
  onChange?: () => void
}

/** Choosing parcels on the map, and finding the ones nearby. Used by both widgets. */
export function usePicker ({ view, source, fields, defaultDistance, defaultUnit, closed, onChange }: Options) {
  const [term, setTerm] = useState('')
  const [suggestions, setSuggestions] = useState<Parcel[] | null>(null)
  const [tool, setTool] = useState<Tool | null>(null)
  const [toolReady, setToolReady] = useState(false)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [distance, setDistance] = useState<number>(defaultDistance)
  const [unit, setUnit] = useState<Unit>(defaultUnit)
  const [results, setResults] = useState<Parcel[] | null>(null)
  const [area, setArea] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const layers = useRef<{ shown: any, sketch: any, model: any } | null>(null)
  const nextKey = useRef(1)
  // Identifies the current inputs, so a slow response for old inputs is ignored.
  const runId = useRef(0)

  const describe = (p: Parcel): string =>
    [p.attributes[fields.siteAddress], p.attributes[fields.parcel]].filter(Boolean).join(', ') || 'Unnumbered parcel'

  const clearResults = (): void => {
    runId.current++
    setResults(null)
    setArea(null)
    setError('')
    setBusy(false)
    onChange?.()
  }
  const addParcels = (parcels: Parcel[]): void => {
    clearResults()
    setSubjects(old => [...old, ...parcels
      .filter(p => p.geometry && !old.some(s => s.parcel?.id === p.id))
      .map(p => ({ key: `p${p.id}`, label: describe(p), parcel: p, geometry: p.geometry }))])
  }
  const addParcelsRef = useRef(addParcels)
  addParcelsRef.current = addParcels

  // A different layer or field choice makes earlier picks meaningless.
  useEffect(() => { clearResults(); setSubjects([]); setTerm('') }, [source])
  useEffect(() => { clearResults(); setDistance(defaultDistance); setUnit(defaultUnit) }, [defaultDistance, defaultUnit])

  useEffect(() => {
    if (!view) return
    const shown = new GraphicsLayer({ title: 'Parcel selection', listMode: 'hide' })
    const sketch = new GraphicsLayer({ title: 'Parcel selection sketch', listMode: 'hide' })
    view.map.addMany([shown, sketch])
    // Created once, ahead of use: its drawing tools load asynchronously.
    const model = new SketchViewModel({ view, layer: sketch })
    layers.current = { shown, sketch, model }
    return () => {
      layers.current = null
      model.destroy()
      view.map?.removeMany([shown, sketch])
      shown.destroy()
      sketch.destroy()
    }
  }, [view])

  useEffect(() => {
    const layer = layers.current?.shown
    if (!layer) return
    layer.removeAll()
    layer.visible = !closed
    // The role names what each graphic stands for in the report's legend.
    const add = (geometry: any, symbol: any, role: string, label?: string): void => { layer.add(new Graphic({ geometry, symbol, attributes: { role, label } })) }
    results?.forEach(p => { if (p.geometry && !subjects.some(s => s.parcel?.id === p.id)) add(p.geometry, SYMBOLS.result, 'result') })
    // The buffer's distance goes into its legend label, e.g. "Search Area - 200 Feet".
    if (area) add(area.geometry, SYMBOLS.area, 'area', `Search Area - ${area.distance}`)
    subjects.forEach(s => { add(s.geometry, SYMBOLS[s.geometry.type] ?? SYMBOLS.polygon, 'subject') })
  }, [view, subjects, results, area, closed])

  useEffect(() => {
    if (!view || !source || term.trim().length < 3) { setSuggestions(null); return }
    let current = true
    const timer = setTimeout(() => {
      source.search(term, view.spatialReference).then(
        found => { if (current) setSuggestions(found) },
        e => {
          if (!current) return
          console.error(e)
          setError('The parcel search failed. Try again.')
        }
      )
    }, 350)
    return () => { current = false; clearTimeout(timer) }
  }, [term, view, source])

  useEffect(() => { if (closed) setTool(null) }, [closed])

  useEffect(() => {
    if (!view || !source || !tool || !layers.current) return
    const { sketch, model } = layers.current
    // Otherwise a click on a parcel opens its popup over the area being drawn.
    const popupEnabled = view.popupEnabled
    view.popupEnabled = false
    view.closePopup?.()
    if (tool === 'pick') {
      let active = true
      if (view.container) view.container.style.cursor = 'crosshair'
      const handle = view.on('click', (event: any) => {
        event.stopPropagation()
        source.at(event.mapPoint).then(
          found => {
            if (!active) return
            if (found.length) addParcelsRef.current(found)
            else setError('There is no parcel at that location.')
          },
          e => {
            console.error(e)
            if (active) setError('The parcel could not be read. Try again.')
          }
        )
      })
      return () => {
        active = false
        handle.remove()
        view.popupEnabled = popupEnabled
        if (view.container) view.container.style.cursor = ''
      }
    }
    const stop = new AbortController()
    const handle = model.on('create', (event: any) => {
      if (event.state !== 'complete') return
      const geometry = event.graphic.geometry
      const label = `Drawn ${TOOLS.find(t => t[0] === tool)![1].toLowerCase()}`
      const key = `d${nextKey.current++}`
      clearResults()
      setSubjects(old => [...old, { key, label, geometry }])
      setTool(null)
    })
    reactiveUtils.whenOnce(() => model.state === 'ready', stop.signal)
      .then(() => model.create(tool))
      .then(() => { if (!stop.signal.aborted) setToolReady(true) })
      .catch((e: any) => {
        if (stop.signal.aborted) return
        console.error(e)
        setError('The drawing tool could not start. Try again.')
        setTool(null)
      })
    return () => {
      stop.abort()
      handle.remove()
      setToolReady(false)
      view.popupEnabled = popupEnabled
      if (!model.destroyed) model.cancel()
      if (!sketch.destroyed) sketch.removeAll()
    }
  }, [tool, view, source])

  /** Finds the parcels for the current choices. Returns null if it failed or the choices changed meanwhile. */
  const find = async (includeChosen = true, zoom = true): Promise<Parcel[] | null> => {
    if (!source) return null
    clearResults()
    const run = runId.current
    setTool(null)
    setBusy(true)
    try {
      const buffer = distance > 0 ? await bufferAll(subjects.map(s => s.geometry), distance, unit) : null
      const picked = subjects.filter(s => s.parcel).map(s => s.parcel!)
      // With no distance, a picked parcel means just that parcel, not the neighbors sharing its boundary.
      const areas = buffer ? [buffer] : subjects.filter(s => !s.parcel).map(s => s.geometry)
      const byId = new Map<number, Parcel>(buffer ? [] : picked.map(p => [p.id, p]))
      if (areas.length) (await source.within(areas, view.spatialReference)).forEach(p => byId.set(p.id, p))
      if (run !== runId.current) return null
      const isPicked = (p: Parcel): boolean => picked.some(s => s.id === p.id)
      const found = [...byId.values()].filter(p => includeChosen || !isPicked(p))
      // Chosen parcels first, then the rest by address.
      found.sort((a, b) => Number(isPicked(b)) - Number(isPicked(a)) || describe(a).localeCompare(describe(b), undefined, { numeric: true }))
      setArea(buffer ? { geometry: buffer, distance: distanceText(distance, unit) } : null)
      setResults(found)
      if (buffer && zoom) view.goTo(buffer.extent.clone().expand(1.2)).catch(() => {})
      return found
    } catch (e: any) {
      if (run !== runId.current) return null
      console.error(e)
      setError(e?.message ? `The parcels could not be read. ${e.message}` : 'The parcels could not be read. Try again.')
      return null
    } finally {
      if (run === runId.current) setBusy(false)
    }
  }

  const choose = (placeholder: string): React.ReactElement => <React.Fragment>
    <TextInput className='w-100 mb-2' type='search' aria-label='Search parcels' placeholder={placeholder}
      value={term} onChange={e => { setTerm(e.target.value) }} />
    {suggestions?.length === 0 && <p className='fine'>No parcels match.</p>}
    {suggestions && suggestions.length > 0 && <ul className='suggestions' aria-label='Matching parcels'>
      {suggestions.map(p => <li key={p.id}>
        <button type='button' onClick={() => {
          addParcels([p])
          setTerm('')
          setSuggestions(null)
          if (p.geometry) view.goTo(p.geometry.extent.clone().expand(3)).catch(() => {})
        }}>
          {describe(p)}<br /><span className='fine'>{p.attributes[fields.ownerName]}</span>
        </button>
      </li>)}
    </ul>}
    <div className='row-flex' role='group' aria-label='Map tools'>
      {TOOLS.map(([t, label]) =>
        <Button key={t} size='sm' disabled={!view || !source} type={tool === t ? 'primary' : 'default'} aria-pressed={tool === t}
          onClick={() => { setError(''); setTool(tool === t ? null : t) }}>{label}</Button>)}
    </div>
    {tool && <p className='fine' role='note'>{tool === 'pick' || toolReady ? HINTS[tool] : 'Starting the drawing tool…'}</p>}
    {subjects.length > 0 && <React.Fragment>
      <ul className='subjects' aria-label='Chosen properties and areas'>
        {subjects.map(s => <li key={s.key}>
          <span>{s.label}</span>
          <Button size='sm' type='tertiary' aria-label={`Remove ${s.label}`}
            onClick={() => { clearResults(); setSubjects(subjects.filter(o => o.key !== s.key)) }}>Remove</Button>
        </li>)}
      </ul>
      <Button size='sm' type='tertiary' onClick={() => { clearResults(); setTool(null); setSubjects([]) }}>Clear all</Button>
    </React.Fragment>}
  </React.Fragment>

  const distanceRow = <div className='row-flex'>
    <NumericInput aria-label='Distance' min={0} value={distance} style={{ width: 110 }}
      onChange={v => { clearResults(); setDistance(Math.max(0, Number(v) || 0)) }} />
    <Dropdown label='Distance unit' value={unit} style={{ width: 130 }}
      onChange={e => { clearResults(); setUnit(e.target.value as Unit) }}>
      {UNITS.map(u => <Option key={u} value={u}>{u}</Option>)}
    </Dropdown>
  </div>

  return { subjects, distance, results, busy, error, setError, clearResults, find, choose, distanceRow }
}
