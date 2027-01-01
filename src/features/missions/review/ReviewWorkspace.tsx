import { useState } from 'react'
import { PRIMARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { plural } from '../../../lib/plural'
import { MobileBar } from '../fieldwork/list/MobileBar'
import type { MissionDetail } from '../useMissionDetail'
import type { MissionUserRole } from '../useMissionUserRole'
import { ReviewDecision } from './ReviewDecision'
import { ReviewList } from './ReviewList'
import { ReviewPane } from './ReviewPane'
import { canDecide, reviewGroups, type ReviewEntry } from './reviewModel'
import { useReviewActions } from './useReviewActions'

interface ReviewWorkspaceProps { mission: MissionDetail; entries: ReviewEntry[]; role: MissionUserRole; onChanged: () => void }

const fullName = (u: { first_name: string; last_name: string } | null, fallback: string): string => (u ? `${u.first_name} ${u.last_name}` : fallback)

export function ReviewWorkspace({ mission, entries, role, onChanged }: ReviewWorkspaceProps): JSX.Element {
  const toast = useToast()
  const actions = useReviewActions(mission.id)
  const leadName = fullName(mission.lead_auditor_user, 'Le chef de mission')
  const groups = reviewGroups(entries, { mission, reviewer: role, leadName })
  const order = groups.flatMap((g) => g.entries)
  // Décisions prises depuis le dernier chargement : ces contrôles n'attendent plus.
  const [decided, setDecided] = useState<{ entries: ReviewEntry[]; ids: string[] }>({ entries, ids: [] })
  const done = decided.entries === entries ? decided.ids : []
  const waits = (e: ReviewEntry): boolean => !done.includes(e.assessment.id) && !e.item.mine && canDecide(e.assessment.status, role, mission.status)
  const pending = order.filter(waits)

  const [currentId, setCurrentId] = useState(() => (pending[0] ?? order[0]).item.controlId)
  const [moved, setMoved] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const current = order.find((e) => e.item.controlId === currentId) ?? order[0]
  const { item, assessment } = current
  const selectable = (e: ReviewEntry): boolean => role.isLead && e.assessment.status === 'submitted' && waits(e) && groups.some((g) => g.key === 'lead_rest' && g.entries.includes(e))
  const chosen = order.filter((e) => selected.has(e.item.controlId) && selectable(e))

  const open = (id: string): void => { setCurrentId(id); setMoved(true); setListOpen(false); setNotice(null); actions.clearError() }
  /** Passe au prochain contrôle à décider, sans attendre la relecture de la liste. */
  const advance = (message: string): void => {
    setDecided({ entries, ids: [...done, assessment.id] })
    const rest = pending.filter((e) => e !== current)
    const after = rest.find((e) => order.indexOf(e) > order.indexOf(current)) ?? rest[0]
    if (after) open(after.item.controlId)
    setNotice(after ? `${message} Voici le suivant.` : `${message} Vous n’avez plus de contrôle à relire.`)
    onChanged()
  }
  const approve = async (): Promise<void> => { if (await actions.approve(assessment.id)) advance(`« ${item.name} » est validé.`) }
  const giveBack = async (comment: string): Promise<void> => {
    if (await actions.giveBack([{ assessment_id: assessment.id, comment }])) advance(`« ${item.name} » est renvoyé à ${item.auditor ?? 'son auditeur'}.`)
  }
  const approveChosen = async (): Promise<void> => {
    const left = await actions.approveAll(chosen.map((e) => e.assessment.id))
    setSelected(new Set(chosen.filter((e) => left.includes(e.assessment.id)).map((e) => e.item.controlId)))
    if (left.length > 0) toast.error(`${plural(left.length, 'contrôle n’a pas été validé', 'contrôles n’ont pas été validés')}. Ils restent cochés, réessayez.`)
    else toast.success(plural(chosen.length, 'contrôle validé', 'contrôles validés'))
    onChanged()
  }

  const returnable = ['submitted', 'in_review', ...(['fieldwork', 'internal_review'].includes(mission.status) ? ['approved'] : [])].includes(assessment.status) && mission.status !== 'closure'
  const hint = waits(current) ? undefined
    : item.mine && assessment.status === 'submitted' ? 'Vous ne validez pas vos propres contrôles.'
      : assessment.status === 'in_review' ? 'L’associé doit encore relire ce contrôle.'
        : assessment.status === 'submitted' ? `${leadName} doit d’abord valider ce contrôle.`
          : mission.status === 'internal_review' ? 'Ce contrôle est validé. Le renvoyer annule l’accord de l’associé, s’il est déjà donné.' : 'Ce contrôle est validé.'

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
      <MobileBar items={order.map((e) => e.item)} currentId={item.controlId} open={listOpen} onToggle={() => setListOpen(!listOpen)} onOpen={open} />
      <div className={`${listOpen ? '' : 'max-xl:hidden'} xl:sticky xl:top-[calc(var(--mission-frame,140px)-0.5rem)] xl:flex xl:h-[calc(100dvh-128px-var(--mission-frame,140px))] xl:min-h-[420px] xl:flex-col xl:gap-3 xl:self-start`}>
        <p className="mb-3 text-[13px] text-gray-800 xl:mb-0"><strong className="block text-base font-bold text-gray-900">{pending.length > 0 ? `${plural(pending.length, 'contrôle', 'contrôles')} à ${role.isAssociate ? 'relire' : 'valider'}` : 'Aucun contrôle ne vous attend'}</strong>{pending.length > 1 && 'Les écarts d’abord.'}</p>
        <div className="xl:min-h-0 xl:flex-1">
          <ReviewList groups={groups} currentId={item.controlId} selected={selected} selectable={selectable} onOpen={open}
            onSelect={(ids, on) => setSelected((prev) => new Set(on ? [...prev, ...ids] : [...prev].filter((id) => !ids.includes(id))))} />
        </div>
        {chosen.length > 0 && <button type="button" className={`${PRIMARY_BUTTON} mt-3 min-h-11 w-full xl:mt-0`} disabled={actions.busy} onClick={() => void approveChosen()}>{actions.busy ? 'Validation...' : `Valider ${chosen.length > 1 ? `les ${chosen.length} contrôles cochés` : 'le contrôle coché'}`}</button>}
      </div>
      <div className="min-w-0 space-y-4">
        <p role="status" className={notice ? 'rounded-lg bg-forest-50 px-4 py-3 text-[13px] font-medium text-forest-900 [overflow-wrap:anywhere]' : 'sr-only'}>{notice}</p>
        <ReviewPane key={`${assessment.id}-${assessment.status}`} mission={mission} entry={current} focused={moved} error={actions.error}
          footer={returnable && <ReviewDecision assessmentId={assessment.id} busy={actions.busy} hint={hint} onReturn={(c) => void giveBack(c)}
            approve={waits(current) ? { label: role.isAssociate && assessment.status === 'in_review' ? 'Relu, passer au suivant' : 'Valider et passer au suivant', onClick: () => void approve() } : undefined} />} />
      </div>
    </div>
  )
}
