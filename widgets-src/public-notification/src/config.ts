import type { AddressFields } from '../../shared/addresses'
import type { Unit } from '../../shared/parcels'

export interface Config {
  addressFields: AddressFields
  /** Used when a parcel has no property state. */
  siteDefaultState: string
  /** Name printed on labels to the current resident. */
  residentName: string
  searchPlaceholder: string
  defaultDistance: number
  defaultUnit: Unit
  maxParcels: number
}
