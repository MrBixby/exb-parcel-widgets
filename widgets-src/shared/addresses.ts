/** Which layer field holds each part of a parcel's two addresses. */
export interface AddressFields {
  parcel: string
  ownerName: string
  careOf: string
  ownerStreet: string
  ownerCity: string
  ownerState: string
  ownerZip: string
  siteAddress: string
  siteCity: string
  siteState: string
  siteZip: string
}

/** Name shown in settings, and whether the field may be left out. */
export const FIELD_INFO: Array<[keyof AddressFields, string, boolean]> = [
  ['parcel', 'Parcel number', false],
  ['ownerName', 'Owner name', false],
  ['careOf', 'Owner care of', true],
  ['ownerStreet', 'Owner street', false],
  ['ownerCity', 'Owner city', false],
  ['ownerState', 'Owner state', false],
  ['ownerZip', 'Owner ZIP', false],
  ['siteAddress', 'Property address', false],
  ['siteCity', 'Property city', false],
  ['siteState', 'Property state', true],
  ['siteZip', 'Property ZIP', false]
]

export interface Address {
  parcel: string
  name: string
  careOf: string
  address: string
  city: string
  state: string
  zip: string
}

type Attrs = Record<string, unknown>

const text = (v: unknown): string => v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim()

export function formatZip (v: unknown): string {
  const raw = typeof v === 'number' ? String(v).padStart(5, '0') : text(v)
  if (/^[0-]*$/.test(raw)) return ''
  const digits = raw.replace(/[\s-]/g, '')
  if (/^\d{9}$/.test(digits)) return digits.endsWith('0000') ? digits.slice(0, 5) : `${digits.slice(0, 5)}-${digits.slice(5)}`
  // Text fields can lose a leading zero, as in 6810 for 06810.
  return /^\d{3,5}$/.test(digits) ? digits.padStart(5, '0') : raw
}

export function ownerAddress (attrs: Attrs, f: AddressFields): Address {
  return {
    parcel: text(attrs[f.parcel]),
    name: text(attrs[f.ownerName]),
    careOf: f.careOf ? text(attrs[f.careOf]) : '',
    address: text(attrs[f.ownerStreet]),
    city: text(attrs[f.ownerCity]),
    state: text(attrs[f.ownerState]),
    zip: formatZip(attrs[f.ownerZip])
  }
}

export function siteAddress (attrs: Attrs, f: AddressFields, defaultState: string, name = text(attrs[f.ownerName])): Address {
  return {
    parcel: text(attrs[f.parcel]),
    name,
    careOf: '',
    address: text(attrs[f.siteAddress]),
    city: text(attrs[f.siteCity]),
    state: (f.siteState && text(attrs[f.siteState])) || defaultState,
    zip: formatZip(attrs[f.siteZip])
  }
}

/** The address block as printed on a label, without the name: care of, street, then city, state and ZIP. */
export function placeLines (a: Address): string[] {
  // A default state alone is not an address.
  const place = a.city || a.zip ? [a.city, [a.state, a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ') : ''
  return [a.careOf, a.address, place].filter(Boolean)
}
