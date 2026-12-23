import * as reactiveUtils from 'esri/core/reactiveUtils'
import * as webMercatorUtils from 'esri/geometry/support/webMercatorUtils'
import Extent from 'esri/geometry/Extent'
import Graphic from 'esri/Graphic'
import FeatureLayer from 'esri/layers/FeatureLayer'
import { buildLegend } from './legend'
import { inkBox } from '../../../shared/ink'
import { MAP_ASPECT, type LegendGroup, type MapPicture, type Picture } from './report-pdf'

const wait = async (ms: number): Promise<void> => { await new Promise(resolve => setTimeout(resolve, ms)) }

/**
 * Pictures the map. Unless the current view is wanted, zooms to the parcels first and back afterwards.
 * With withLegend, also lists what shows in the picture; legendFailed says if that went wrong.
 * aspect: the picture's width / height. pad: how many times the parcels' size the picture is, in whichever
 * direction is tighter (1.35: the parcels fill about three quarters of it).
 */
export async function captureMap (view: any, geometries: any[], useCurrentView: boolean, withLegend = false, labels: string[] | null = null, aspect = MAP_ASPECT, pad = 1.35): Promise<MapPicture & { legend: LegendGroup[] | null, legendFailed: boolean }> {
  const w = Math.min(view.width, view.height * aspect), h = w / aspect
  const before = view.viewpoint.clone()
  const snap = view.constraints.snapToZoom
  view.closePopup?.()
  // Labels for the report's parcels at any scale, in a layer that exists only while the picture is taken.
  const labelLayer = labels ? parcelLabels(view, geometries, labels) : null
  try {
    if (labelLayer) {
      view.map.add(labelLayer)
      // Without its labels the report is still worth making.
      await view.whenLayerView(labelLayer).catch((e: unknown) => { console.error('parcel labels', e) })
    }
    // The report's north arrow points up, so the map must too.
    if (useCurrentView) {
      if (view.rotation) await view.goTo({ rotation: 0 }, { animate: false })
    } else {
      view.constraints.snapToZoom = false
      const extent = geometries.map(g => g.extent).reduce((a, b) => a.clone().union(b))
      const resolution = Math.max(extent.width / w * pad, extent.height / h * pad, 0.05)
      await view.goTo({ center: extent.center, scale: resolution * view.scale / view.resolution, rotation: 0 }, { animate: false })
    }
    await wait(300)
    await Promise.race([reactiveUtils.whenOnce(() => !view.updating && view.stationary), wait(20000)])
    const shot = await view.takeScreenshot({
      format: 'jpg',
      quality: 92,
      width: 1950,
      height: Math.round(1950 / aspect),
      area: { x: Math.round((view.width - w) / 2), y: Math.round((view.height - h) / 2), width: Math.round(w), height: Math.round(h) }
    })
    const sr = view.spatialReference
    const ground = sr.isWebMercator ? Math.cos((webMercatorUtils.webMercatorToGeographic(view.center) as any).y * Math.PI / 180) : 1
    const metersPerUnit = sr.isWebMercator ? 1 : sr.metersPerUnit
    let legend: LegendGroup[] | null = null, legendFailed = false
    if (withLegend) {
      // The part of the view in the picture.
      const a = view.toMap({ x: (view.width - w) / 2, y: (view.height - h) / 2 })
      const b = view.toMap({ x: (view.width + w) / 2, y: (view.height + h) / 2 })
      const extent = new Extent({ xmin: Math.min(a.x, b.x), ymin: Math.min(a.y, b.y), xmax: Math.max(a.x, b.x), ymax: Math.max(a.y, b.y), spatialReference: sr })
      try {
        legend = await Promise.race([buildLegend(view, extent), wait(30000).then(() => { throw new Error('legend timed out') })])
      } catch (e) {
        console.error(e)
        legendFailed = true
      }
    }
    return { data: shot.dataUrl, feetPerInch: view.resolution * metersPerUnit * ground * w * 3.28084 / 7.5, aspect, legend, legendFailed }
  } finally {
    if (labelLayer) { view.map.remove(labelLayer); labelLayer.destroy() }
    view.constraints.snapToZoom = snap
    view.goTo(before, { animate: false }).catch(() => {})
  }
}

/** One label per parcel, placed inside it. Labels that would overlap are left out by the map. */
function parcelLabels (view: any, geometries: any[], labels: string[]): any {
  const source = geometries
    .map((geometry, i) => ({ geometry, label: labels[i] }))
    .filter(p => p.geometry && p.label)
    .map((p, i) => new Graphic({ geometry: p.geometry, attributes: { oid: i + 1, label: p.label } }))
  return new FeatureLayer({
    title: 'Report parcel labels',
    listMode: 'hide',
    legendEnabled: false,
    popupEnabled: false,
    source,
    objectIdField: 'oid',
    fields: [{ name: 'oid', type: 'oid' }, { name: 'label', type: 'string' }],
    geometryType: source[0]?.geometry.type ?? 'polygon',
    spatialReference: view.spatialReference,
    renderer: { type: 'simple', symbol: { type: 'simple-fill', color: [0, 0, 0, 0], outline: { color: [0, 0, 0, 0], width: 0 } } },
    labelingInfo: [{
      labelExpressionInfo: { expression: '$feature.label' },
      labelPlacement: 'always-horizontal',
      deconflictionStrategy: 'static',
      symbol: { type: 'text', color: [0, 0, 0, 1], haloColor: [255, 255, 255, 1], haloSize: 1.5, font: { family: 'Arial', size: 9, weight: 'bold' } }
    }]
  })
}

/** Loads a logo on white, with any white or see-through border trimmed off, shrunk to a size suited to printing. */
export async function loadLogo (url: string): Promise<Picture> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = url
  await img.decode()
  const full = document.createElement('canvas')
  full.width = img.naturalWidth
  full.height = img.naturalHeight
  const f = full.getContext('2d')!
  f.fillStyle = '#fff'
  f.fillRect(0, 0, full.width, full.height)
  f.drawImage(img, 0, 0)
  const box = inkBox(f.getImageData(0, 0, full.width, full.height))
  const scale = Math.min(1, 1400 / box.w)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(box.w * scale)
  canvas.height = Math.round(box.h * scale)
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(full, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height)
  return { data: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height }
}
