// Statistics for the "advanced parcel statistics" pages. Plain calculations, with no esri modules, so tests can run them.
import { ownerAddress, samePlace, siteAddress, type AddressFields } from '../../../shared/addresses'

/** Which layer field holds each value the statistics use. A blank name leaves out what depends on it. */
export interface StatsFields {
  propertyClass: string
  pre: string
  sev: string
  priorSev: string
  taxable: string
  priorTaxable: string
  acres: string
  govUnit: string
  school: string
}
export const DEFAULT_STATS_FIELDS: StatsFields = {
  propertyClass: 'prtyclass', pre: 'p_percent', sev: 'sar1_mbor', priorSev: 'prv_mbor', taxable: 'tax',
  priorTaxable: 'prv_tax', acres: 'acres', govUnit: 'govunit', school: 'schdistext'
}
export const STATS_FIELD_INFO: Array<[keyof StatsFields, string]> = [
  ['propertyClass', 'Property class code (such as 401)'], ['pre', 'PRE percent'], ['sev', 'SEV, tax year'],
  ['priorSev', 'SEV, year before'], ['taxable', 'Taxable value, tax year'], ['priorTaxable', 'Taxable value, year before'],
  ['acres', 'Acres'], ['govUnit', 'Government unit'], ['school', 'School district']
]

// ---- property classes ----
/** Michigan's real property classes, by the first digit of the class code. */
export const CLASS_GROUPS: Array<[number, string, string]> = [
  [4, 'RES', 'Residential'], [2, 'COMM', 'Commercial'], [3, 'IND', 'Industrial'], [1, 'AG', 'Agricultural'],
  [5, 'TC', 'Timber-cutover'], [6, 'DEV', 'Developmental'], [7, 'EX', 'Exempt class']
]
export interface ClassInfo { group: string, label: string, vacant: boolean, code: number | null }
export function classOf (v: unknown): ClassInfo {
  const code = v === null || v === undefined || String(v).trim() === '' ? NaN : Number(String(v).trim().slice(0, 3))
  const g = !isNaN(code) && code >= 100 && code < 800 ? CLASS_GROUPS.find(c => c[0] === Math.floor(code / 100)) : undefined
  if (!g) return { group: 'OTHER', label: 'Unclassified or other', vacant: false, code: isNaN(code) ? null : code }
  // The last two digits: 02 is vacant land. Improved, condominium, common element and leased land count as improved.
  return { group: g[1], label: g[2], vacant: code % 100 === 2, code }
}

// ---- owners ----
export type OwnerType = 'Individual' | 'Business' | 'Trust' | 'Government' | 'Nonprofit or religious'
export const OWNER_TYPES: OwnerType[] = ['Individual', 'Business', 'Trust', 'Government', 'Nonprofit or religious']
const GOVERNMENT = /\b(TOWNSHIP|TWP|CHARTER TWP|CITY OF|VILLAGE OF|COUNTY|STATE OF|MICHIGAN DEPT|DEPT OF|DEPARTMENT OF|UNITED STATES|USA\b|U S A|BOARD OF|PUBLIC SCHOOLS?|SCHOOL DIST|SCHOOLS?\b|UNIVERSITY|COLLEGE|AUTHORITY|ROAD COMMISSION|DRAIN COMM|LAND BANK|HOUSING COMMISSION|DDA\b|BROWNFIELD)/
const NONPROFIT = /\b(CHURCH|PARISH|DIOCESE|MINISTR(Y|IES)|CONGREGATION|TEMPLE|MOSQUE|SYNAGOGUE|CHAPEL|BAPTIST|LUTHERAN|METHODIST|CATHOLIC|PRESBYTERIAN|REFORMED|EVANGELICAL|CONSERVANCY|LAND TRUST|NATURE|FOUNDATION|HABITAT FOR HUMANITY|YMCA|YWCA|LODGE|LEGION|VFW|CEMETERY|ASSOCIATION|ASSN|ASSOC|NON ?PROFIT|CHARIT)/
const BUSINESS = /\b(LLC|L L C|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LP|LLP|LTD|PC|PLC|PLLC|PARTNERS(HIP)?|HOLDINGS?|PROPERTIES|PROPERTY|INVESTMENTS?|INVESTORS|ENTERPRISES?|DEVELOPMENT|DEVELOPERS?|BANK|CREDIT UNION|MORTGAGE|HOMES|BUILDERS|REALTY|REAL ESTATE|MANAGEMENT|RENTALS?|APARTMENTS|FARMS? INC|GROUP|VENTURES?|CAPITAL|FUND|LEASING|STORES?|RAILROAD|RAILWAY|CONSUMERS ENERGY|ENERGY|TELEPHONE)\b/
const TRUST = /\b(TRUST|TRUSTEES?|TRST|TR\b|REVOCABLE|LIVING TRUST|ESTATE OF)/
/** A rough type from the owner's name: words like LLC, TRUST, TOWNSHIP or CHURCH. */
export function ownerType (name: unknown): OwnerType {
  const n = String(name ?? '').toUpperCase().replace(/[.,&']/g, ' ').replace(/\s+/g, ' ')
  if (GOVERNMENT.test(n)) return 'Government'
  if (NONPROFIT.test(n) && !/\bLLC\b/.test(n)) return 'Nonprofit or religious'
  if (BUSINESS.test(n)) return 'Business'
  if (TRUST.test(n)) return 'Trust'
  return 'Individual'
}

// ---- summary statistics ----
export interface Summary { n: number, mean: number, median: number, min: number, max: number, sd: number, p5: number, p25: number, p75: number, p95: number, sum: number }
const quantile = (sorted: number[], q: number): number => {
  const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo)
}
/** n, mean, median, min, max, sample standard deviation and percentiles; null when there are no values. */
export function summarize (values: number[]): Summary | null {
  const v = values.filter(x => Number.isFinite(x)).sort((a, b) => a - b)
  if (!v.length) return null
  const sum = v.reduce((s, x) => s + x, 0), mean = sum / v.length
  const sd = v.length > 1 ? Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / (v.length - 1)) : 0
  return { n: v.length, mean, median: quantile(v, 0.5), min: v[0], max: v[v.length - 1], sd, p5: quantile(v, 0.05), p25: quantile(v, 0.25), p75: quantile(v, 0.75), p95: quantile(v, 0.95), sum }
}

