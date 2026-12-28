import { View, Text } from '@react-pdf/renderer'
import { CONFORMITY_LABELS } from '../../missions/fieldwork/findings/conformityRules'
import { formatDate } from '../audit-report/utils'
import { reservesIntro } from '../auditReportNarratives'
import { SectionBanner, Prose, Field } from './components'
import type { SectionProps } from './sections'

const LEVELS: Record<string, string> = CONFORMITY_LABELS

/** Réserves de l'entité auditée, reproduites avec l'échange qui les précède.
 *  Le document ne rend cette section que s'il y en a. */
export function ClientReservesSection({ data, theme, num, title, lead }: SectionProps): JSX.Element {
  const reserves = data.clientReserves ?? []
  return (
    <View>
      <SectionBanner num={num} title={title} lead={lead} theme={theme} />
      <Prose paragraphs={[reservesIntro(reserves.length)]} />
      {reserves.map((r) => {
        const a = data.assessments.find((x) => x.id === r.assessmentId)
        if (!a) return null
        const level = a.conformity_level ? LEVELS[a.conformity_level] : null
        return (
          <View key={r.assessmentId} style={{ marginBottom: 12 }}>
            <View style={{ backgroundColor: theme.primary, padding: 8 }} wrap={false} minPresenceAhead={60}>
              <Text style={{ fontSize: 11, color: '#ffffff', fontFamily: 'Helvetica-Bold' }}>{a.control.code} : {a.control.name}</Text>
              {level ? <Text style={{ fontSize: 8.5, color: '#ffffff', marginTop: 2 }}>Niveau retenu : {level}</Text> : null}
            </View>
            <View style={{ borderWidth: 0.5, borderColor: theme.border, borderTopWidth: 0, padding: 8 }}>
              {a.findings ? <Field label="Constat d'audit" text={a.findings} /> : null}
              {r.position ? <Field label="Position de l'entité auditée" text={r.position} /> : null}
              {r.response ? <Field label="Réponse de l'équipe d'audit" text={r.response} /> : null}
              <Field label="Réserve maintenue" text={r.text} color="#c2410c" />
              <Text style={{ fontSize: 7.5, color: theme.muted, marginTop: 2 }}>
                Validé avec réserve{r.expressedBy ? ` par ${r.expressedBy}` : ''}, le {formatDate(r.expressedAt)}
              </Text>
            </View>
          </View>
        )
      })}
    </View>
  )
}
