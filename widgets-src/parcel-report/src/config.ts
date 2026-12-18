import type { AddressFields } from '../../shared/addresses'
import type { Unit } from '../../shared/units'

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

export interface Config {
  title: string
  /** Empty: use the logo built into the widget. */
  logoUrl: string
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
  searchPlaceholder: string
  defaultDistance: number
  defaultUnit: Unit
  maxParcels: number
}