export type Unit = 'money' | 'percent' | 'acres'
export interface MetricRow { label: string, unit: Unit, s: Summary | null }
export interface ValueTable { group: string, label: string, kind: 'Improved' | 'Vacant', n: number, share: number, rows: MetricRow[] }
export interface CountRow { label: string, n: number, acres: number, taxable: number, priorTaxable: number }
export interface ParcelStats {
  n: number
  taxYear: number
  has: Record<keyof StatsFields, boolean>
  totals: { acres: number, sev: number, priorSev: number, taxable: number, priorTaxable: number }
  exempt: { n: number, acres: number, byOwner: Record<OwnerType, number> }
  unclassified: number
  groups: Array<{ group: string, label: string, improved: number, vacant: number, acres: number, taxable: number }>
  pre: Array<{ level: number, n: number }>
  preMissing: number
  valueTables: ValueTable[]
  /** SEV change from the year before, % (parcels with an SEV both years, exempt left out), by class group: the market trend. */
  changeByGroup: Array<{ label: string, s: Summary }>
  /** Taxable value change from the year before, in bins: most capped parcels rise by the same inflation rate. */
  taxableChange: Array<{ label: string, n: number }>
  taxableChangeN: number
  /** Owners with the most parcels in the report. */
  topOwners: Array<{ name: string, type: OwnerType, n: number, acres: number, taxable: number }>
  /** Taxable value as a share of SEV, for parcels with both above 0. */
  capRatio: Array<{ label: string, n: number }>
  capRatioN: number
  /** Improved residential parcels. */
  housing: { n: number, owners: Record<OwnerType, number>, sameAddress: number, outOfState: number, fullPre: number, lotSizes: Array<{ label: string, n: number }> }
  vacantLand: Array<{ label: string, n: number, acres: number, median: number, oneAcre: number, fiveAcres: number }>
  govUnits: CountRow[]
  schools: CountRow[]
}

const num = (v: unknown): number => v === null || v === undefined || String(v).trim() === '' ? NaN : Number(v)
const LOT_BINS: Array<[number, string]> = [[0.25, 'Under 0.25'], [0.5, '0.25 to 0.5'], [1, '0.5 to 1'], [2, '1 to 2'], [5, '2 to 5'], [10, '5 to 10'], [Infinity, '10 or more']]
const RATIO_BINS: Array<[number, string]> = [[0.5, 'Under 50%'], [0.7, '50 to 70%'], [0.85, '70 to 85%'], [0.95, '85 to 95%'], [0.995, '95 to 99%'], [Infinity, '100% (at SEV)']]

// Rounded percent changes: the "up to 3%" bin holds parcels at the inflation cap, which has been under 3% most years.
const CHANGE_BINS: Array<[number, number, string]> = [[-Infinity, -0.05, 'Decreased'], [-0.05, 0.05, 'No change'], [0.05, 3.05, 'Up to 3%'], [3.05, 5.05, '3 to 5%'], [5.05, 10.05, '5 to 10%'], [10.05, 25.05, '10 to 25%'], [25.05, Infinity, '25% or more']]

