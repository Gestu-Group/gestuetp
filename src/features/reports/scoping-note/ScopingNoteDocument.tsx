import { Fragment } from 'react'
import { Document, Page, Text, View } from '@react-pdf/renderer'
import type { ReportTemplateSection, ScopingNoteContent } from '../../../types/database.types'
import { longDate } from '../../missions/frame/missionDates'
import { CustomSection, ReportPage } from '../report-kit/components'
import { buildTheme, resolveText } from '../report-kit/theme'
import { SCOPING_SECTION_CATALOG } from './catalog'
import type { NoteAgreement } from './noteContent'
import { NOTE_SECTIONS } from './sections'

export interface ScopingNoteDocumentProps { content: ScopingNoteContent; agreement: NoteAgreement | null }

const ALL: ReportTemplateSection[] = SCOPING_SECTION_CATALOG.map(({ key }) => ({ key, visible: true }))

/** Note de cadrage en PDF : le même contenu figé pour l'équipe et pour le client. Le modèle du cabinet fixe l'ordre et les titres. */
export function ScopingNoteDocument({ content: c, agreement }: ScopingNoteDocumentProps): JSX.Element {
  const theme = buildTheme(null, null)
  const texts = c.template?.texts ?? null
  const chosen = c.template?.sections?.length ? c.template.sections.filter((s) => s.visible) : ALL
  // Un modèle ancien peut citer des rubriques retirées.
  const sections = chosen.filter((s) => s.kind === 'custom' || NOTE_SECTIONS[s.key])
  const status = agreement ? `Version ${agreement.version}, partagée le ${longDate(agreement.shared_at)}` : 'Aperçu, note non partagée'

  return (
    <Document title={`Note de cadrage : ${c.mission}`}>
      <Page size="A4" style={{ fontFamily: 'Helvetica', color: theme.ink }}>
        <View style={{ backgroundColor: theme.primary, paddingHorizontal: 40, paddingTop: 60, paddingBottom: 40 }}>
          <Text style={{ fontSize: 9, fontFamily: 'Helvetica-Bold', color: theme.accent }}>{c.cabinet}</Text>
          <Text style={{ fontSize: 26, fontFamily: 'Helvetica-Bold', color: '#ffffff', marginTop: 16 }}>{resolveText(texts, 'cover.title', 'Note de cadrage')}</Text>
          <Text style={{ fontSize: 13, color: '#dfe8e3', marginTop: 8 }}>{c.mission}</Text>
        </View>
        <View style={{ height: 2, backgroundColor: theme.accent }} />
        <View style={{ paddingHorizontal: 40, paddingTop: 24 }}>
          <Text style={{ fontSize: 11, fontFamily: 'Helvetica-Bold' }}>{c.client}</Text>
          <Text style={{ fontSize: 10, color: theme.muted, marginTop: 6 }}>{status}</Text>
          <Text style={{ fontSize: 10, color: theme.muted, marginTop: 6 }}>Document confidentiel, réservé aux parties de la mission.</Text>
        </View>
      </Page>
      <ReportPage cabinetName={c.cabinet} headerRight={`Note de cadrage ${c.reference}`} footerLabel="Note de cadrage" theme={theme}>
        {sections.map((s, i) => {
          const num = String(i + 1).padStart(2, '0')
          const entry = SCOPING_SECTION_CATALOG.find((e) => e.key === s.key)
          const Section = NOTE_SECTIONS[s.key]
          return (
            <Fragment key={s.key}>
              {i > 0 && <View style={{ height: 14 }} />}
              {s.kind === 'custom' || !Section
                ? <CustomSection num={num} title={s.title ?? 'Section'} body={s.body ?? ''} theme={theme} />
                : <Section content={c} agreement={agreement} theme={theme} num={num} title={resolveText(texts, `${s.key}.title`, entry?.title ?? '')} lead={resolveText(texts, `${s.key}.lead`, entry?.lead ?? '')} />}
            </Fragment>
          )
        })}
      </ReportPage>
    </Document>
  )
}
