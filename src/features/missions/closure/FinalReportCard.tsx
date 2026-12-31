import { useState } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { supabase } from '../../../lib/supabase'
import type { MissionFollowUp } from '../client-review/observationState'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { longDate } from '../frame/missionDates'
import type { MissionDetail } from '../useMissionDetail'
import type { ClosureActions } from './useClosureActions'

interface FinalReportCardProps {
  mission: MissionDetail
  report: MissionFollowUp['report']
  isAssociate: boolean
  actions: ClosureActions
  previewing: boolean
  onPreview: () => void
  onRefetch: () => void
}

function stateText({ report, isAssociate, mission }: FinalReportCardProps, isOwn: boolean): string {
  if (!report) return 'Cette mission a été clôturée avant la conservation des rapports. Vous pouvez toujours le produire.'
  if (!report.file_path) return isAssociate ? 'Le rapport final n’est pas encore enregistré. Une fois enregistré, il ne change plus.' : 'L’associé doit enregistrer le rapport final.'
  const saved = report.saved_at ? `Enregistré le ${longDate(report.saved_at)}. ` : ''
  if (isOwn) return `${saved}Il ne change plus.`
  return report.delivered_at ? `${saved}Remis à ${mission.client.name} le ${longDate(report.delivered_at)}.` : `${saved}Pas encore remis au client.`
}

/** Rapport final : conservé avec la mission, puis remis au client par l'associé. */
export function FinalReportCard(props: FinalReportCardProps): JSX.Element {
  const { mission, report, isAssociate, actions, previewing, onPreview, onRefetch } = props
  const toast = useToast()
  const [opening, setOpening] = useState(false)
  const isOwn = mission.client_id === mission.cabinet_id
  const waiting = actions.busy !== null

  const download = async (path: string): Promise<void> => {
    setOpening(true)
    const { data, error } = await supabase.storage.from('mission-reports').createSignedUrl(path, 120, { download: 'Rapport final.pdf' })
    setOpening(false)
    if (error) { toast.error('Le rapport ne s’ouvre pas. Réessayez dans un instant.', error); return }
    window.location.assign(data.signedUrl)
  }
  const save = async (): Promise<void> => {
    if (await actions.saveReport(mission, false)) { toast.success('Rapport final enregistré'); onRefetch() }
  }
  const deliver = async (): Promise<void> => {
    if (await actions.send('deliver_report')) { toast.success('Rapport remis au client'); onRefetch() }
  }

  return (
    <section className={`${CARD} space-y-4`}>
      <div>
        <h2 className={CARD_TITLE}>Rapport final</h2>
        <p className="mt-1 text-[13px] text-gray-700">{stateText(props, isOwn)}</p>
      </div>
      {actions.error && <ErrorAlert message={actions.error} />}
      <div className="flex flex-wrap gap-3">
        {report?.file_path ? (
          <>
            {isAssociate && !isOwn && !report.delivered_at && <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} disabled={waiting} onClick={() => void deliver()}>{waiting ? 'Envoi...' : 'Remettre au client'}</button>}
            <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={opening} onClick={() => void download(report.file_path ?? '')}>{opening ? 'Ouverture...' : 'Télécharger'}</button>
          </>
        ) : (
          <>
            {report && isAssociate && <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} disabled={waiting} onClick={() => void save()}>{waiting ? `${actions.busy}...` : 'Enregistrer le rapport final'}</button>}
            <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={previewing} onClick={onPreview}>{previewing ? 'Préparation...' : 'Voir le rapport'}</button>
          </>
        )}
      </div>
    </section>
  )
}
