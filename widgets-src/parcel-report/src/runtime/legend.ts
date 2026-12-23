import * as symbolUtils from 'esri/symbols/support/symbolUtils'
import esriRequest from 'esri/request'
import type { LegendGroup, LegendEntry, Picture } from './report-pdf'

/** What the selection graphics stand for, by the role the picker gives them. */
const SELECTION_LABELS: Record<string, string> = {
  subject: 'Your selection',
  result: 'Parcels within the distance',
  area: 'Search area'
}
const SWATCH_PX = 20, PRINT_SCALE = 4

/**
 * The legend for what shows inside `extent`: layers that are on and drawn at the current scale, and for
 * layers colored by category, only the categories that appear there. The basemap is left out.
 */
export async function buildLegend (view: any, extent: any): Promise<LegendGroup[]> {
  const groups: LegendGroup[] = []
  // Top of the drawing order first, as in a printed legend.
  const layers: any[] = []
  const walk = (collection: any): void => {
    collection.toArray().slice().reverse().forEach((l: any) => { if (l.type === 'group') { if (l.visible) walk(l.layers) } else layers.push(l) })
  }
  walk(view.map.layers)

  for (const layer of layers) {
    try {
      if (!shown(layer, view)) continue
      if (layer.type === 'graphics') {
        // Both widgets keep a selection layer; each kind is listed once.
        if (layer.title === 'Parcel selection') {
          for (const g of await selection(layer)) if (!groups.some(o => o.title === g.title)) groups.push(g)
        }
        continue
      }
      if (layer.legendEnabled === false) continue
      const lv = view.allLayerViews.find((v: any) => v.layer === layer)
      if (!lv || lv.suspended) continue
      if (layer.type === 'feature' || layer.type === 'geojson' || layer.type === 'csv') {
        const g = await featureGroup(layer, lv, extent)
        if (g) groups.push(g)
      } else if (layer.type === 'map-image') {
        groups.push(...await mapImageGroups(layer, view))
      } else if (layer.title) {
        // Imagery and tile layers: named, without symbols.
        groups.push({ title: layer.title, entries: [] })
      }
    } catch (e) {
      console.error('legend: skipped', layer.title, e)
    }
  }
  return groups
}

function shown (layer: any, view: any): boolean {
  for (let l = layer; l && l !== view.map; l = l.parent) if (l.visible === false) return false
  return inScale(layer, view.scale)
}

const inScale = (l: any, scale: number): boolean => !(l.minScale > 0 && scale > l.minScale) && !(l.maxScale > 0 && scale < l.maxScale)

async function selection (layer: any): Promise<LegendGroup[]> {
  const seen = new Map<string, any>()
  layer.graphics.forEach((g: any) => { const role = g.attributes?.role; if (role && !seen.has(role)) seen.set(role, g) })
  const groups: LegendGroup[] = []
  for (const role of ['subject', 'result', 'area']) {
    const g = seen.get(role)
    // A graphic may carry its own label, such as the search area with its distance.
    if (g) groups.push({ title: g.attributes.label || SELECTION_LABELS[role], entries: [{ label: '', swatch: await swatch(g.symbol) }] })
  }
  return groups
}

async function featureGroup (layer: any, lv: any, extent: any): Promise<LegendGroup | null> {
  const r = layer.renderer
  if (!r) return { title: layer.title, entries: [] }
  if (r.type === 'simple') {
    if (invisible(r.symbol) || !(await count(lv, extent))) return null
    return { title: layer.title, entries: [{ label: r.label ?? '', swatch: await swatch(r.symbol) }] }
  }
  if (r.type !== 'unique-value' && r.type !== 'class-breaks') {
    return (await count(lv, extent)) ? { title: layer.title, entries: [] } : null
  }

  const infos: any[] = r.type === 'unique-value' ? (r.uniqueValueInfos ?? []) : (r.classBreakInfos ?? [])
  const fields: string[] = r.type === 'unique-value' ? [r.field, r.field2, r.field3].filter(Boolean) : [r.field, r.normalizationField].filter(Boolean)
  let used: Set<number> | null = null, other = false
  if (fields.length && !r.valueExpression) {
    const q = lv.createQuery()
    q.geometry = extent
    q.spatialRelationship = 'intersects'
    q.outFields = fields
    q.returnGeometry = false
    const { features } = await lv.queryFeatures(q)
    if (!features.length) return null
    used = new Set<number>()
    for (const f of features) {
      const i = r.type === 'unique-value' ? uniqueIndex(r, infos, f.attributes) : breakIndex(r, infos, f.attributes)
      if (i < 0) other = true; else used.add(i)
    }
  } else if (!(await count(lv, extent))) {
    return null // drawn with an expression: list every category, as long as something is there
  }

  const entries: LegendEntry[] = []
  for (let i = 0; i < infos.length; i++) {
    if (used && !used.has(i)) continue
    if (invisible(infos[i].symbol)) continue
    entries.push({ label: infos[i].label ?? String(infos[i].value ?? ''), swatch: await swatch(infos[i].symbol) })
  }
  if ((other || !used) && r.defaultSymbol && !invisible(r.defaultSymbol)) {
    entries.push({ label: r.defaultLabel || 'Other', swatch: await swatch(r.defaultSymbol) })
  }
  return entries.length ? { title: layer.title, entries } : null
}

