import { ownerAddress, placeLines, siteAddress, type Address } from '../../../shared/addresses'
import type { Config } from '../config'

export type Audience = 'owner' | 'property' | 'resident' | 'both'
export const AUDIENCES: Array<[Audience, string]> = [
  ['owner', "Owner, at the owner's mailing address"],
  ['property', 'Owner, at the property address'],
  ['resident', 'Current resident, at the property address'],
  ['both', 'Owner and current resident']
]

/** An address to write to. deliverable is false when there is no street address or house number. */
export interface Recipient extends Address { deliverable: boolean }

export interface Mailing extends Recipient {
  parcels: string[]
  lines: string[]
  /** ok: full address. incomplete: printed, but something is missing. none: nowhere to deliver to. */
  status: 'ok' | 'incomplete' | 'none'
}

// "5113 EAST DE AVENUE" and "5113 E DE AVE" are the same place.
const SHORT: Record<string, string> = {
  NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W', NORTHEAST: 'NE', NORTHWEST: 'NW', SOUTHEAST: 'SE', SOUTHWEST: 'SW',
  AVENUE: 'AVE', AV: 'AVE', STREET: 'ST', ROAD: 'RD', DRIVE: 'DR', LANE: 'LN', COURT: 'CT', CIRCLE: 'CIR',
  BOULEVARD: 'BLVD', PLACE: 'PL', TERRACE: 'TER', TRAIL: 'TRL', PARKWAY: 'PKWY', HIGHWAY: 'HWY', POINT: 'PT',
  SQUARE: 'SQ', COVE: 'CV', APARTMENT: 'APT'
}
const streetKey = (s: string): string =>
  s.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map(w => SHORT[w] ?? w).join(' ')

export function samePlace (a: Address, b: Address): boolean {
  if (!a.address || streetKey(a.address) !== streetKey(b.address)) return false
  const x = a.zip.slice(0, 5), y = b.zip.slice(0, 5)
  return !x || !y || x === y || a.city.toUpperCase() === b.city.toUpperCase()
}

/** Who to write to for one parcel: one address, or up to two for "both". */
export function recipients (attrs: Record<string, unknown>, config: Config, audience: Audience): Recipient[] {
  const site = (name?: string): Recipient => {
    const a = siteAddress(attrs, config.addressFields, config.siteDefaultState, name)
    // Vacant land is often recorded as just a street name.
    return { ...a, deliverable: /^\d*[1-9]/.test(a.address) }
  }
  if (audience === 'property') return [site()]
  const resident = site(config.residentName)
  if (audience === 'resident') return [resident]
  const a = ownerAddress(attrs, config.addressFields)
  const owner = { ...a, deliverable: !!a.address }
  // An owner who gets mail at the property already covers it.
  return audience === 'owner' || samePlace(owner, resident) ? [owner] : [owner, resident]
}

function toMailing (a: Recipient): Mailing {
  const status = !a.deliverable ? 'none' : (a.name && a.city && a.state && a.zip) ? 'ok' : 'incomplete'
  return { ...a, parcels: a.parcel ? [a.parcel] : [], lines: [a.name, ...placeLines(a)].filter(Boolean), status }
}

/** Merges identical addresses when asked. Undeliverable ones are never merged or dropped. */
export function toMailings (list: Recipient[], mergeDuplicates: boolean): Mailing[] {
  const out: Mailing[] = []
  const seen = new Map<string, Mailing>()
  for (const a of list) {
    const m = toMailing(a)
    if (mergeDuplicates && m.status !== 'none') {
      const key = m.lines.join('|').toUpperCase()
      const first = seen.get(key)
      if (first) {
        first.parcels.push(...m.parcels)
        continue
      }
      seen.set(key, m)
    }
    out.push(m)
  }
  return out
}

const STATUS = { ok: 'OK', incomplete: 'Incomplete address', none: 'No mailing address' }

export function toCsv (mailings: Mailing[]): string {
  const cell = (s: string): string => /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  const rows = [['Name', 'Care Of', 'Address', 'City', 'State', 'ZIP', 'Parcel Numbers', 'Status']]
  for (const m of mailings) rows.push([m.name, m.careOf, m.address, m.city, m.state, m.zip, m.parcels.join('; '), STATUS[m.status]])
  return '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n'
}
