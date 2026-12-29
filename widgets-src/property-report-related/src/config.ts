import type { Config as BaseConfig } from '../../property-report/src/config'
export * from '../../property-report/src/config'

/**
 * The Property Report plus related records: a hosted table that pairs records with no parcel of their own
 * (buildings on leased land, certificates, personal property) with the parcel that contains them.
 */
export interface Config extends BaseConfig {
  /** The hosted link table, …/FeatureServer/0. Empty: no related records. */
  relatedTableUrl: string
  relatedFields: { related: string, parent: string, type: string, label: string }
  /** Child types that print only themselves, such as BOLL (buildings on leased land). */
  soloTypes: string[]
  /** Property class field in the property table, for the related-records table. */
  classField: string
  /** Value fields in the related-records table, such as SEV and taxable value. Labels come from Report contents. */
  valueFields: string[]
  /** Whether "Include map" starts checked. */
  mapStartsOn: boolean
}
