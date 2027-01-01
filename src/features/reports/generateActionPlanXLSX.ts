import { actionDueDate } from '../missions/action-plan/actionState'
import { isDelivered } from '../missions/action-plan/actionState'
import { actionTitle, coveredBy } from '../missions/action-plan/planModel'
import { actionStatus } from '../missions/action-plan/actionStatus'
import type { AssessmentFinding, CorrectiveActionRequest, FindingClassification } from '../../types/database.types'

export interface ActionPlanCAR extends CorrectiveActionRequest {
  domain_name?: string | null
  /** Finding source de verite (resolu via finding_id). null pour les CARs legacy. */
  finding?: Pick<AssessmentFinding, 'classification' | 'risk' | 'recommendation'> | null
}

/**
 * Classification effective d'une CAR : finding (source de verite) sinon denorm legacy.
 * Le denorm sur corrective_action_requests.finding_classification reste utilise comme
 * fallback pour les CARs creees avant le backfill 00100 ou si la jointure echoue.
 */
export function getEffectiveClassification(car: ActionPlanCAR): FindingClassification | null {
  // Un plan envoyé garde la classification qu'il avait à l'envoi.
  if (car.finding && !car.covered_findings?.length) return car.finding.classification
  const legacy = car.finding_classification
  if (legacy === 'major_nc' || legacy === 'minor_nc' || legacy === 'observation' || legacy === 'strength') {
    return legacy
  }
  return null
}

export interface ActionPlanXLSXData {
  missionName: string
  clientName: string
  frameworkLabel: string
  reportDate: string
  brandPrimary: string
  brandAccent: string
  cars: ActionPlanCAR[]
}

const CLASS_LABEL: Record<string, string> = {
  major_nc: 'NC majeure',
  minor_nc: 'NC mineure',
  observation: 'Observation',
}

function hexToArgb(hex: string, alpha = 'FF'): string {
  const h = hex.replace('#', '').padEnd(6, '0').slice(0, 6).toUpperCase()
  return `${alpha}${h}`
}

function formatDate(d: string | null): string {
  if (!d) return ''
  const date = new Date(d)
  if (Number.isNaN(date.getTime())) return d
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export async function generateActionPlanXLSX(data: ActionPlanXLSXData): Promise<void> {
  const { default: ExcelJS } = await import('exceljs')

  const wb = new ExcelJS.Workbook()
  wb.creator = 'Gëstu Comply'
  wb.created = new Date()

  const ws = wb.addWorksheet("Plan d'action", {
    views: [{ state: 'frozen', ySplit: 4 }],
  })

  const primary = hexToArgb(data.brandPrimary)
  const accent = hexToArgb(data.brandAccent)

  const delivered = data.cars.length > 0 && data.cars.every(isDelivered)
  // Un plan remis sans suivi n'a ni réponse, ni statut.
  const lastColumn = delivered ? 'H' : 'L'

  // En-tête mission
  ws.mergeCells(`A1:${lastColumn}1`)
  const titleCell = ws.getCell('A1')
  titleCell.value = `Plan d'action : ${data.missionName}`
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } }
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primary } }
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  ws.getRow(1).height = 26

  ws.mergeCells(`A2:${lastColumn}2`)
  const subCell = ws.getCell('A2')
  subCell.value = `${data.clientName} · ${data.frameworkLabel} · Édité le ${data.reportDate}`
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF555555' } }
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  ws.getRow(2).height = 18

  ws.getRow(3).height = 6 // séparateur

  // En-têtes
  const headers = [
    'Code',
    'Domaine',
    'Contrôle',
    'Type',
    'À faire',
    'Constat',
    delivered ? 'Échéance conseillée' : 'Date à tenir',
    ...(delivered ? ['Recommandation'] : ['Statut', 'Cause (client)', 'Action prévue (client)', 'Recommandation', 'Dernier message de l\'équipe d\'audit']),
  ]
  const headerRow = ws.addRow(headers)
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: accent } }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCCCCCC' } },
      bottom: { style: 'thin', color: { argb: 'FFCCCCCC' } },
      left: { style: 'thin', color: { argb: 'FFCCCCCC' } },
      right: { style: 'thin', color: { argb: 'FFCCCCCC' } },
    }
  })
  headerRow.height = 28

  // Lignes
  for (const car of data.cars) {
    const covered = coveredBy(car)
    const ctrl = covered.map((f) => [f.control_code, f.control_name].filter(Boolean).join(' : ')).join('\n')
    const advice = [...new Set(covered.map((f) => f.recommendation?.trim()).filter(Boolean))].join('\n')
    const classKey = getEffectiveClassification(car) ?? car.finding_classification
    const row = ws.addRow([
      car.code,
      car.domain_name ?? '',
      ctrl,
      CLASS_LABEL[classKey] ?? classKey,
      actionTitle(car),
      covered.map((f) => f.description?.trim()).filter(Boolean).join('\n'),
      formatDate(actionDueDate(car)),
      ...(delivered ? [advice] : [car.status === 'closed' ? 'Terminée sans preuve' : actionStatus(car.status).label, car.client_root_cause ?? '', car.client_action ?? '', advice, car.verification_comment ?? '']),
    ])

    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10 }
      cell.alignment = {
        vertical: 'top',
        horizontal: colNumber === 1 || colNumber === 4 || colNumber === 7 || (!delivered && colNumber === 8) ? 'center' : 'left',
        wrapText: true,
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFEEEEEE' } },
        bottom: { style: 'thin', color: { argb: 'FFEEEEEE' } },
        left: { style: 'thin', color: { argb: 'FFEEEEEE' } },
        right: { style: 'thin', color: { argb: 'FFEEEEEE' } },
      }
    })

    // Code en gras + couleur primaire
    row.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: primary } }

    // Couleur du badge "Type" selon classification
    const typeCell = row.getCell(4)
    if (classKey === 'major_nc') {
      typeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } }
      typeCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB91C1C' } }
    } else if (classKey === 'minor_nc') {
      typeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFEDD5' } }
      typeCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFC2410C' } }
    } else if (classKey === 'observation') {
      typeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } }
      typeCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1D4ED8' } }
    }
  }

  // Largeurs de colonnes
  const widths = delivered ? [12, 24, 32, 14, 40, 50, 16, 50] : [12, 24, 32, 14, 40, 50, 14, 22, 36, 36, 44, 40]
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w })

  // Filtres auto sur la ligne d'en-tête
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: headers.length } }

  // Téléchargement
  const buf = await wb.xlsx.writeBuffer()
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `Plan-action-${data.missionName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${data.reportDate.replace(/\//g, '-')}.xlsx`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
