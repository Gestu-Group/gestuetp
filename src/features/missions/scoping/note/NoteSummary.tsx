import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { plural } from '../../../../lib/plural'
import type { MissionScope, ScopingNoteContent } from '../../../../types/database.types'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { periodLabel } from '../../frame/missionDates'
import type { ScopingTab } from '../../missionTab'
import { ROW_BUTTON } from '../formStyles'
import { PdfLink } from './PdfLink'
import { previewNote } from './useNoteSharing'

interface NoteSummaryProps {
  missionId: string
  scope: MissionScope | null
  controls: number
  excluded: number
  people: { team: number; contacts: number }
  /** Plan d'action suivi ; null s'il n'est pas lu. */
  followUp: boolean | null
  /** Contrôle d'un régulateur : le suivi n'est pas un choix. */
  followUpFixed: boolean
  dates: { start: string | null; end: string | null }
  texts: { commitments: string; limits: string }
  exclusions: ScopingNoteContent['exclusions']
  onGo: (tab: ScopingTab) => void
  onEditDate?: () => void
}

/** Ce que la note reprend du cadrage, avec un accès direct à chaque partie. */
export function NoteSummary({ missionId, scope, controls, excluded, people, followUp, followUpFixed, dates, texts, exclusions, onGo, onEditDate }: NoteSummaryProps): JSX.Element {
  const period = scope && periodLabel(scope.period_start, scope.period_end)
  const audited = scope ? [plural(scope.entities.length, 'entité', 'entités'), plural(scope.sites.length, 'site', 'sites'), plural(scope.systems.length, 'système', 'systèmes'), period?.toLowerCase()].filter(Boolean).join(', ') : 'À compléter'
  const rows: { label: string; detail: string; onEdit?: () => void }[] = [
    { label: 'Objectifs et critères', detail: scope?.objectives ? 'Repris de la partie Mission' : 'Objectifs à écrire', onEdit: () => onGo('mission') },
    { label: 'Ce qui est audité', detail: audited, onEdit: () => onGo('mission') },
    { label: 'Contrôles', detail: `${controls} inclus${excluded > 0 ? `, ${plural(excluded, 'exclu avec son motif', 'exclus avec leur motif')}` : ''}`, onEdit: () => onGo('scope') },
    { label: 'Équipe et interlocuteurs', detail: `${plural(people.team, 'personne', 'personnes')} dans l’équipe, ${plural(people.contacts, 'interlocuteur', 'interlocuteurs')}`, onEdit: () => onGo('actors') },
    { label: 'Calendrier', detail: periodLabel(dates.start, dates.end) ?? 'Dates non renseignées', onEdit: onEditDate },
    ...(followUp === null ? [] : [{ label: 'Après l’audit', detail: followUp ? 'Plan d’action suivi avec le client' : 'Plan d’action remis, sans suivi', onEdit: followUpFixed ? undefined : () => onGo('mission') }]),
  ]
  const load = async (): Promise<{ content: NonNullable<Awaited<ReturnType<typeof previewNote>>>; agreement: null } | null> => {
    const content = await previewNote(missionId, texts.commitments, texts.limits)
    return content && { content, agreement: null }
  }
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={CARD_TITLE}>Repris de votre cadrage</h2>
        <PdfLink label="Voir le PDF" load={load} />
      </div>
      <ul className="mt-1 divide-y divide-gray-200">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1 text-[13px]"><p className="font-semibold text-gray-900">{r.label}</p><p className="text-gray-600">{r.detail}</p></div>
            {r.onEdit && <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} aria-label={`Modifier : ${r.label}`} onClick={r.onEdit}>Modifier</button>}
          </li>
        ))}
      </ul>
      {exclusions.length > 0 && (
        <details className="border-t border-gray-200 pt-3 text-[13px]">
          <summary className="min-h-6 cursor-pointer font-semibold text-forest-700">Relire {exclusions.length === 1 ? 'le motif' : `les ${exclusions.length} motifs`} d&rsquo;exclusion remis avec la note</summary>
          <ul className="mt-2 space-y-1.5">{exclusions.map((e) => <li key={e.code} className="text-gray-800 [overflow-wrap:anywhere]"><span className="font-semibold">{e.name} ({e.code})</span> : {e.reason}</li>)}</ul>
        </details>
      )}
    </section>
  )
}
