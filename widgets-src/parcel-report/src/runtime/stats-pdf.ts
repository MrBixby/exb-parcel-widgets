// Draws the "advanced parcel statistics" pages into a report. Charts are drawn with the PDF's own lines and shapes.
import type { jsPDF } from 'jspdf'
import { OWNER_TYPES, type CountRow, type MetricRow, type ParcelStats, type Summary } from './stats'

// Letter portrait, in inches, as in the rest of the report.
const M = 0.5, W = 7.5, BOTTOM = 10.1, TOP = 0.6
type RGB = [number, number, number]
const INK: RGB = [25, 25, 25], INK2: RGB = [102, 102, 102], GRID: RGB = [231, 231, 231], AXIS: RGB = [194, 194, 194]
const HEAD: RGB = [198, 217, 236], TILE: RGB = [242, 246, 250]
// Categorical colors in a fixed order, checked to stay apart for colorblind readers.
const SERIES: RGB[] = [[37, 125, 224], [244, 114, 48], [0, 184, 148], [242, 166, 0], [238, 127, 172]]
const BOX_FILL: RGB = [157, 200, 247], BOX_DARK: RGB = [23, 87, 172]
const GAP = 0.02

const money = (v: number): string => !Number.isFinite(v) ? 'N/A' : `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`
const compactMoney = (v: number): string => {
  const a = Math.abs(v)
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`
  if (a >= 1e6) return `$${(v / 1e6).toFixed(1)}M`
  if (a >= 1e4) return `$${(v / 1e3).toFixed(0)}K`
  return money(v)
}
const pct = (v: number, digits = 1): string => !Number.isFinite(v) ? 'N/A' : `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`
const share = (part: number, whole: number, digits = 1): string => whole > 0 ? `${(part / whole * 100).toFixed(digits)}%` : 'N/A'
const acres = (v: number): string => !Number.isFinite(v) ? 'N/A' : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const count = (v: number): string => v.toLocaleString('en-US')
const plural = (n: number, one: string, many = one + 's'): string => `${count(n)} ${n === 1 ? one : many}`

/** Adds the statistics pages, starting on a new page. */
export function statsPages (doc: jsPDF, s: ParcelStats): void {
  let y = 0
  const font = (style: 'bold' | 'normal', size: number, color: RGB = INK): void => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color) }
  const newPage = (): void => { doc.addPage(); y = TOP }
  const room = (h: number): void => { if (y + h > BOTTOM) newPage() }
  const heading = (title: string, caption?: string): void => {
    // A heading never ends a page: it keeps room for its caption and the start of what follows.
    room(caption ? 1.7 : 1.4)
    font('bold', 12)
    doc.text(title, M, y + 0.17)
    y += 0.27
    if (caption) {
      font('normal', 8, INK2)
      const lines: string[] = doc.splitTextToSize(caption, W)
      doc.text(lines, M, y + 0.06, { lineHeightFactor: 1.25 })
      y += lines.length * 0.14 + 0.06
    }
    y += 0.06
  }
  const legend = (labels: string[], colors: RGB[]): void => {
    let x = M
    font('normal', 7.5, INK2)
    labels.forEach((l, i) => {
      doc.setFillColor(...colors[i])
      doc.roundedRect(x, y + 0.02, 0.14, 0.1, 0.02, 0.02, 'F')
      doc.text(l, x + 0.19, y + 0.11)
      x += 0.19 + doc.getTextWidth(l) + 0.25
    })
    y += 0.22
  }

  /** Horizontal bars, stacked when a row has several parts. Returns nothing; moves y down. */
  const bars = (rows: Array<{ label: string, parts: number[], note: string }>, colors: RGB[], labelW = 1.5, noteW = 1.35): void => {
    const plotW = W - labelW - noteW - 0.1
    const max = Math.max(1, ...rows.map(r => r.parts.reduce((a, b) => a + b, 0)))
    const rowH = 0.24, barH = 0.14
    room(rows.length * rowH + 0.15)
    const x0 = M + labelW
    rows.forEach((r, i) => {
      const top = y + i * rowH
      font('normal', 8)
      doc.text(r.label, x0 - 0.08, top + rowH / 2 + 0.04, { align: 'right' })
      let x = x0
      const total = r.parts.reduce((a, b) => a + b, 0)
      const drawn = r.parts.map((p, k) => ({ p, k })).filter(o => o.p > 0)
      drawn.forEach((o, j) => {
        const w = o.p / max * plotW
        const last = j === drawn.length - 1
        doc.setFillColor(...colors[o.k])
        const segW = Math.max(w - (last ? 0 : GAP), 0.005)
        // Rounded at the data end only; square against the baseline and between parts.
        if (last && segW > 0.06) {
          doc.roundedRect(x, top + (rowH - barH) / 2, segW, barH, 0.03, 0.03, 'F')
          doc.rect(x, top + (rowH - barH) / 2, Math.min(0.04, segW / 2), barH, 'F')
        } else doc.rect(x, top + (rowH - barH) / 2, segW, barH, 'F')
        x += w
      })
      font('normal', 8)
      doc.text(r.note, x0 + total / max * plotW + 0.07, top + rowH / 2 + 0.04)
    })
    doc.setDrawColor(...AXIS)
    doc.setLineWidth(0.01)
    doc.line(x0, y, x0, y + rows.length * rowH)
    y += rows.length * rowH + 0.15
  }

  /** Vertical bars for an ordered set of bins, one color. */
  const columns = (bins: Array<{ label: string, n: number }>, h = 1.5): void => {
    room(h + 0.45)
    const total = bins.reduce((a, b) => a + b.n, 0)
    const max = Math.max(1, ...bins.map(b => b.n))
    const slot = W / bins.length, barW = Math.min(0.6, slot * 0.62)
    const base = y + h
    doc.setDrawColor(...GRID)
    doc.setLineWidth(0.006)
    for (let k = 1; k <= 3; k++) doc.line(M, base - h * k / 3.4, M + W, base - h * k / 3.4)
    bins.forEach((b, i) => {
      const cx = M + slot * (i + 0.5), bh = b.n / max * (h - 0.25)
      if (bh > 0) {
        doc.setFillColor(...SERIES[0])
        if (bh > 0.06) { doc.roundedRect(cx - barW / 2, base - bh, barW, bh, 0.03, 0.03, 'F'); doc.rect(cx - barW / 2, base - Math.min(0.04, bh / 2), barW, Math.min(0.04, bh / 2), 'F') } else doc.rect(cx - barW / 2, base - bh, barW, bh, 'F')
      }
      font('bold', 8)
      doc.text(count(b.n), cx, base - bh - 0.1, { align: 'center' })
      font('normal', 7, INK2)
      doc.text(share(b.n, total, 0), cx, base - bh - 0.1 - 0.13, { align: 'center' })
      font('normal', 7.5)
      doc.text(doc.splitTextToSize(b.label, slot - 0.06), cx, base + 0.16, { align: 'center', lineHeightFactor: 1.15 })
    })
    doc.setDrawColor(...AXIS)
    doc.setLineWidth(0.01)
    doc.line(M, base, M + W, base)
    y = base + 0.45
  }

  /** Box plots on one shared axis: box from the 25th to the 75th percentile, line at the median, whiskers from the 5th to the 95th. */
  const boxes = (rows: Array<{ label: string, s: Summary }>, fmt: (v: number) => string, labelW = 1.5, noteW = 1.5): void => {
    const rowH = 0.32, plotW = W - labelW - noteW - 0.1, x0 = M + labelW
    room(rows.length * rowH + 0.5)
    let lo = Math.min(0, ...rows.map(r => r.s.p5)), hi = Math.max(0, ...rows.map(r => r.s.p95))
    if (hi - lo < 1e-9) { lo -= 1; hi += 1 }
    const pad = (hi - lo) * 0.05; lo -= pad; hi += pad
    const X = (v: number): number => x0 + (v - lo) / (hi - lo) * plotW
    const step = niceStep((hi - lo) / 5)
    doc.setLineWidth(0.006)
    font('normal', 7, INK2)
    for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) {
      doc.setDrawColor(...(Math.abs(t) < 1e-9 ? AXIS : GRID))
      doc.line(X(t), y, X(t), y + rows.length * rowH)
      doc.text(fmt(Math.abs(t) < 1e-9 ? 0 : t), X(t), y + rows.length * rowH + 0.14, { align: 'center' })
    }
    rows.forEach((r, i) => {
      const cy = y + i * rowH + rowH / 2, bh = 0.15
      font('normal', 8)
      doc.text(r.label, x0 - 0.08, cy + 0.03, { align: 'right' })
      doc.setDrawColor(...BOX_DARK)
      doc.setLineWidth(0.012)
      doc.line(X(r.s.p5), cy, X(r.s.p25), cy)
      doc.line(X(r.s.p75), cy, X(r.s.p95), cy)
      doc.line(X(r.s.p5), cy - 0.05, X(r.s.p5), cy + 0.05)
      doc.line(X(r.s.p95), cy - 0.05, X(r.s.p95), cy + 0.05)
      doc.setFillColor(...BOX_FILL)
      doc.rect(X(r.s.p25), cy - bh / 2, Math.max(X(r.s.p75) - X(r.s.p25), 0.01), bh, 'FD')
      doc.setLineWidth(0.025)
      doc.line(X(r.s.median), cy - bh / 2, X(r.s.median), cy + bh / 2)
      font('normal', 7.5)
      doc.text(`median ${fmt(r.s.median)} (n=${count(r.s.n)})`, x0 + plotW + 0.1, cy + 0.03)
    })
    y += rows.length * rowH + 0.32
  }

  interface Col { head: string, w: number, align?: 'left' | 'right' }
  /** A table that carries on to the next page, repeating its header. bold: rows to print in bold, such as totals. */
  const table = (cols: Col[], rows: string[][], bold = new Set<number>(), size = 8): void => {
    const scale = W / cols.reduce((a, c) => a + c.w, 0)
    const ws = cols.map(c => c.w * scale)
    const xs = ws.map((_, i) => M + ws.slice(0, i).reduce((a, b) => a + b, 0))
    const cell = (text: string, i: number, top: number): void => {
      const right = cols[i].align === 'right'
      doc.text(text, right ? xs[i] + ws[i] - 0.06 : xs[i] + 0.06, top, { align: right ? 'right' : 'left' })
    }
    const header = (): void => {
      font('bold', size)
      const lines = cols.map(c => doc.splitTextToSize(c.head, ws[cols.indexOf(c)] - 0.1) as string[])
      const h = 0.09 + 0.13 * Math.max(...lines.map(l => l.length))
      doc.setFillColor(...HEAD)
      doc.rect(M, y, W, h, 'F')
      lines.forEach((l, i) => { const right = cols[i].align === 'right'; doc.text(l, right ? xs[i] + ws[i] - 0.06 : xs[i] + 0.06, y + 0.15, { align: right ? 'right' : 'left', lineHeightFactor: 1.15 }) })
      y += h
    }
    room(0.3 + Math.min(rows.length, 3) * 0.2)
    header()
    rows.forEach((r, n) => {
      const h = 0.2
      if (y + h > BOTTOM) { newPage(); header() }
      font(bold.has(n) ? 'bold' : 'normal', size)
      r.forEach((t, i) => { cell(t, i, y + 0.14) })
      y += h
      doc.setDrawColor(...GRID)
      doc.setLineWidth(0.006)
      doc.line(M, y, M + W, y)
    })
    y += 0.2
  }

  const note = (text: string): void => {
    font('normal', 7.5, INK2)
    const lines: string[] = doc.splitTextToSize(text, W)
    room(lines.length * 0.13 + 0.05)
    doc.text(lines, M, y + 0.02, { lineHeightFactor: 1.25 })
    y += lines.length * 0.13 + 0.12
  }

  const tile = (x: number, top: number, w: number, label: string, value: string, sub: string): void => {
    doc.setFillColor(...TILE)
    doc.roundedRect(x, top, w, 0.82, 0.06, 0.06, 'F')
    font('normal', 7.5, INK2)
    doc.text(label, x + 0.12, top + 0.2)
    font('bold', 17)
    doc.text(value, x + 0.12, top + 0.5)
    font('normal', 7.5, INK2)
    doc.text(doc.splitTextToSize(sub, w - 0.2)[0] ?? '', x + 0.12, top + 0.7)
  }

  const prior = s.taxYear - 1
  const improved = s.groups.reduce((a, g) => a + g.improved, 0), vacant = s.groups.reduce((a, g) => a + g.vacant, 0)

  // ---------- Overview ----------
  newPage()
  font('bold', 15)
  doc.text('Parcel Statistics', M, y + 0.2)
  font('normal', 9, INK2)
  doc.text(`${plural(s.n, 'parcel')} in this report  ·  ${s.taxYear} tax roll`, M, y + 0.42)
  y += 0.62

  const tileW = (W - 0.3) / 3
  const tiles: Array<[string, string, string]> = [
    ['Parcels', count(s.n), `${count(improved)} improved · ${count(vacant)} vacant land${s.unclassified ? ` · ${count(s.unclassified)} unclassified` : ''}`],
    ['Acres', s.has.acres ? acres(s.totals.acres) : 'N/A', s.has.acres && s.n ? `${acres(s.totals.acres / s.n)} acres per parcel on average` : ''],
    [`Taxable value, ${s.taxYear}`, compactMoney(s.totals.taxable), s.has.priorTaxable ? `${pct((s.totals.taxable - s.totals.priorTaxable) / s.totals.priorTaxable * 100)} from ${prior}` : ''],
    [`SEV, ${s.taxYear}`, compactMoney(s.totals.sev), s.has.priorSev ? `${pct((s.totals.sev - s.totals.priorSev) / s.totals.priorSev * 100)} from ${prior}` : ''],
    ['Tax-exempt parcels', count(s.exempt.n), `${share(s.exempt.n, s.n)} of parcels${s.has.acres ? ` · ${acres(s.exempt.acres)} acres` : ''}`],
    ['Full homestead (100% PRE)', s.has.pre ? count(s.pre.filter(p => p.level >= 100).reduce((a, p) => a + p.n, 0)) : 'N/A', s.has.pre ? `${share(s.pre.filter(p => p.level >= 100).reduce((a, p) => a + p.n, 0), s.n)} of parcels` : '']
  ]
  tiles.forEach(([l, v, sub], i) => { tile(M + (i % 3) * (tileW + 0.15), y + Math.floor(i / 3) * 0.95, tileW, l, v, sub) })
  y += 2.05

  if (s.groups.length) {
    heading('Parcels by property class', 'Improved includes condominiums, buildings on leased land and common elements. Vacant is vacant land (class codes ending in 02).')
    legend(['Improved', 'Vacant land'], SERIES)
    bars(s.groups.map(g => ({ label: g.label, parts: [g.improved, g.vacant], note: `${count(g.improved + g.vacant)} (${share(g.improved + g.vacant, s.n)})` })), SERIES)
    const totalTaxable = s.totals.taxable
    table([
      { head: 'Class', w: 1.3 }, { head: 'Improved', w: 0.8, align: 'right' }, { head: 'Vacant', w: 0.8, align: 'right' }, { head: 'Parcels', w: 0.8, align: 'right' },
      { head: 'Share of parcels', w: 0.9, align: 'right' }, { head: 'Acres', w: 0.9, align: 'right' }, { head: 'Share of acres', w: 0.9, align: 'right' }, { head: `Share of ${s.taxYear} taxable value`, w: 1.1, align: 'right' }
    ], [
      ...s.groups.map(g => [g.label, count(g.improved), count(g.vacant), count(g.improved + g.vacant), share(g.improved + g.vacant, s.n), acres(g.acres), share(g.acres, s.totals.acres), share(g.taxable, totalTaxable)]),
      ...(s.unclassified ? [['Unclassified', '', '', count(s.unclassified), share(s.unclassified, s.n), '', '', '']] : []),
      ['All parcels', count(improved), count(vacant), count(s.n), '100%', acres(s.totals.acres), '100%', '100%']
    ], new Set([s.groups.length + (s.unclassified ? 1 : 0)]))
  }

  heading('Tax-exempt parcels', 'Parcels with a property class but no SEV and no taxable value, such as public land, schools, churches and conservancies. Owner types are read from owner names.')
  if (s.exempt.n) {
    const types = OWNER_TYPES.filter(t => s.exempt.byOwner[t] > 0)
    bars(types.map(t => ({ label: t, parts: [s.exempt.byOwner[t]], note: `${count(s.exempt.byOwner[t])} (${share(s.exempt.byOwner[t], s.exempt.n)})` })), SERIES)
  } else note('None of the parcels in this report are tax-exempt.')

  // ---------- Homestead and housing ----------
  if (s.has.pre && s.pre.length) {
    newPage()
    heading('Principal residence exemption (PRE)', `How much of each parcel is exempt from school operating taxes as an owner's principal residence. ${s.preMissing ? `${plural(s.preMissing, 'parcel has', 'parcels have')} no PRE value and ${s.preMissing === 1 ? 'is' : 'are'} left out.` : ''}`)
    // Many partial levels are grouped in the chart; the table lists each one.
    const grouped = s.pre.length > 8
      ? [['0%', (l: number) => l === 0], ['1 to 49%', (l: number) => l > 0 && l < 50], ['50%', (l: number) => l === 50], ['51 to 99%', (l: number) => l > 50 && l < 100], ['100%', (l: number) => l >= 100]] as Array<[string, (l: number) => boolean]>
      : s.pre.map(p => [`${p.level}%`, (l: number) => l === p.level] as [string, (l: number) => boolean])
    const withPre = s.pre.reduce((a, p) => a + p.n, 0)
    bars(grouped.map(([label, test]) => { const n = s.pre.filter(p => test(p.level)).reduce((a, p) => a + p.n, 0); return { label: `PRE ${label}`, parts: [n], note: `${count(n)} (${share(n, s.n)})` } }).filter(r => r.parts[0] > 0), SERIES)
    const half = Math.ceil(s.pre.length / 2)
    const preRows = s.pre.map(p => [`${p.level}%`, count(p.n), share(p.n, s.n), share(p.n, withPre)])
    const sideBySide = preRows.length > 6 ? preRows.slice(0, half).map((r, i) => [...r, ...(preRows[half + i] ?? ['', '', '', ''])]) : preRows
    const cols: Array<{ head: string, w: number, align?: 'left' | 'right' }> = [{ head: 'PRE level', w: 0.8 }, { head: 'Parcels', w: 0.8, align: 'right' }, { head: 'Share of all parcels', w: 1, align: 'right' }, { head: 'Share with a PRE value', w: 1.15, align: 'right' }]
    table(preRows.length > 6 ? [...cols, ...cols] : cols, sideBySide)
  }

  if (s.housing.n) {
    const h = s.housing
    heading('Improved residential parcels: ownership and occupancy', `${plural(h.n, 'taxable improved residential parcel')}. Owner types are read from owner names, so they are estimates. An owner whose mailing address matches the property address is a sign the owner lives there.`)
    const types = OWNER_TYPES.filter(t => h.owners[t] > 0)
    legend(types, SERIES.slice(0, types.length))
    bars([{ label: 'Owner type', parts: types.map(t => h.owners[t]), note: '' }], SERIES.slice(0, types.length), 1.2, 0.2)
    font('normal', 7.5, INK2)
    // Direct labels under the bar, one per owner type.
    doc.text(types.map(t => `${t} ${share(h.owners[t], h.n)}`).join('    '), M + 1.2, y - 0.08)
    y += 0.1
    table([{ head: 'Measure', w: 3.4 }, { head: 'Parcels', w: 1, align: 'right' }, { head: 'Share of improved residential', w: 1.6, align: 'right' }], [
      ['Owner mailing address is the property', count(h.sameAddress), share(h.sameAddress, h.n)],
      ['Owner mailing address is elsewhere (absentee owner)', count(h.n - h.sameAddress), share(h.n - h.sameAddress, h.n)],
      ['Owner mailing address is out of state', count(h.outOfState), share(h.outOfState, h.n)],
      ...(s.has.pre ? [['100% principal residence exemption', count(h.fullPre), share(h.fullPre, h.n)]] : []),
      ['Owned by a business (LLC, corporation and similar)', count(h.owners.Business), share(h.owners.Business, h.n)]
    ])
    if (s.has.acres) {
      heading('Lot sizes, improved residential parcels (acres)')
      columns(h.lotSizes)
    }
  }

  if (s.vacantLand.length && s.has.acres) {
    heading('Vacant land', 'Vacant parcels by class: a starting point for where new homes or businesses could go. Zoning, wetlands, floodplain and utilities are not considered here.')
    table([{ head: 'Class', w: 1.4 }, { head: 'Vacant parcels', w: 1, align: 'right' }, { head: 'Total acres', w: 1, align: 'right' }, { head: 'Median acres', w: 1, align: 'right' }, { head: '1 acre or more', w: 1, align: 'right' }, { head: '5 acres or more', w: 1, align: 'right' }],
      s.vacantLand.map(v => [v.label, count(v.n), acres(v.acres), acres(v.median), count(v.oneAcre), count(v.fiveAcres)]))
  }

  // ---------- Values ----------
  if (s.has.sev && s.has.priorSev && s.changeByGroup.length) {
    newPage()
    heading(`SEV change, ${prior} to ${s.taxYear}`, 'SEV follows the market, so this is the clearest view of value trends. Each parcel with an SEV in both years, by class (exempt parcels left out). Box: middle half of parcels; line in the box: median; whiskers: 5th to 95th percentile.')
    boxes(s.changeByGroup, v => pct(v, Math.abs(v) < 10 ? 1 : 0).replace('+0.0%', '0%'))
  }
  if (s.has.taxable && s.has.priorTaxable && s.taxableChangeN) {
    heading(`Taxable value change, ${prior} to ${s.taxYear}`, `${plural(s.taxableChangeN, 'parcel')} with a taxable value both years. Under Proposal A, taxable value rises each year by no more than inflation or 5%, whichever is less, so most parcels move by the same small amount. Larger increases usually mean a sale (the cap comes off), new construction or a split.`)
    columns(s.taxableChange, 1.35)
  }
  if (s.has.taxable && s.has.sev && s.capRatioN) {
    heading('Taxable value as a share of SEV', `${plural(s.capRatioN, 'parcel')} with both above 0. Parcels at 100% have no capped gap, which usually means a recent sale, new construction or new division. Lower shares mean long-held, capped property.`)
    columns(s.capRatio, 1.35)
  }

  if (s.valueTables.length) {
    newPage()
    heading('Summary statistics by class', 'n is the number of parcels with a value. Values leave out tax-exempt parcels; percent changes leave out parcels with no value the year before. SD is the sample standard deviation.')
    const fmt = (r: MetricRow, v: number): string => r.unit === 'money' ? money(v) : r.unit === 'percent' ? pct(v) : acres(v)
    for (const t of s.valueTables) {
      room(0.25 + 0.3 + t.rows.length * 0.2 + 0.2)
      font('bold', 9.5)
      doc.text(`${t.label}, ${t.kind.toLowerCase()}`, M, y + 0.13)
      font('normal', 8, INK2)
      doc.text(`${plural(t.n, 'parcel')} · ${share(t.n, s.n)} of the report`, M + W, y + 0.13, { align: 'right' })
      y += 0.22
      table([{ head: 'Measure', w: 1.45 }, { head: 'n', w: 0.5, align: 'right' }, { head: 'Median', w: 1.1, align: 'right' }, { head: 'Mean', w: 1.1, align: 'right' }, { head: 'Min', w: 1.1, align: 'right' }, { head: 'Max', w: 1.1, align: 'right' }, { head: 'SD', w: 1.1, align: 'right' }],
        t.rows.map(r => r.s ? [r.label, count(r.s.n), fmt(r, r.s.median), fmt(r, r.s.mean), fmt(r, r.s.min), fmt(r, r.s.max), r.unit === 'percent' ? `${r.s.sd.toFixed(1)}%` : r.unit === 'money' ? money(r.s.sd) : acres(r.s.sd)] : [r.label, '0', '', '', '', '', '']), new Set(), 7.5)
    }
  }

  // ---------- Areas ----------
  const areaTable = (title: string, list: CountRow[]): void => {
    if (!list.length) return
    heading(title)
    table([{ head: 'Name', w: 2.3 }, { head: 'Parcels', w: 0.8, align: 'right' }, { head: 'Share', w: 0.7, align: 'right' }, { head: 'Acres', w: 1, align: 'right' }, { head: `Taxable ${s.taxYear}`, w: 1.3, align: 'right' }, { head: 'Change', w: 0.8, align: 'right' }],
      list.map(r => [r.label, count(r.n), share(r.n, s.n), acres(r.acres), money(r.taxable), r.priorTaxable > 0 ? pct((r.taxable - r.priorTaxable) / r.priorTaxable * 100) : 'N/A']))
  }
  if (s.topOwners.length) {
    heading('Owners with the most parcels', 'Owners with more than one parcel in this report, by exact owner name. Useful for spotting land assembly, institutional holdings and landlords with several properties.')
    table([{ head: 'Owner', w: 2.9 }, { head: 'Type (estimated)', w: 1.35 }, { head: 'Parcels', w: 0.7, align: 'right' }, { head: 'Acres', w: 0.9, align: 'right' }, { head: `Taxable ${s.taxYear}`, w: 1.25, align: 'right' }],
      s.topOwners.map(o => [doc.splitTextToSize(o.name, 2.7)[0], o.type, count(o.n), acres(o.acres), money(o.taxable)]))
  }

  if (s.govUnits.length || s.schools.length) {
    room(2.5)
    areaTable('By government unit', s.govUnits)
    areaTable('By school district', s.schools)
  }

  heading('About these statistics')
  note([
    'These figures are calculated from the assessing data on the county parcel layer for the parcels in this report, on the day the report was made. They describe this selection only, not the whole community.',
    'SEV is state equalized value, half of the assessed market value. Taxable value is what taxes are figured on; Proposal A caps its yearly growth until the property transfers.',
    'Owner types and owner occupancy are estimated from owner names and mailing addresses, and are not legal determinations. Trusts are often family-held homes.',
    'Prepared by the GIS program with the Parcel Report widget.'
  ].join('\n\n'))
  // The rest of the report draws in plain black.
  doc.setTextColor(0)
  doc.setDrawColor(0)
  doc.setFillColor(255, 255, 255)
  doc.setLineWidth(0.01)
}

/** A round step for axis ticks: 1, 2 or 5 times a power of ten. */
export function niceStep (raw: number): number {
  const mag = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9)))
  return [1, 2, 5, 10].map(k => k * mag).find(v => v >= raw) ?? 10 * mag
}
