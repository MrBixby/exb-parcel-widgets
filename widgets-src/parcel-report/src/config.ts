import type { AddressFields } from '../../shared/addresses'
import type { Unit } from '../../shared/units'
import type { StatsFields } from './runtime/stats'

export const DEFAULT_STATS_LABEL = 'Include advanced parcel statistics pages'

export type Format = 'text' | 'money' | 'acres' | 'percent' | 'date' | 'long' | 'owner-address' | 'property-address'
export const FORMATS: Array<[Format, string]> = [
  ['text', 'Text'], ['money', 'Dollars'], ['acres', 'Acres'], ['percent', 'Percent'], ['date', 'Date'], ['long', 'Full-width text'],
  ['owner-address', 'Owner address, as on labels'], ['property-address', 'Property address, as on labels']
]
/** Address formats are put together from the address fields, so they have no field of their own. */
export const isAddress = (f: Format): boolean => f === 'owner-address' || f === 'property-address'

export interface ReportField {
  name: string
  /** {year} and {prior} are replaced with the tax year and the year before it. */
  label: string
  format: Format
  /** Printed only when the person asks for the extra details. */
  extra: boolean
  /** Listed and added up in the summary. */
  total?: boolean
}
/** Most total columns that fit across the summary table. */
export const MAX_TOTALS = 4

export type LabelContent = 'number' | 'address' | 'both'
export const LABEL_CONTENTS: Array<[LabelContent, string]> = [
  ['number', 'Parcel number'], ['address', 'Property address'], ['both', 'Parcel number over address']
]
/** The text of a parcel's label on the report map. */
export function labelText (a: Record<string, any>, config: Config): string {
  const clean = (v: unknown): string => v === null || v === undefined ? '' : String(v).trim()
  const number = clean(a[config.addressFields.parcel]), address = clean(a[config.addressFields.siteAddress])
  const content = config.labelContent ?? 'number'
  if (content === 'address') return address
  if (content === 'both') return [number, address].filter(Boolean).join('\n')
  return number
}

/** About 2/3 the width the old logo printed at (2.45 in). */
export const DEFAULT_LOGO_WIDTH = 1.65

export interface Config {
  title: string
  /** Empty: use the logo built into the widget. */
  logoUrl: string
  /** Printed logo width in inches (after its white border is trimmed). */
  logoWidth: number
  disclaimer: string
  taxYear: number
  addressFields: AddressFields
  /** Used when a parcel has no property state. */
  siteDefaultState: string
  fields: ReportField[]
  extraLabel: string
  extraOn: boolean
  summaryLabel: string
  summaryOn: boolean
  currentViewOn: boolean
  /** Missing in apps saved before the legend existed, which counts as on. */
  legendOn?: boolean
  /** Labels on the report's parcels in the map picture, at any scale. Missing counts as on. */
  labelsOn?: boolean
  /** Missing counts as 'number'. */
  labelContent?: LabelContent
  /** Missing counts as offered. */
  statsOffered?: boolean
  statsLabel?: string
  statsOn?: boolean
  /** Missing parts use DEFAULT_STATS_FIELDS. */
  statsFields?: Partial<StatsFields>
  searchPlaceholder: string
  defaultDistance: number
  defaultUnit: Unit
  maxParcels: number
}