async function count (lv: any, extent: any): Promise<number> {
  if (!lv.queryFeatureCount) return 1
  const q = lv.createQuery()
  q.geometry = extent
  q.spatialRelationship = 'intersects'
  return await lv.queryFeatureCount(q)
}

function uniqueIndex (r: any, infos: any[], a: Record<string, any>): number {
  const parts = [r.field, r.field2, r.field3].filter(Boolean).map((f: string) => a[f])
  const key = parts.map(v => v === null || v === undefined ? '<Null>' : String(v)).join(r.fieldDelimiter ?? ',')
  return infos.findIndex(info => String(info.value) === key)
}

function breakIndex (r: any, infos: any[], a: Record<string, any>): number {
  let v = Number(a[r.field])
  if (a[r.field] === null || a[r.field] === undefined || isNaN(v)) return -1
  if (r.normalizationType === 'field' && r.normalizationField) v = v / Number(a[r.normalizationField])
  else if (r.normalizationType === 'log') v = Math.log10(v)
  else if (r.normalizationType === 'percent-of-total' && r.normalizationTotal) v = v / r.normalizationTotal * 100
  return infos.findIndex((b, i) => (i === 0 ? v >= b.minValue : v > b.minValue) && v <= b.maxValue)
}

/** Symbols with nothing to see, such as those of label-only layers. */
function invisible (s: any): boolean {
  if (!s) return true
  if (s.type === 'text' || s.type?.startsWith('cim') || s.type === 'picture-marker' || s.type === 'picture-fill') return false
  const clear = (c: any): boolean => !c || c.a === 0
  const outline = s.outline
  const noOutline = !outline || clear(outline.color) || outline.width === 0
  if (s.type === 'simple-line') return clear(s.color) || s.width === 0
  if (s.type === 'simple-marker' && s.size === 0) return true
  return clear(s.color) && noOutline
}

/** Map image layers: their own server's legend, for the sublayers that are on at this scale. */
async function mapImageGroups (layer: any, view: any): Promise<LegendGroup[]> {
  const { data } = await esriRequest(`${String(layer.url).replace(/\/$/, '')}/legend`, { query: { f: 'json' }, responseType: 'json' })
  const on = new Set<number>()
  layer.allSublayers.forEach((s: any) => {
    let visible = s.visible && s.legendEnabled !== false && inScale(s, view.scale)
    for (let p = s.parent; visible && p && p !== layer; p = p.parent) visible = p.visible && inScale(p, view.scale)
    if (visible && !s.sublayers?.length) on.add(s.id)
  })
  const groups: LegendGroup[] = []
  for (const l of data.layers ?? []) {
    if (!on.has(l.layerId)) continue
    const entries: LegendEntry[] = (l.legend ?? []).map((e: any) => ({
      label: e.label ?? '',
      swatch: { data: `data:${e.contentType || 'image/png'};base64,${e.imageData}`, width: e.width || SWATCH_PX, height: e.height || SWATCH_PX }
    }))
    const title = layer.allSublayers.find((s: any) => s.id === l.layerId)?.title ?? l.layerName
    groups.push(entries.length === 1 ? { title, entries: [{ ...entries[0], label: '' }] } : { title, entries })
  }
  return groups
}

/** A symbol drawn the way the map shows it, as a PNG sharp enough to print. */
async function swatch (symbol: any): Promise<Picture | undefined> {
  try {
    // For lines, size sets the line's width, so they keep their own.
    const el: HTMLElement = await symbolUtils.renderPreviewHTML(symbol, symbol.type === 'simple-line' ? {} : { size: SWATCH_PX })
    const canvas = el.tagName === 'CANVAS' ? el as HTMLCanvasElement : el.querySelector('canvas')
    if (canvas) return { data: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height }
    let img = el.tagName === 'IMG' ? el as HTMLImageElement : el.querySelector('img')
    let w = 0, h = 0
    if (!img) {
      const svg = el.tagName.toLowerCase() === 'svg' ? el : el.querySelector('svg')
      if (!svg) return undefined
      w = Number(svg.getAttribute('width')) || SWATCH_PX
      h = Number(svg.getAttribute('height')) || SWATCH_PX
      img = new Image()
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
    }
    await img.decode()
    w = w || img.naturalWidth || SWATCH_PX
    h = h || img.naturalHeight || SWATCH_PX
    const out = document.createElement('canvas')
    out.width = Math.round(w * PRINT_SCALE)
    out.height = Math.round(h * PRINT_SCALE)
    out.getContext('2d')!.drawImage(img, 0, 0, out.width, out.height)
    return { data: out.toDataURL('image/png'), width: w, height: h }
  } catch (e) {
    console.error('legend: no swatch', e)
    return undefined
  }
}
