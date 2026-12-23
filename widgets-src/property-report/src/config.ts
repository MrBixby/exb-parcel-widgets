import type { AddressFields } from '../../shared/addresses'
import type { LabelContent, ReportField } from '../../parcel-report/src/config'

/**
 * The Property Report follows the record selected in the app (for example by a Search widget) and makes a
 * report for it. Reports have a map only when the parcel number is found in the parcel layer.
 */
export interface Config {
  title: string
  /** Empty: use the logo built into the widget. */
  logoUrl: string
  /** Printed logo width in inches (after its white border is trimmed). */
  logoWidth: number
  disclaimer: string
  taxYear: number
  addressFields: AddressFields
  /** Used when a property has no state. */
  siteDefaultState: string
  /** Every field is always printed; there are no extra details to turn on. */
  fields: ReportField[]
  /** The map drawn in the report. Empty: reports never have a map. */
  webMapId: string
  /** Where the web map is, such as https://kalcounty.maps.arcgis.com. Empty: this portal. */
  webMapPortal: string
  /** Where the parcel shapes are looked up by parcel number. Empty: reports never have a map. */
  parcelLayerUrl: string
  /** The parcel number field in that layer. */
  parcelLayerField: string
  /** Year of the aerial imagery in the web map, for the note under the map. 0: the note leaves imagery out. */
  imageryYear: number
  labelsOn: boolean
  labelContent: LabelContent
  /** Size of all map text (road and parcel labels) in the report. Missing counts as 'largest'. */
  mapTextSize?: MapTextSize
  /**
   * Area shown around the parcel, as extra width/height in percent of the parcel's size: smallPadding up to
   * smallAcres, largePadding from largeAcres on, and a gradual change in between. Missing: the defaults below.
   */
  padding?: Padding
}

export interface Padding { smallAcres: number, smallPadding: number, largeAcres: number, largePadding: number }
export const DEFAULT_PADDING: Padding = { smallAcres: 2, smallPadding: 100, largeAcres: 40, largePadding: 25 }

/**
 * Extra area around a parcel of this many acres, in percent. Between the small and large sizes it changes evenly
 * with each doubling of the area, so 4 acres is as far from 2 as 20 is from 10.
 */
export function paddingFor (acres: number, p: Padding = DEFAULT_PADDING): number {
  const small = Math.max(p.smallAcres, 0.01), large = Math.max(p.largeAcres, small * 1.0001)
  if (!(acres > small)) return p.smallPadding
  if (acres >= large) return p.largePadding
  const t = Math.log(acres / small) / Math.log(large / small)
  return p.smallPadding + (p.largePadding - p.smallPadding) * t
}

/** The small print under the report's map: the tax roll the parcel lines come from and the imagery's flight year. */
export function mapNote (config: Pick<Config, 'taxYear' | 'imageryYear'>): string {
  const parts = [`Parcel boundaries are from the ${config.taxYear} tax roll.`]
  if (config.imageryYear > 0) parts.push(`Aerial imagery is from the ${config.imageryYear} flight.`)
  return parts.join(' ')
}

/** The map is 7.5 x 4.0 in, a little shorter than the Parcel Report's, so most reports fit on one page. */
export const PROPERTY_MAP_ASPECT = 7.5 / 4.0

export type MapTextSize = 'normal' | 'larger' | 'largest'
/**
 * Width of the hidden map in screen pixels for each size. The report's picture always covers the same ground and
 * is rendered at the same print resolution, so a narrower map makes its labels print larger.
 */
export const MAP_TEXT_SIZES: Array<[MapTextSize, string, number]> = [
  ['normal', 'Normal', 1400], ['larger', 'Larger', 1150], ['largest', 'Largest', 950]
]
export const mapWidth = (size: MapTextSize | undefined): number =>
  (MAP_TEXT_SIZES.find(s => s[0] === (size ?? 'largest')) ?? MAP_TEXT_SIZES[2])[2]
