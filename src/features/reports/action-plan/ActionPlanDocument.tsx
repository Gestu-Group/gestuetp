import { Document, Page, Text, View } from '@react-pdf/renderer'
import { plural } from '../../../lib/plural'
import type { PlanExportSource } from '../../missions/action-plan/usePlanExport'
import { actionDueDate, isActionDone, isDelivered } from '../../missions/action-plan/actionState'
import { actionTitle, byPriority, carGravity, coveredBy, GRAVITY_GROUPS } from '../../missions/action-plan/planModel'
import { longDate } from '../../missions/frame/missionDates'
import type { CoveredFinding } from '../../../types/database.types'
import type { ActionPlanCAR } from '../generateActionPlanXLSX'
import { Field, ReportPage, SectionBanner } from '../report-kit/components'
import { buildTheme, type ReportTheme } from '../report-kit/theme'

export interface ActionPlanDocumentProps { source: PlanExportSource; colors: { primary: string; accent: string }; cars: ActionPlanCAR[] }

const STATUS: Record<ActionPlanCAR['status'], string> = {
  open: 'Réponse attendue', client_responded: 'Réponse en cours d’examen', in_progress: 'À terminer', proof_submitted: 'Preuve en cours de vérification',
  verified: 'Terminée', closed: 'Terminée sans preuve', delivered: 'Échéance conseillée',
}

function timing(car: ActionPlanCAR): string {
  const due = actionDueDate(car)
  if (isDelivered(car)) return due ? `Échéance conseillée : ${longDate(due)}` : 'Sans échéance'
  return `${STATUS[car.status]}${due && !isActionDone(car) ? `, échéance le ${longDate(due)}` : ''}`
}

/** Un écart court reste sur une seule page ; un texte long doit pouvoir continuer sur la suivante. */
const fitsPage = (f: CoveredFinding): boolean => [f.control_name, f.description, f.risk, f.recommendation].join('').length < 1800

function Finding({ finding: f }: { finding: CoveredFinding }): JSX.Element {
  return (
    <View wrap={!fitsPage(f)} style={{ marginBottom: 4 }}>
      <Field label={`Écart ${f.control_code ?? ''}`.trim()} text={[f.control_name, f.description].filter(Boolean).join(' : ')} />
      {f.risk ? <Field label="Risque" text={f.risk} /> : null}
      {f.recommendation ? <Field label="Recommandation" text={f.recommendation} /> : null}
    </View>
  )
}

/** Le titre reste avec son premier écart : il ne finit jamais seul en bas de page. */
function Action({ car, theme }: { car: ActionPlanCAR; theme: ReportTheme }): JSX.Element {
  const [first, ...others] = coveredBy(car)
  const edge = { borderLeftWidth: 2, borderLeftColor: theme.accent, paddingLeft: 10 }
  return (
    <>
      <View wrap={!fitsPage(first)} style={{ ...edge, marginBottom: others.length ? 0 : 14 }}>
        <Text style={{ fontSize: 11, fontFamily: 'Helvetica-Bold', color: theme.ink }}>{actionTitle(car)}</Text>
        <Text style={{ fontSize: 9, color: theme.muted, marginTop: 2, marginBottom: 5 }}>{car.code}. {timing(car)}</Text>
        <Finding finding={first} />
      </View>
      {others.map((f, i) => <View key={i} wrap={!fitsPage(f)} style={{ ...edge, marginBottom: i === others.length - 1 ? 14 : 0 }}><Finding finding={f} /></View>)}
    </>
  )
}

/** Plan d'action en PDF, à partir de ce qui a été envoyé : identique pour l'équipe et pour le client. */
export function ActionPlanDocument({ source, colors, cars }: ActionPlanDocumentProps): JSX.Element {
  const theme = buildTheme(colors.primary, colors.accent)
  const cabinet = source.cabinetName ?? 'Équipe d’audit'
  const delivered = cars.every(isDelivered)
  const major = cars.filter((c) => carGravity(c) === 'major_nc').length
  const groups = GRAVITY_GROUPS.map((g) => ({ ...g, rows: cars.filter((c) => carGravity(c) === g.value).sort(byPriority) })).filter((g) => g.rows.length > 0)
  return (
    <Document title={`Plan d’action : ${source.missionName}`}>
      <Page size="A4" style={{ fontFamily: 'Helvetica', color: theme.ink }}>
        <View style={{ backgroundColor: theme.primary, paddingHorizontal: 40, paddingTop: 60, paddingBottom: 40 }}>
          <Text style={{ fontSize: 9, fontFamily: 'Helvetica-Bold', color: theme.accent }}>{cabinet}</Text>
          <Text style={{ fontSize: 26, fontFamily: 'Helvetica-Bold', color: '#ffffff', marginTop: 16 }}>Plan d&rsquo;action</Text>
          <Text style={{ fontSize: 13, color: '#dfe8e3', marginTop: 8 }}>{source.missionName}</Text>
        </View>
        <View style={{ height: 2, backgroundColor: theme.accent }} />
        <View style={{ paddingHorizontal: 40, paddingTop: 24, fontSize: 10 }}>
          <Text style={{ fontSize: 11, fontFamily: 'Helvetica-Bold' }}>{source.clientName}</Text>
          <Text style={{ marginTop: 6 }}>{plural(cars.length, 'action', 'actions')}{major > 0 ? `, dont ${plural(major, 'majeure', 'majeures')}` : ''}</Text>
          {source.sentAt ? <Text style={{ color: theme.muted, marginTop: 6 }}>{delivered ? 'Remis' : 'Envoyé'} le {longDate(source.sentAt)}{delivered ? '' : `. Situation au ${longDate(new Date().toISOString())}`}</Text> : null}
          <Text style={{ color: theme.muted, marginTop: 6 }}>Document confidentiel, réservé aux parties de la mission.</Text>
        </View>
      </Page>
      <ReportPage cabinetName={cabinet} headerRight="Plan d’action" footerLabel="Plan d’action" theme={theme}>
        {groups.map((g, i) => [
          <SectionBanner key={g.value} num={String(i + 1).padStart(2, '0')} title={g.title} lead={plural(g.rows.length, 'action', 'actions')} theme={theme} />,
          ...g.rows.map((car) => <Action key={car.id} car={car} theme={theme} />),
        ])}
      </ReportPage>
    </Document>
  )
}
