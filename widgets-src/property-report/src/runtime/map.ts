import WebMap from 'esri/WebMap'
import MapView from 'esri/views/MapView'
import Portal from 'esri/portal/Portal'
import FeatureLayer from 'esri/layers/FeatureLayer'
import GraphicsLayer from 'esri/layers/GraphicsLayer'
import Graphic from 'esri/Graphic'
import { SYMBOLS } from '../../../shared/picker'

/** A map nobody sees, only used to take the report's picture. */
export interface HiddenMap { view: any, destroy: () => void }

/** width: in screen pixels. A narrower map prints its labels larger (see MAP_TEXT_SIZES). aspect: width / height. */
export async function openHiddenMap (webMapId: string, portalUrl: string, width: number, aspect: number): Promise<HiddenMap> {
  const container = document.createElement('div')
  container.setAttribute('aria-hidden', 'true')
  // Laid out at full size (a hidden or zero-size view stops drawing) but invisible and out of the way.
  container.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:${Math.round(width / aspect)}px;opacity:0;pointer-events:none;z-index:-1;`
  document.body.appendChild(container)
  const item: any = { id: webMapId }
  if (portalUrl) item.portal = new Portal({ url: portalUrl })
  const view = new MapView({ container, map: new WebMap({ portalItem: item }), ui: { components: [] }, popupEnabled: false })
  const destroy = (): void => { view.destroy(); container.remove() }
  try {
    await view.when()
  } catch (e) {
    destroy()
    throw e
  }
  return { view, destroy }
}

const quote = (s: string): string => `'${s.replace(/'/g, "''")}'`

/** How many shapes the parcel layer has for this parcel number. */
export async function countParcels (url: string, field: string, number: string): Promise<number> {
  return await new FeatureLayer({ url }).queryFeatureCount({ where: `${field} = ${quote(number)}` })
}

/** The parcel's shapes, in the map's coordinates. */
export async function parcelShapes (url: string, field: string, number: string, sr: any): Promise<any[]> {
  const result = await new FeatureLayer({ url }).queryFeatures({
    where: `${field} = ${quote(number)}`, returnGeometry: true, outFields: [], outSpatialReference: sr
  })
  return result.features.map((f: any) => f.geometry).filter(Boolean)
}

export { shapeAcres } from './area'

/** Outlines the parcel the way the other widgets do, so the legend calls it "Your selection". */
export function selectionLayer (shapes: any[]): any {
  const layer = new GraphicsLayer({ title: 'Parcel selection', listMode: 'hide' })
  shapes.forEach(geometry => { layer.add(new Graphic({ geometry, symbol: SYMBOLS.polygon, attributes: { role: 'subject' } })) })
  return layer
}

/** The record selected in the app, with every field (the app itself may only have loaded a few). */
export async function readRecord (url: string, objectId: string | number): Promise<Record<string, any> | null> {
  const result = await new FeatureLayer({ url }).queryFeatures({ objectIds: [Number(objectId)], outFields: ['*'], returnGeometry: false })
  return result.features[0]?.attributes ?? null
}
