import { jsPDF } from 'jspdf'
import { ownerAddress, placeLines, siteAddress } from '../../../shared/addresses'
import { MAX_TOTALS, type Config, type Format, type ReportField } from '../config'

// Letter portrait, in inches.
const M = 0.5, W = 7.5, BOTTOM = 10.1
export const MAP_ASPECT = 7.5 / 4.6

export interface Picture { data: string, width: number, height: number }
/** feetPerInch: ground feet per printed inch, for the scale bar. */
export interface MapPicture { data: string, feetPerInch: number }

export function show (v: unknown, format: Format): string {
  if (v === null || v === undefined || String(v).trim() === '') return 'N/A'
  const n = Number(v)
  if (format === 'date') {
    const d = new Date(typeof v === 'number' ? v : String(v))
    return isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('en-US')
  }
  if (!isNaN(n)) {
    if (format === 'money') return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 })
    if (format === 'acres') return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
    if (format === 'percent') return `${n.toLocaleString('en-US')}%`
  }
  return String(v).trim()
}

/** The lines printed for one report field. */
export function valueLines (attrs: Record<string, any>, f: ReportField, config: Config): string[] {
  if (f.format === 'owner-address' || f.format === 'property-address') {
    const lines = placeLines(f.format === 'owner-address'
      ? ownerAddress(attrs, config.addressFields)
      : siteAddress(attrs, config.addressFields, config.siteDefaultState))
    return lines.length ? lines : ['N/A']
  }
  return [show(attrs[f.name], f.format)]
}

export const yearLabel = (label: string, year: number): string =>
  label.replace(/\{year\}/g, String(year)).replace(/\{prior\}/g, String(year - 1))

