// Kept free of esri modules so the unit tests can load it.
/** The smallest box holding everything that isn't (nearly) white; the whole image if it is all white. */
export function inkBox ({ data, width, height }: { data: Uint8ClampedArray, width: number, height: number }): { x: number, y: number, w: number, h: number } {
  let x0 = width, y0 = height, x1 = -1, y1 = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i] < 240 || data[i + 1] < 240 || data[i + 2] < 240) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return { x: 0, y: 0, w: width, h: height }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}
