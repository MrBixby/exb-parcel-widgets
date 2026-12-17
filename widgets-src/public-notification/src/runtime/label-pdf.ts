/** Small PDF writer for label sheets. Uses the built-in Helvetica font, so nothing is embedded or downloaded. */

export interface LabelFormat {
  id: string
  name: string
  across: number
  down: number
  /** Dimensions are inches, copied from the Web AppBuilder app's label settings. */
  left: number
  top: number
  width: number
  height: number
  gapX: number
  /** Largest font size in points. Text shrinks from here to fit. */
  fontSize: number
}

export const LABEL_FORMATS: LabelFormat[] = [
  { id: '60', name: '1 x 2-5/8 in, 30 per page (Avery *60)', across: 3, down: 10, left: 0.1875, top: 0.5, width: 2.625, height: 1, gapX: 0.125, fontSize: 11 },
  { id: '61', name: '1 x 4 in, 20 per page (Avery *61)', across: 2, down: 10, left: 0.15625, top: 0.47637821, width: 4, height: 1.0025, gapX: 0.1875, fontSize: 11 },
  { id: '62', name: '1-1/3 x 4 in, 14 per page (Avery *62)', across: 2, down: 7, left: 0.15625, top: 0.81889808, width: 4, height: 1.3352, gapX: 0.1875, fontSize: 11 },
  { id: '63', name: '2 x 4 in, 10 per page (Avery *63)', across: 2, down: 5, left: 0.15625, top: 0.5, width: 4, height: 2, gapX: 0.1875, fontSize: 12 },
  { id: '64', name: '3-1/3 x 4 in, 6 per page (Avery *64)', across: 2, down: 3, left: 0.15625, top: 0.4724412, width: 4, height: 3.342, gapX: 0.1875, fontSize: 14 },
  { id: '67', name: '1/2 x 1-3/4 in, 80 per page (Avery *67)', across: 4, down: 20, left: 0.307086375, top: 0.4724412, width: 1.75, height: 0.50155, gapX: 0.29527575, fontSize: 8 },
  { id: '95', name: '2/3 x 1-3/4 in, 60 per page (Avery *95)', across: 4, down: 15, left: 0.28936983, top: 0.53937037, width: 1.75, height: 0.6605, gapX: 0.30708678, fontSize: 8 }
]

const PAGE_W = 612
const PAGE_H = 792
const INSET = 0.1 * 72
const LEADING = 1.15
const MIN_SIZE = 4.5

// Helvetica advance widths for characters 32-126, in 1/1000 em.
const WIDTHS = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584]

const stripAccents = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Reduces text to characters the built-in font can draw. */
function encodable (s: string): string {
  return s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, c => {
      const plain = stripAccents(c)
      return /^[\x20-\x7E]+$/.test(plain) ? plain : '?'
    })
}

export function textWidth (s: string, size: number): number {
  let w = 0
  for (const c of stripAccents(s)) w += WIDTHS[c.charCodeAt(0) - 32] ?? 667
  return w * size / 1000
}

function wrap (line: string, size: number, maxW: number): string[] {
  const out: string[] = []
  let cur = ''
  for (const word of line.split(' ')) {
    const next = cur ? `${cur} ${word}` : word
    if (cur && textWidth(next, size) > maxW) {
      out.push(cur)
      cur = word
    } else {
      cur = next
    }
  }
  if (cur) out.push(cur)
  return out
}

/** Finds the largest size at which every line fits, preferring unwrapped text down to 80% of full size. */
export function fit (lines: string[], maxW: number, maxH: number, maxSize: number): { size: number, lines: string[] } {
  const fits = (ls: string[], size: number): boolean =>
    ls.length * size * LEADING <= maxH && ls.every(l => textWidth(l, size) <= maxW)
  for (let size = maxSize; size >= maxSize * 0.8; size -= 0.25) {
    if (fits(lines, size)) return { size, lines }
  }
  for (let size = maxSize; size >= MIN_SIZE; size -= 0.25) {
    const wrapped = lines.flatMap(l => wrap(l, size, maxW))
    if (fits(wrapped, size)) return { size, lines: wrapped }
  }
  // Extremely long text: scale below the minimum instead of cutting off part of an address.
  const widest = Math.max(...lines.map(l => textWidth(l, 1)))
  return { size: Math.min(MIN_SIZE, maxW / widest, maxH / (lines.length * LEADING)), lines }
}

/** Lays out one label. Widths and heights exclude the margin inside the label's edges. */
function layout (raw: string[], f: LabelFormat): { size: number, lines: string[] } {
  return fit(raw.map(encodable), f.width * 72 - 2 * INSET, f.height * 72 - INSET, f.fontSize)
}

/** Counts labels whose text must shrink below 6 points, which is hard to read. */
export function countTiny (labels: string[][], f: LabelFormat): number {
  return labels.filter(l => layout(l, f).size < 6).length
}

/** first: the label position to start printing at, counting from 1, so a partly used sheet can be finished. */
export function labelPdf (list: string[][], f: LabelFormat, first = 1): Uint8Array {
  const perPage = f.across * f.down
  const labels: string[][] = [...Array.from({ length: first - 1 }, () => []), ...list]
  const pages: string[] = []
  for (let start = 0; start < labels.length; start += perPage) {
    const ops = ['BT']
    labels.slice(start, start + perPage).forEach((raw, i) => {
      if (!raw.length) return
      const h = f.height * 72
      const x = (f.left + (i % f.across) * (f.width + f.gapX)) * 72 + INSET
      const top = PAGE_H - (f.top + Math.floor(i / f.across) * f.height) * 72
      const { size, lines } = layout(raw, f)
      let y = top - (h - lines.length * size * LEADING) / 2 - size * 0.9
      ops.push(`/F1 ${size.toFixed(2)} Tf`)
      for (const line of lines) {
        ops.push(`1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${line.replace(/[\\()]/g, '\\$&')}) Tj`)
        y -= size * LEADING
      }
    })
    ops.push('ET')
    pages.push(ops.join('\n'))
  }

  const objects = [
    // PrintScaling None asks the viewer to print at 100% so labels line up.
    '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  ]
  pages.forEach((content, i) => {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`)
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
  })
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((body, i) => {
    const at = pdf.length
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
    return at
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  pdf += offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  // Every character is one Latin-1 byte, so string offsets equal byte offsets.
  return Uint8Array.from(pdf as Iterable<any>, (c: string) => c.charCodeAt(0))
}