export function reportPdf (parcels: Array<Record<string, any>>, fields: ReportField[], config: Config, map: MapPicture, logo: Picture | null, summary = false): jsPDF {
  const doc = new jsPDF({ unit: 'in', format: 'letter' })
  const font = (style: 'bold' | 'normal', size: number): void => { doc.setFont('helvetica', style); doc.setFontSize(size) }
  let y = M
  const newPage = (): void => { doc.addPage(); y = M + 0.1 }

  let logoW = 0
  if (logo) {
    const scale = Math.min(2.45 / logo.width, 0.62 / logo.height)
    logoW = logo.width * scale
    const h = logo.height * scale
    doc.addImage(logo.data, 'PNG', M, y + (0.62 - h) / 2, logoW, h, undefined, 'FAST')
  }
  // The title is centered on the page, shrinking if needed to clear the logo and date.
  if (config.title) {
    font('bold', 18)
    const room = 2 * (W / 2 - Math.max(logoW, 1.45) - 0.15)
    font('bold', Math.max(9, Math.min(18, 18 * room / doc.getTextWidth(config.title))))
    doc.text(config.title, M + W / 2, y + 0.38, { align: 'center' })
  }
  font('normal', 9)
  doc.text(new Date().toLocaleDateString('en-US', { dateStyle: 'long' }), M + W, y + 0.36, { align: 'right' })
  y += 0.77

  const mapH = W / MAP_ASPECT
  doc.addImage(map.data, 'JPEG', M, y, W, mapH)
  doc.setDrawColor(90)
  doc.setLineWidth(0.01)
  doc.rect(M, y, W, mapH)
  scaleBar(doc, M + 0.15, y + mapH - 0.15, map.feetPerInch)
  north(doc, M + W - 0.3, y + 0.2)
  y += mapH + 0.25

  // Every parcel on its own line, with a total row.
  const summaryTable = (): void => {
    const totals = config.fields.filter(f => f.total && (f.format === 'money' || f.format === 'acres')).slice(0, MAX_TOTALS)
    const { parcel, siteAddress: street, ownerName } = config.addressFields
    const numW = 0.95, parcelW = 1.05
    const textW = W - parcelW - totals.length * numW
    const addressX = M + parcelW, ownerX = addressX + textW * 0.45
    const right = (i: number): number => M + W - 0.06 - (totals.length - 1 - i) * numW
    const header = (): void => {
      const heads = totals.map((f): string[] => doc.splitTextToSize(yearLabel(f.label, config.taxYear), numW - 0.1))
      font('bold', 8)
      const h = 0.1 + 0.14 * Math.max(1, ...heads.map(l => l.length))
      doc.setFillColor(198, 217, 236)
      doc.rect(M, y, W, h, 'F')
      doc.text('Parcel Number', M + 0.06, y + 0.16)
      doc.text('Address', addressX, y + 0.16)
      doc.text('Owner', ownerX, y + 0.16)
      heads.forEach((lines, i) => { doc.text(lines, right(i), y + 0.16, { align: 'right', lineHeightFactor: 1.2 }) })
      y += h
    }
    font('bold', 8)
    header()
    doc.setDrawColor(200)
    doc.setLineWidth(0.005)
    for (const p of parcels) {
      font('normal', 8)
      const address: string[] = doc.splitTextToSize(String(p[street] ?? ''), textW * 0.45 - 0.08)
      const owner: string[] = doc.splitTextToSize(String(p[ownerName] ?? ''), textW * 0.55 - 0.08)
      const h = 0.08 + 0.135 * Math.max(1, address.length, owner.length)
      if (y + h > BOTTOM) { newPage(); header(); font('normal', 8) }
      doc.text(String(p[parcel] ?? 'No number'), M + 0.06, y + 0.14)
      doc.text(address, addressX, y + 0.14, { lineHeightFactor: 1.2 })
      doc.text(owner, ownerX, y + 0.14, { lineHeightFactor: 1.2 })
      totals.forEach((f, i) => { doc.text(show(p[f.name], f.format), right(i), y + 0.14, { align: 'right' }) })
      y += h
      doc.line(M, y, M + W, y)
    }
    if (totals.length) {
      if (y + 0.45 > BOTTOM) { newPage(); header() }
      font('bold', 9)
      doc.setFillColor(235, 240, 245)
      doc.rect(M, y, W, 0.25, 'F')
      doc.text('Total', M + 0.06, y + 0.17)
      const blank = new Set<number>()
      totals.forEach((f, i) => {
        parcels.forEach((p, n) => { if (p[f.name] === null || p[f.name] === undefined) blank.add(n) })
        doc.text(show(parcels.reduce((s, p) => s + (Number(p[f.name]) || 0), 0), f.format), right(i), y + 0.17, { align: 'right' })
      })
      y += 0.25
      if (blank.size) {
        font('normal', 7)
        doc.text(`Totals leave out missing values: ${blank.size} ${blank.size === 1 ? 'parcel has' : 'parcels have'} at least one value marked N/A.`, M + 0.06, y + 0.13)
        y += 0.15
      }
    }
    y += 0.1
  }

  if (parcels.length > 1) {
    font('bold', 11)
    doc.text(`${parcels.length} parcels`, M, y)
    y += 0.1
    if (summary) summaryTable()
    y += 0.1
  }

  const short = fields.filter(f => f.format !== 'long')
  const long = fields.filter(f => f.format === 'long')
  const pairs: ReportField[][] = []
  for (let i = 0; i < short.length; i += 2) pairs.push(short.slice(i, i + 2))

  for (const p of parcels) {
    const rows = pairs.map(pair => {
      const cells = pair.map(f => {
        font('bold', 9)
        const name: string[] = doc.splitTextToSize(yearLabel(f.label, config.taxYear), 1.3)
        font('normal', 9)
        const value = valueLines(p, f, config).flatMap((l): string[] => doc.splitTextToSize(l, 2.25))
        return { name, value }
      })
      return { cells, h: Math.max(...cells.map(c => Math.max(c.name.length, c.value.length))) * 0.15 + 0.1 }
    })
    if (y + rows.reduce((s, r) => s + r.h, 0.27) > BOTTOM) newPage()

    const { parcel, siteAddress: street } = config.addressFields
    doc.setFillColor(198, 217, 236)
    doc.rect(M, y, W, 0.25, 'F')
    font('bold', 10)
    doc.text([p[parcel], p[street]].filter(Boolean).join('    ') || 'Unnumbered parcel', M + 0.08, y + 0.17)
    y += 0.25
    doc.setDrawColor(200)
    doc.setLineWidth(0.005)
    for (const r of rows) {
      if (y + r.h > BOTTOM) newPage()
      r.cells.forEach((c, i) => {
        const x = M + i * (W / 2)
        font('bold', 9)
        doc.text(c.name, x + 0.08, y + 0.16, { lineHeightFactor: 1.2 })
        font('normal', 9)
        doc.text(c.value, x + 1.45, y + 0.16, { lineHeightFactor: 1.2 })
      })
      y += r.h
      doc.line(M, y, M + W, y)
    }
    for (const f of long) {
      font('normal', 9)
      const lines: string[] = doc.splitTextToSize(show(p[f.name], 'long'), W - 0.16)
      if (y + 0.5 > BOTTOM) newPage()
      font('bold', 9)
      doc.text(yearLabel(f.label, config.taxYear), M + 0.08, y + 0.18)
      font('normal', 9)
      y += 0.34
      for (const line of lines) {
        if (y > BOTTOM) { newPage(); y += 0.1 }
        doc.text(line, M + 0.08, y)
        y += 0.15
      }
    }
    y += 0.2
  }

  const pages = doc.getNumberOfPages()
  for (let n = 1; n <= pages; n++) {
    doc.setPage(n)
    font('normal', 7)
    doc.setTextColor(90)
    doc.text(doc.splitTextToSize(config.disclaimer, W - 0.9), M, 10.35)
    doc.text(`Page ${n} of ${pages}`, M + W, 10.35, { align: 'right' })
    doc.setTextColor(0)
  }
  return doc
}

function scaleBar (doc: jsPDF, x: number, y: number, feetPerInch: number): void {
  const target = feetPerInch * 1.6, mag = 10 ** Math.floor(Math.log10(target))
  const feet = [5, 2, 1].map(k => k * mag).find(v => v <= target)!
  const len = feet / feetPerInch
  doc.setFillColor(255, 255, 255)
  doc.rect(x - 0.06, y - 0.27, len + 0.12, 0.35, 'F')
  doc.setFillColor(0, 0, 0)
  doc.rect(x, y - 0.05, len / 2, 0.05, 'F')
  doc.setDrawColor(0)
  doc.setLineWidth(0.008)
  doc.rect(x, y - 0.05, len, 0.05)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.text(`${feet.toLocaleString('en-US')} ft`, x + len / 2, y - 0.1, { align: 'center' })
}

function north (doc: jsPDF, x: number, y: number): void {
  doc.setFillColor(255, 255, 255)
  doc.circle(x, y + 0.12, 0.23, 'F')
  doc.setFillColor(0, 0, 0)
  doc.triangle(x, y - 0.06, x - 0.08, y + 0.14, x + 0.08, y + 0.14, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text('N', x, y + 0.28, { align: 'center' })
}
