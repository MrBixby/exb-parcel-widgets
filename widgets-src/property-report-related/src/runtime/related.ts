/**
 * Related records: a hosted table pairs each record that has no parcel of its own (a building on leased land,
 * a certificate, personal property) with the parcel that contains it. Pure logic here; the queries are in widget.tsx.
 */
export interface Link { related: string, parent: string, type: string, label: string }

export interface Family {
  /** parent: the selected record has related records. child: it belongs to a parent. none: neither. */
  role: 'parent' | 'child' | 'none'
  /** The parcel that contains the selected record (itself when it is the parent). */
  parent: string | null
  /** The selected record's own type when it is a child, such as BOLL or NEZ. */
  type: string
  /** Whether "Include related records" is offered for this record. */
  canInclude: boolean
}

/**
 * links: every row whose related or parent number is the selected record's number.
 * soloTypes: child types that print only themselves (buildings on leased land), so selecting one doesn't bring in
 * the parent and every other building on it.
 */
export function resolve (pin: string, links: Link[], soloTypes: string[]): Family {
  if (links.some(l => l.parent === pin)) return { role: 'parent', parent: pin, type: '', canInclude: true }
  const own = links.find(l => l.related === pin)
  if (own) {
    const solo = soloTypes.map(t => t.trim().toUpperCase()).includes(own.type.trim().toUpperCase())
    return { role: 'child', parent: own.parent, type: own.type, canInclude: !solo }
  }
  return { role: 'none', parent: null, type: '', canInclude: false }
}

// Order in the report after the parent: certificates, buildings, other real property, then personal property.
const RANK: Record<string, number> = { NEZ: 1, OPRA: 1, PILOT: 1, IFT_REAL: 1, IFT_PERSONAL: 4, BOLL: 2, CONDO_UNIT: 3, OTHER_REAL: 3, PERSONAL_PROPERTY: 4 }
const rank = (t: string): number => RANK[t.toUpperCase()] ?? 3

/** The parent's children in report order (the parent itself is not in the list). */
export function members (parent: string, links: Link[]): Link[] {
  const seen = new Set<string>()
  return links
    .filter(l => l.parent === parent && l.related !== parent && !seen.has(l.related) && seen.add(l.related))
    .sort((a, b) => rank(a.type) - rank(b.type) || a.label.localeCompare(b.label) || a.related.localeCompare(b.related))
}

/** Personal property is totaled apart from the parcel's real property. */
export const isPersonal = (type: string): boolean => /PERSONAL/i.test(type)

/** The small print under the map when it shows the containing parcel rather than the selected record's own. */
export const containingNote = (parent: string): string =>
  `The map shows parcel ${parent}, the parcel that contains this property, for reference.`

export const quote = (s: string): string => `'${s.replace(/'/g, "''")}'`

/** Where clauses for numbers in a field, a hundred at a time. */
export function inClauses (field: string, pins: string[], size = 100): string[] {
  const out: string[] = []
  for (let i = 0; i < pins.length; i += size) out.push(`${field} IN (${pins.slice(i, i + size).map(quote).join(',')})`)
  return out
}
