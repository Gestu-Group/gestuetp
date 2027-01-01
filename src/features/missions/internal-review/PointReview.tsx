import { useState } from 'react'
import { EVIDENCE_GAP_REASONS } from '../../../lib/constants'
import { TEXT_LINK } from '../frame/frameStyles'
import { deriveSuggestedConformity } from '../fieldwork/findings/conformityRules'
import { levelLabel } from '../fieldwork/versions/versionDiff'
import { ReviewDecision } from '../review/ReviewDecision'
import { ReviewPane } from '../review/ReviewPane'
import type { ReviewPoint } from '../review/reviewModel'
import type { ReviewActions } from '../review/useReviewActions'
import type { MissionDetail } from '../useMissionDetail'

interface PointReviewProps {
  mission: MissionDetail
  points: ReviewPoint[]
  startKey: string
  actions: ReviewActions
  /** Un renvoi est encore possible à cette étape. */
  canReturn: boolean
  agreed: boolean
  onChecked: (key: string) => void
  onReturned: () => void
  onBack: () => void
}

function explain({ kind, entry, gap }: ReviewPoint): string {
  const { conformity_level, conformity_override_reason, findings } = entry.assessment
  if (kind === 'evidence') return `Soumis sans : ${gap?.evidence_names.join(', ') ?? ''}. ${EVIDENCE_GAP_REASONS.find((r) => r.value === gap?.reason)?.label ?? ''}${gap?.details ? `. ${gap.details}` : ''}`
  return `Conclusion choisie : ${levelLabel(conformity_level)}. ${findings.length === 0 ? 'Aucun constat ne l’explique' : `Déduite des constats : ${levelLabel(deriveSuggestedConformity(findings))}`}.${conformity_override_reason ? ` Justification : ${conformity_override_reason}` : ''}`
}

/** Un point à vérifier à la fois : le contrôle entier, puis « vérifié » ou « renvoyer ». */
export function PointReview({ mission, points, startKey, actions, canReturn, agreed, onChecked, onReturned, onBack }: PointReviewProps): JSX.Element {
  // Liste gardée à l'ouverture : une actualisation ne décale pas la position.
  const [list, setList] = useState(points)
  const [at, setAt] = useState(() => Math.max(0, list.findIndex((p) => p.key === startKey)))
  const point = list[at]
  const next = (): void => { actions.clearError(); if (at + 1 < list.length) setAt(at + 1); else onBack() }
  const giveBack = async (comment: string): Promise<void> => {
    if (!(await actions.giveBack([{ assessment_id: point.entry.assessment.id, comment }]))) return
    onReturned()
    // Ce contrôle est en correction : ses autres points attendent sa nouvelle version.
    const rest = list.filter((p, i) => i <= at || p.entry.assessment.id !== point.entry.assessment.id)
    setList(rest)
    if (at + 1 < rest.length) setAt(at + 1); else onBack()
  }
  const last = at + 1 === list.length
  const approve = { label: last ? 'Vérifié, revenir à la revue' : 'Vérifié, point suivant', onClick: () => { onChecked(point.key); next() } }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={TEXT_LINK} onClick={onBack}>Retour à la revue interne</button>
        <p role="status" className="text-[13px] font-semibold text-gray-900">Point {at + 1} sur {list.length} à vérifier</p>
      </div>
      <ReviewPane key={point.key} mission={mission} entry={point.entry} focused error={actions.error}
        notice={<div className="rounded-lg border border-gold-500 bg-gold-50 p-3 text-[13px] text-gray-900 [overflow-wrap:anywhere]"><p className="font-bold">{point.kind === 'conclusion' ? 'La conclusion s’écarte du constat' : 'Une preuve attendue manque'}</p><p className="whitespace-pre-wrap">{explain(point)}</p></div>}
        footer={canReturn
          ? <ReviewDecision assessmentId={point.entry.assessment.id} busy={actions.busy} approve={approve} hint={agreed ? 'Renvoyer ce contrôle annulerait l’accord de l’associé.' : undefined} onReturn={(c) => void giveBack(c)} />
          : <div className="flex justify-end border-t border-gray-200 px-5 py-4"><button type="button" className={TEXT_LINK} onClick={approve.onClick}>{approve.label}</button></div>} />
    </div>
  )
}
