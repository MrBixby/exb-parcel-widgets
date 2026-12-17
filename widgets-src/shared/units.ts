// Kept apart from parcels.ts: settings must not import esri modules, because the editor page does not have them.
export type Unit = 'feet' | 'yards' | 'meters' | 'kilometers' | 'miles'
export const UNITS: Unit[] = ['feet', 'yards', 'meters', 'kilometers', 'miles']
