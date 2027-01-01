import { useState } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import type { MissionClosureRequest } from '../../../types/database.types'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { longDate } from '../frame/missionDates'
import type { MissionDetail } from '../useMissionDetail'
import type { MissionUserRole } from '../useMissionUserRole'
import { CloseMissionDialog } from './CloseMissionDialog'
import { ReturnClosureDialog } from './ReturnClosureDialog'
import type { ClosureActions } from './useClosureActions'
import type { ConclusionApi, ConclusionDraft } from './useConclusion'

interface ClosureActionsCardProps {
  mission: MissionDetail
  role: MissionUserRole
  conclusion: ConclusionApi
  actions: ClosureActions
  request: MissionClosureRequest | null
  /** Tous les contrôles sont validés. */
  ready: boolean
  /** Accord de l'associé donné, ou déjà vérifié à la transmission. */
  agreed: boolean
  /** Résultats transmis, ou transmission non prévue. */
  sent: boolean
  /** Observations laissées sans réponse. */
  unexamined: string[]
  previewing: boolean
  onPreview: () => void
  onRefetch: () => void
}

function hintOf({ ready, agreed, sent, conclusion, role, request, mission }: ClosureActionsCardProps): string {
  if (mission.status === 'closure') return 'Le rapport final pourra être enregistré ensuite.'
  if (!ready) return 'La clôture sera possible une fois tous les contrôles validés.'
  if (!agreed) return 'L’associé donne d’abord son accord dans la revue interne.'
  if (!sent) return 'Transmettez d’abord les résultats au client.'
  if (!conclusion.conclusion) return 'Choisissez d’abord la conclusion d’audit.'
  const associate = mission.associate_user ? `${mission.associate_user.first_name} ${mission.associate_user.last_name}` : null
  if (role.isAssociate) return request?.requested_at ? `Clôture demandée le ${longDate(request.requested_at)}. Relisez la conclusion et le rapport.` : 'Le chef de mission n’a pas encore demandé la clôture.'
  if (!associate) return 'Désignez d’abord un associé : c’est lui qui clôture la mission.'
  return request?.requested_at ? `Clôture demandée le ${longDate(request.requested_at)}. ${associate} doit clôturer.` : `${associate} relira la conclusion, puis clôturera la mission.`
}

export function ClosureActionsCard(props: ClosureActionsCardProps): JSX.Element {
  const { mission, role, conclusion, actions, request, ready, agreed, sent, unexamined, previewing, onPreview, onRefetch } = props
  const toast = useToast()
  const [dialog, setDialog] = useState<'close' | 'return' | null>(null)
  const closed = mission.status === 'closure'
  const can = !closed && ready && agreed && sent && Boolean(conclusion.conclusion) && Boolean(mission.associate_id)
  const waiting = actions.busy !== null || conclusion.saving
  const isOwn = mission.client_id === mission.cabinet_id
  const open = (which: 'close' | 'return'): void => { actions.clearError(); setDialog(which) }

  /** Ce qui est à l'écran est enregistré avant d'être transmis ou figé. */
  const current = async (): Promise<ConclusionDraft | null> => conclusion.dirty ? conclusion.save() : { conclusion: conclusion.conclusion, comment: conclusion.comment }

  const save = async (): Promise<void> => {
    if (await conclusion.save()) { toast.success('Conclusion enregistrée'); onRefetch() }
  }
  const ask = async (): Promise<void> => {
    if (!(await current()) || !(await actions.send('request'))) return
    toast.success('Clôture demandée à l’associé')
    onRefetch()
  }
  const giveBack = async (note: string): Promise<void> => {
    if (!(await actions.send('return', { note }))) return
    setDialog(null)
    toast.success('Modification demandée au chef de mission')
    onRefetch()
  }
  const close = async (deliver: boolean): Promise<void> => {
    const read = await current()
    if (!read || !(await actions.send('close', { ...read, unexamined }))) return
    // La mission est clôturée : un échec du rapport se reprend depuis l'écran suivant.
    const saved = await actions.saveReport({ ...mission, audit_conclusion: read.conclusion, audit_conclusion_comment: read.comment }, deliver)
    setDialog(null)
    if (saved) toast.success(deliver ? 'Mission clôturée et rapport remis au client' : 'Mission clôturée et rapport enregistré')
    else toast.warn('Mission clôturée', { description: 'Le rapport final reste à enregistrer.' })
    onRefetch()
  }

  return (
    <section className={`${CARD} space-y-4`}>
      <div>
        <h2 className={CARD_TITLE}>{closed ? 'Conclusion manquante' : role.isAssociate ? 'Clôturer la mission' : 'Demander la clôture'}</h2>
        <p className="mt-1 text-[13px] text-gray-700">{hintOf(props)}</p>
      </div>
      {request?.returned_at && request.return_note && !closed && (
        <div className="rounded-lg border border-gold-500 bg-gold-50 p-3 text-[13px] text-gray-900">
          <p className="font-semibold">Modification demandée par l’associé, le {longDate(request.returned_at)}</p>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{request.return_note}</p>
        </div>
      )}
      {actions.error && dialog === null && <ErrorAlert message={actions.error} />}
      {conclusion.failed && dialog === null && <ErrorAlert message="Votre conclusion n’est pas enregistrée. Le texte est conservé à l’écran, réessayez." />}
      <div className="flex flex-wrap gap-3">
        {!closed && (role.isAssociate
          ? <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} disabled={!can || waiting} onClick={() => open('close')}>Clôturer la mission</button>
          : !request?.requested_at && <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} disabled={!can || waiting} onClick={() => void ask()}>{waiting ? 'Envoi...' : 'Demander la clôture'}</button>)}
        {role.isAssociate && !closed && request?.requested_at && !role.isLead && <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={waiting} onClick={() => open('return')}>Demander une modification</button>}
        {(conclusion.dirty || closed) && <button type="button" className={`${closed ? PRIMARY_BUTTON : SECONDARY_BUTTON} min-h-11`} disabled={waiting || !conclusion.conclusion} onClick={() => void save()}>{conclusion.saving ? 'Enregistrement...' : 'Enregistrer la conclusion'}</button>}
        {!closed && <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={previewing} onClick={onPreview}>{previewing ? 'Préparation...' : 'Relire le projet de rapport'}</button>}
      </div>
      {dialog === 'close' && (
        <CloseMissionDialog clientName={mission.client.name} canDeliver={!isOwn} unexamined={unexamined.length} busy={actions.busy ?? (conclusion.saving ? 'Enregistrement' : null)}
          error={actions.error ?? (conclusion.failed ? 'Votre conclusion n’est pas enregistrée. Réessayez.' : null)} onConfirm={(deliver) => void close(deliver)} onClose={() => setDialog(null)} />
      )}
      {dialog === 'return' && <ReturnClosureDialog busy={waiting} error={actions.error} onConfirm={(note) => void giveBack(note)} onClose={() => setDialog(null)} />}
    </section>
  )
}
