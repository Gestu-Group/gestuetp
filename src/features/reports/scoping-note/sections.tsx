import type { ReactNode } from 'react'
import { Text } from '@react-pdf/renderer'
import type { ScopingNoteContent } from '../../../types/database.types'
import { longDate, periodLabel } from '../../missions/frame/missionDates'
import { Field, H3, PdfTable, Prose, SectionBanner } from '../report-kit/components'
import type { ReportTheme } from '../report-kit/theme'
import { followUpText, includedControls, linesOf, reasonLabel, roleLabel, type NoteAgreement } from './noteContent'

export interface NoteSectionProps {
  content: ScopingNoteContent
  /** Null pour un aperçu, avant le partage. */
  agreement: NoteAgreement | null
  theme: ReportTheme
  num: string
  title: string
  lead: string
}

function Section({ children, theme, num, title, lead }: NoteSectionProps & { children: ReactNode }): JSX.Element {
  // Sans bloc englobant : react-pdf coupe mal une page entre des blocs imbriqués.
  return <><SectionBanner num={num} title={title} lead={lead} theme={theme} />{children}</>
}

const EMPTY = 'Non renseigné.'
const orEmpty = (lines: string[]): string[] => (lines.length > 0 ? lines : [EMPTY])

function Preambule(p: NoteSectionProps): JSX.Element {
  const c = p.content
  return (
    <Section {...p}>
      <Field label="Organisation auditée" text={c.client} />
      <Field label="Audit conduit par" text={c.cabinet} />
      <Field label="Référentiel" text={c.framework} />
      <Field label="Raison de l'audit" text={reasonLabel(c.reason) ?? EMPTY} />
    </Section>
  )
}

function Objectifs(p: NoteSectionProps): JSX.Element {
  return (
    <Section {...p}>
      <H3 theme={p.theme}>Objectifs</H3>
      <Prose paragraphs={orEmpty(linesOf(p.content.objectives))} />
      <H3 theme={p.theme}>Critères d&rsquo;audit</H3>
      <Prose paragraphs={orEmpty(linesOf(p.content.criteria))} />
    </Section>
  )
}

function Perimetre(p: NoteSectionProps): JSX.Element {
  const { content: c, theme } = p
  const out = linesOf(c.out_of_scope)
  return (
    <Section {...p}>
      <Field label="Entités" text={c.entities.join(', ') || EMPTY} />
      <Field label="Sites" text={c.sites.join(', ') || EMPTY} />
      <Field label="Systèmes" text={c.systems.join(', ') || EMPTY} />
      <Field label="Période auditée" text={periodLabel(c.period_start, c.period_end) ?? EMPTY} />
      <H3 theme={theme}>{`Contrôles audités : ${includedControls(c)}`}</H3>
      <PdfTable theme={theme} headers={['Domaine', 'Libellé', 'Audités']} widths={[18, 62, 20]} align={['left', 'left', 'right']}
        rows={c.domains.map((d) => [d.code, d.name, `${d.included} sur ${d.total}`])} />
      {(out.length > 0 || c.exclusions.length > 0) && <H3 theme={theme}>Ce qui n&rsquo;est pas audité</H3>}
      {out.length > 0 && <Prose paragraphs={out} />}
      {c.exclusions.length > 0 && (
        <PdfTable theme={theme} headers={['Contrôle', 'Libellé', 'Motif']} widths={[16, 40, 44]} rows={c.exclusions.map((e) => [e.code, e.name, e.reason])} />
      )}
    </Section>
  )
}

function Equipe(p: NoteSectionProps): JSX.Element {
  const { content: c, theme } = p
  return (
    <Section {...p}>
      <H3 theme={theme}>Équipe d&rsquo;audit</H3>
      <PdfTable theme={theme} headers={['Nom', 'Rôle', 'Fonction']} widths={[36, 28, 36]} rows={c.team.map((m) => [m.name, roleLabel(c, m.role), m.job ?? '-'])} />
      <H3 theme={theme}>Interlocuteurs de l&rsquo;organisation auditée</H3>
      {c.contacts.length === 0 ? <Prose paragraphs={[EMPTY]} />
        : <PdfTable theme={theme} headers={['Nom', 'Fonction']} widths={[50, 50]} rows={c.contacts.map((m) => [m.name, m.job ?? '-'])} />}
    </Section>
  )
}

const Planning = (p: NoteSectionProps): JSX.Element => (
  <Section {...p}><Field label="Dates prévues" text={periodLabel(p.content.start_date, p.content.end_date) ?? EMPTY} />{p.content.follow_up !== undefined && <Field label="Après l'audit" text={followUpText(p.content)} />}</Section>
)

function Engagements(p: NoteSectionProps): JSX.Element {
  return (
    <Section {...p}>
      <H3 theme={p.theme}>Ce que l&rsquo;organisation auditée s&rsquo;engage à fournir</H3>
      <Prose paragraphs={orEmpty(linesOf(p.content.commitments))} />
      <H3 theme={p.theme}>Limites de l&rsquo;audit</H3>
      <Prose paragraphs={orEmpty(linesOf(p.content.limits))} />
    </Section>
  )
}

function agreementText(a: NoteAgreement | null): string {
  if (!a) return 'Aperçu : cette note n’a pas encore été partagée.'
  const who = a.responder ?? 'L’organisation auditée'
  const when = a.responded_at ? ` le ${longDate(a.responded_at)}` : ''
  if (a.response === 'agreed') return `${who} a donné son accord sur ces conditions${when}.`
  if (a.response === 'correction') return `${who} a signalé un point à corriger${when} : ${a.response_text ?? ''}`
  return a.approval_requested ? 'Accord demandé, sans réponse à la date de ce document.' : 'Note communiquée pour information.'
}

const Accord = (p: NoteSectionProps): JSX.Element => (
  <Section {...p}>
    <Prose paragraphs={[agreementText(p.agreement)]} />
    <Text style={{ fontSize: 8.5, color: p.theme.muted }}>L&rsquo;accord porte sur les conditions de l&rsquo;audit, pas sur ses résultats.</Text>
  </Section>
)

export const NOTE_SECTIONS: Record<string, (props: NoteSectionProps) => JSX.Element> = {
  preambule: Preambule, objectifs: Objectifs, perimetre: Perimetre, equipe: Equipe, planning: Planning, hypotheses: Engagements, signatures: Accord,
}