/** Everything the statistics pages show, for the parcels in the report. */
export function parcelStats (parcels: Array<Record<string, any>>, f: StatsFields, address: AddressFields, defaultState: string, taxYear: number): ParcelStats {
  const has = Object.fromEntries((Object.keys(DEFAULT_STATS_FIELDS) as Array<keyof StatsFields>).map(k => [k, Boolean(f[k])])) as Record<keyof StatsFields, boolean>
  const get = (p: Record<string, any>, k: keyof StatsFields): number => f[k] ? num(p[f[k]]) : NaN
  const rows = parcels.map(p => {
    const cls = classOf(f.propertyClass ? p[f.propertyClass] : null)
    const sev = get(p, 'sev'), taxable = get(p, 'taxable')
    // Exempt: a classed parcel with no SEV and no taxable value (or an exempt class code).
    const exempt = cls.group === 'EX' || (cls.group !== 'OTHER' && sev === 0 && taxable === 0)
    return { p, cls, sev, taxable, priorSev: get(p, 'priorSev'), priorTaxable: get(p, 'priorTaxable'), acres: get(p, 'acres'), pre: get(p, 'pre'), exempt, owner: ownerType(p[address.ownerName]) }
  })
  const sum = (list: typeof rows, k: 'acres' | 'sev' | 'priorSev' | 'taxable' | 'priorTaxable'): number => list.reduce((s, r) => s + (Number.isFinite(r[k]) ? r[k] : 0), 0)
  const zeroOwners = (): Record<OwnerType, number> => Object.fromEntries(OWNER_TYPES.map(t => [t, 0])) as Record<OwnerType, number>

  const exemptRows = rows.filter(r => r.exempt)
  const byOwner = zeroOwners()
  exemptRows.forEach(r => { byOwner[r.owner]++ })

  const groups = CLASS_GROUPS.map(([, key, label]) => {
    const g = rows.filter(r => r.cls.group === key)
    return { group: key, label, improved: g.filter(r => !r.cls.vacant).length, vacant: g.filter(r => r.cls.vacant).length, acres: sum(g, 'acres'), taxable: sum(g, 'taxable') }
  }).filter(g => g.improved + g.vacant > 0)

  const levels = new Map<number, number>()
  let preMissing = 0
  rows.forEach(r => { if (Number.isFinite(r.pre)) levels.set(r.pre, (levels.get(r.pre) ?? 0) + 1); else preMissing++ })

  // Values leave out exempt parcels, whose 0 SEV and taxable value would pull every figure down.
  const pct = (now: number, before: number): number => before > 0 && Number.isFinite(now) ? (now - before) / before * 100 : NaN
  const diff = (now: number, before: number): number => Number.isFinite(now) && Number.isFinite(before) ? now - before : NaN
  const valueTables: ValueTable[] = []
  for (const g of groups) {
    for (const kind of ['Improved', 'Vacant'] as const) {
      const list = rows.filter(r => r.cls.group === g.group && r.cls.vacant === (kind === 'Vacant'))
      if (!list.length) continue
      const valued = list.filter(r => !r.exempt)
      const metric = (label: string, unit: Unit, pick: (r: typeof rows[number]) => number, from = valued): MetricRow => ({ label, unit, s: summarize(from.map(pick)) })
      const tableRows = [metric('Acres', 'acres', r => r.acres, list)]
      if (has.sev) tableRows.push(metric(`SEV ${taxYear}`, 'money', r => r.sev))
      if (has.priorSev) tableRows.push(metric(`SEV ${taxYear - 1}`, 'money', r => r.priorSev))
      if (has.sev && has.priorSev) tableRows.push(metric('SEV change ($)', 'money', r => diff(r.sev, r.priorSev)), metric('SEV change (%)', 'percent', r => pct(r.sev, r.priorSev)))
      if (has.taxable) tableRows.push(metric(`Taxable ${taxYear}`, 'money', r => r.taxable))
      if (has.priorTaxable) tableRows.push(metric(`Taxable ${taxYear - 1}`, 'money', r => r.priorTaxable))
      if (has.taxable && has.priorTaxable) tableRows.push(metric('Taxable change ($)', 'money', r => diff(r.taxable, r.priorTaxable)), metric('Taxable change (%)', 'percent', r => pct(r.taxable, r.priorTaxable)))
      valueTables.push({ group: g.group, label: g.label, kind, n: list.length, share: list.length / rows.length, rows: tableRows.filter(m => has.acres || m.unit !== 'acres') })
    }
  }

  const changeByGroup = groups.map(g => ({ label: g.label, s: summarize(rows.filter(r => r.cls.group === g.group && !r.exempt).map(r => pct(r.sev, r.priorSev))) }))
    .filter((c): c is { label: string, s: Summary } => c.s !== null)
  const changes = rows.filter(r => !r.exempt).map(r => pct(r.taxable, r.priorTaxable)).filter(Number.isFinite)
  const taxableChange = CHANGE_BINS.map(([lo, hi, label]) => ({ label, n: changes.filter(c => c >= lo && c < hi).length }))

  const ownerMap = new Map<string, typeof rows>()
  // Unclassified parcels (gaps, private roads) have placeholder owners such as OWNER UNKNOWN.
  rows.forEach(r => { const k = String(r.p[address.ownerName] ?? '').trim().toUpperCase(); if (k && r.cls.group !== 'OTHER' && !/UNKNOWN/.test(k)) ownerMap.set(k, [...(ownerMap.get(k) ?? []), r]) })
  const topOwners = [...ownerMap.entries()].filter(([, list]) => list.length > 1)
    .map(([name, list]) => ({ name, type: list[0].owner, n: list.length, acres: sum(list, 'acres'), taxable: sum(list, 'taxable') }))
    .sort((a, b) => b.n - a.n || b.acres - a.acres).slice(0, 10)

  const ratios = rows.filter(r => r.sev > 0 && r.taxable > 0).map(r => r.taxable / r.sev)
  const capRatio = RATIO_BINS.map(([top, label], i) => ({ label, n: ratios.filter(x => x < top && (i === 0 || x >= RATIO_BINS[i - 1][0])).length }))

  const homes = rows.filter(r => r.cls.group === 'RES' && !r.cls.vacant && !r.exempt)
  const owners = zeroOwners()
  homes.forEach(r => { owners[r.owner]++ })
  const lots = homes.map(r => r.acres).filter(a => Number.isFinite(a) && a > 0)
  const housing = {
    n: homes.length,
    owners,
    sameAddress: homes.filter(r => samePlace(ownerAddress(r.p, address), siteAddress(r.p, address, defaultState))).length,
    outOfState: homes.filter(r => { const s = String(r.p[address.ownerState] ?? '').trim().toUpperCase(); return s !== '' && s !== defaultState.toUpperCase() }).length,
    fullPre: homes.filter(r => r.pre >= 100).length,
    lotSizes: LOT_BINS.map(([top, label], i) => ({ label, n: lots.filter(a => a < top && (i === 0 || a >= LOT_BINS[i - 1][0])).length }))
  }

  const vacantLand = groups.map(g => {
    const acres = rows.filter(r => r.cls.group === g.group && r.cls.vacant).map(r => r.acres).filter(Number.isFinite)
    return { label: g.label, n: g.vacant, acres: acres.reduce((s, a) => s + a, 0), median: summarize(acres)?.median ?? NaN, oneAcre: acres.filter(a => a >= 1).length, fiveAcres: acres.filter(a => a >= 5).length }
  }).filter(v => v.n > 0)

  const byField = (field: string): CountRow[] => {
    if (!field) return []
    const m = new Map<string, typeof rows>()
    rows.forEach(r => { const k = String(r.p[field] ?? '').trim() || 'Not given'; m.set(k, [...(m.get(k) ?? []), r]) })
    return [...m.entries()].map(([label, list]) => ({ label, n: list.length, acres: sum(list, 'acres'), taxable: sum(list, 'taxable'), priorTaxable: sum(list, 'priorTaxable') }))
      .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label))
  }

  return {
    n: rows.length,
    taxYear,
    has,
    totals: { acres: sum(rows, 'acres'), sev: sum(rows, 'sev'), priorSev: sum(rows, 'priorSev'), taxable: sum(rows, 'taxable'), priorTaxable: sum(rows, 'priorTaxable') },
    exempt: { n: exemptRows.length, acres: sum(exemptRows, 'acres'), byOwner },
    unclassified: rows.filter(r => r.cls.group === 'OTHER').length,
    groups,
    pre: [...levels.entries()].map(([level, n]) => ({ level, n })).sort((a, b) => a.level - b.level),
    preMissing,
    valueTables,
    changeByGroup,
    taxableChange,
    taxableChangeN: changes.length,
    topOwners,
    capRatio,
    capRatioN: ratios.length,
    housing,
    vacantLand,
    govUnits: byField(f.govUnit),
    schools: byField(f.school)
  }
}
