import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { AssessmentStatus, ResultContest } from '../../../types/database.types'
import { PrivateFileLink } from '../client-review/PrivateFileLink'
import { longDate } from '../frame/missionDates'

type Notice = Pick<ResultContest, 'kind' | 'reason' | 'contested_at' | 'decision' | 'instruction' | 'response' | 'file_path' | 'file_name'>

/** Dernière observation du client sur ce contrôle, avec la consigne du chef de mission quand il est à corriger. */
export function ObservationNotice({ assessmentId, status }: { assessmentId: string; status: AssessmentStatus }): JSX.Element | null {
  const [notice, setNotice] = useState<Notice | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const ac = new AbortController()
    void (async (): Promise<void> => {
      const { data, error } = await supabase.from('result_contests')
        .select('kind, reason, contested_at, decision, instruction, response, file_path, file_name')
        .eq('assessment_id', assessmentId).order('contested_at', { ascending: false }).limit(1)
        .abortSignal(ac.signal).returns<Notice[]>()
      if (ac.signal.aborted) return
      if (error) console.error('ObservationNotice:', error.message)
      setFailed(error !== null)
      setNotice(data?.[0] ?? null)
    })()
    return () => ac.abort()
  }, [assessmentId])

  if (failed) return <p role="alert" className="mx-6 mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">L’observation du client n’a pas pu être chargée. Rechargez la page.</p>
  if (!notice) return null
  const reopened = notice.decision === 'changed' && status !== 'approved'
  return (
    <section aria-label="Observation du client" className={`mx-6 mt-4 rounded-lg border bg-white p-4 text-[13px] ${reopened ? 'border-gold-500' : 'border-gray-200'}`}>
      {reopened && notice.instruction && (
        <div className="mb-3">
          <h3 className="font-bold text-gray-900">À corriger</h3>
          <p className="whitespace-pre-wrap text-gray-900 [overflow-wrap:anywhere]">{notice.instruction}</p>
        </div>
      )}
      <h3 className="font-semibold text-gray-900">{notice.kind === 'reserve' ? 'Réserve' : 'Demande'} du client, le {longDate(notice.contested_at)}</h3>
      <p className="whitespace-pre-wrap text-gray-800 [overflow-wrap:anywhere]">{notice.reason}</p>
      {notice.file_path && notice.file_name && <PrivateFileLink bucket="observation-files" path={notice.file_path} name={notice.file_name} />}
      {notice.response && (
        <div className="mt-3 border-l-2 border-forest-300 pl-3">
          <p className="font-semibold text-forest-700">Réponse au client</p>
          <p className="whitespace-pre-wrap text-gray-800 [overflow-wrap:anywhere]">{notice.response}</p>
        </div>
      )}
    </section>
  )
}
