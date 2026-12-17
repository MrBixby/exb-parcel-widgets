import FeatureLayer from 'esri/layers/FeatureLayer'
import * as geodesicBufferOperator from 'esri/geometry/operators/geodesicBufferOperator'
import type { AddressFields } from './addresses'

export type Unit = 'feet' | 'yards' | 'meters' | 'kilometers' | 'miles'
export const UNITS: Unit[] = ['feet', 'yards', 'meters', 'kilometers', 'miles']

export interface Parcel { id: number, attributes: Record<string, any>, geometry: any }

const PAGE = 1000

export class ParcelSource {
  private readonly layer: any
  constructor (url: string, private readonly names: AddressFields, private readonly fields: string[], private readonly max: number) {
    this.layer = new FeatureLayer({ url })
  }

  private async run (query: Record<string, any>, sr: any): Promise<Parcel[]> {
    await this.layer.load()
    const result = await this.layer.queryFeatures({
      ...query, outFields: [...new Set([this.layer.objectIdField, ...this.fields])], returnGeometry: true, outSpatialReference: sr
    })
    return result.features.map((f: any) => ({
      id: f.attributes[this.layer.objectIdField], attributes: f.attributes, geometry: f.geometry
    }))
  }

  private limit (count: number): void {
    if (count > this.max) {
      throw new Error(`That area contains ${count.toLocaleString()} parcels. The limit is ${this.max.toLocaleString()}. Use a smaller distance or area.`)
    }
  }

  async search (term: string, sr: any): Promise<Parcel[]> {
    let t = term.trim().toUpperCase().replace(/[%_]/g, '').replace(/'/g, "''")
    // Let people type a 10-digit parcel number without its dashes.
    if (/^\d{10}$/.test(t)) t = t.replace(/^(\d\d)(\d\d)(\d{3})(\d{3})$/, '$1-$2-$3-$4')
    if (t.length < 3) return []
    const { parcel, siteAddress, ownerName } = this.names
    const where = [...new Set([parcel, siteAddress, ownerName])].map(f => `UPPER(${f}) LIKE '%${t}%'`).join(' OR ')
    return await this.run({ where, num: 8, start: 0, orderByFields: [siteAddress] }, sr)
  }

  async at (point: any): Promise<Parcel[]> {
    return await this.run({ geometry: point, spatialRelationship: 'intersects' }, point.spatialReference)
  }

  async within (areas: any[], sr: any): Promise<Parcel[]> {
    await this.layer.load()
    const found = new Map<number, Parcel>()
    for (const geometry of areas) {
      const query = { geometry, spatialRelationship: 'intersects', where: '1=1' }
      const count = await this.layer.queryFeatureCount(query)
      this.limit(count)
      let got = 0
      while (got < count) {
        const page = await this.run({ ...query, start: got, num: PAGE, orderByFields: [this.layer.objectIdField] }, sr)
        if (!page.length) throw new Error(`The parcel service returned ${got} of ${count} parcels.`)
        page.forEach(p => found.set(p.id, p))
        got += page.length
      }
    }
    this.limit(found.size)
    return [...found.values()]
  }
}

export async function bufferAll (geometries: any[], distance: number, unit: Unit): Promise<any> {
  if (!geodesicBufferOperator.isLoaded()) await geodesicBufferOperator.load()
  const [area] = geodesicBufferOperator.executeMany(geometries, geometries.map(() => distance), { unit, union: true })
  if (!area) throw new Error('The search area could not be created.')
  return area
}
