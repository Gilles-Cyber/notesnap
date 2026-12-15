import { analysisName, formatAverage, formatDay, formatNumber, periodLabel } from '@/domain/format'
import { appreciate, computeResult } from '@/domain/grades'
import type { Analysis } from '@/domain/types'

export interface PdfProfile {
  firstName: string
  className: string
  school: string
}

/** Compat PDF standard : la police intégrée ne gère pas « − » ni les espaces insécables. */
const pdfText = (s: string) => s.replace(/[  ]/g, ' ').replace(/−/g, '-')

/** jsPDF est chargé seulement au clic sur « Exporter en PDF ». */
export async function exportPdf(analysis: Analysis, profile: PdfProfile, scale: number) {
  const { jsPDF } = await import('jspdf')
  const result = computeResult(analysis.subjects, scale)
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 18

  doc.setFillColor(18, 61, 42)
  doc.rect(0, 0, W, 34, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold').setFontSize(20).text('NoteSnap', M, 17)
  doc.setFont('helvetica', 'normal').setFontSize(10).text('Calcul de moyenne', M, 25)

  let y = 48
  doc.setTextColor(29, 41, 34)
  doc.setFont('helvetica', 'bold').setFontSize(16).text(pdfText(analysisName(analysis)), M, y)
  y += 7
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90, 100, 94)
  const who = [profile.firstName, profile.className, profile.school].filter(Boolean).join(' · ')
  doc.text(pdfText([who, periodLabel(analysis.period), formatDay(analysis.date)].filter(Boolean).join(' · ')), M, y)
  if (analysis.source === 'example') {
    y += 6
    doc.setTextColor(138, 90, 0).text('Exemple fictif de démonstration', M, y)
  }

  y += 16
  doc.setTextColor(29, 41, 34).setFont('helvetica', 'bold').setFontSize(34)
  doc.text(`${formatAverage(result.general)} / ${scale}`, M, y)
  const a = result.general === null ? null : appreciate(result.general, scale)
  doc.setFontSize(11).setFont('helvetica', 'normal').setTextColor(90, 100, 94)
  doc.text(
    pdfText(`${result.mode === 'weighted' ? 'Moyenne pondérée' : 'Moyenne simple'}${a ? ` · ${a.label} (indicatif)` : ''}`),
    M, y + 8,
  )

  y += 22
  const cols = [M, 92, 118, 142, 166]
  doc.setFillColor(238, 242, 234).rect(M - 2, y - 5, W - 2 * M + 4, 8, 'F')
  doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(29, 41, 34)
  ;['Matière', 'Note', 'Barème', 'Coef.', `Sur ${scale}`].forEach((h, i) => doc.text(h, cols[i]!, y))
  doc.setFont('helvetica', 'normal')
  for (const line of result.lines) {
    y += 8
    if (y > 270) {
      doc.addPage()
      y = 25
    }
    const s = line.subject
    const counted = line.normalized !== null
    doc.setTextColor(counted ? 29 : 140, counted ? 41 : 140, counted ? 34 : 140)
    const cells = [
      pdfText(s.name).slice(0, 38),
      counted ? formatNumber(s.grade) : 'sans note',
      formatNumber(s.scale),
      counted ? formatNumber(line.coefficient) : '',
      counted ? formatNumber(line.normalized) : '',
    ]
    cells.forEach((c, i) => doc.text(pdfText(c), cols[i]!, y))
    doc.setDrawColor(225, 230, 222).line(M - 2, y + 2.5, W - M + 2, y + 2.5)
  }

  y += 14
  doc.setTextColor(90, 100, 94).setFontSize(9)
  const note = pdfText(
    'Moyenne calculée par NoteSnap à partir de notes vérifiées par l’élève. Indicative : seul le bulletin officiel fait foi.',
  )
  doc.text(doc.splitTextToSize(note, W - 2 * M) as string[], M, y)

  const slug = analysisName(analysis).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  doc.save(`notesnap-${slug || 'analyse'}.pdf`)
}
