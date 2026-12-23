// Kept apart from parcels.ts: settings must not import esri modules, because the editor page does not have them.
export type Unit = 'feet' | 'yards' | 'meters' | 'kilometers' | 'miles'
export const UNITS: Unit[] = ['feet', 'yards', 'meters', 'kilometers', 'miles']

const ONE: Record<Unit, string> = { feet: 'Foot', yards: 'Yard', meters: 'Meter', kilometers: 'Kilometer', miles: 'Mile' }
/** "200 Feet", "1.5 Miles", "1 Mile": the buffer distance as the report's legend shows it. */
export function distanceText (distance: number, unit: Unit): string {
  const n = Number(distance.toFixed(4))
  const name = n === 1 ? ONE[unit] : unit.charAt(0).toUpperCase() + unit.slice(1)
  return `${n.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${name}`
}
