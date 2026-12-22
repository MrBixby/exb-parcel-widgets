const SQ_M_PER_ACRE = 4046.8564224

/**
 * The parcel's area in acres, from its outline (shoelace formula on each ring; holes count negative).
 * Close enough for choosing how much area to show around it, not for anything official.
 */
export function shapeAcres (shapes: any[]): number {
  let total = 0
  for (const g of shapes) {
    const sr = g?.spatialReference
    let planar = 0
    for (const ring of g?.rings ?? []) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) planar += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1])
    }
    planar = Math.abs(planar) / 2 // the sign only says which way the rings run
    const y = g.extent?.center?.y ?? 0
    let sqm: number
    if (sr?.isWebMercator) {
      const lat = Math.atan(Math.sinh(y / 6378137)) // Web Mercator stretches area by 1 / cos(latitude) squared
      sqm = planar * Math.cos(lat) ** 2
    } else if (sr?.isGeographic) {
      sqm = planar * (111320 ** 2) * Math.cos(y * Math.PI / 180)
    } else {
      sqm = planar * (sr?.metersPerUnit ?? 1) ** 2
    }
    total += sqm
  }
  return total / SQ_M_PER_ACRE
}
