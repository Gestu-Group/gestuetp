import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { longDate } from '../../../missions/frame/missionDates'
import { supabase } from '../../../../lib/supabase'
import type { MissionScopingNote } from '../../../../types/database.types'
import { CARD } from '../../home/HomeSection'

type NoteSummary = Pick<MissionScopingNote, 'version' | 'shared_at' | 'approval_requested' | 'response'>

/** Accès permanent à la note de cadrage depuis la mission. N'apparaît que si une note est partagée. */
export function NoteLinkCard({ missionId, permission, open }: { missionId: string; permission: string; open: boolean }): JSX.Element | null {
  const [note, setNote] = useState<NoteSummary | null>(null)
  useEffect(() => {
    const ac = new AbortController()
    void supabase.from('mission_scoping_notes').select('version, shared_at, approval_requested, response').eq('mission_id', missionId)
      .order('version', { ascending: false }).limit(1).abortSignal(ac.signal).maybeSingle().then(({ data, error }) => {
        if (ac.signal.aborted) return
        if (error) { console.error('NoteLinkCard:', error.message); return }
        setNote(data)
      })
    return () => ac.abort()
  }, [missionId])
  if (!note) return null
  const asked = open && note.approval_requested && !note.response && permission === 'approver'
  return (
    <section aria-labelledby="note-cadrage" className={`${CARD} p-5`}>
      <h2 id="note-cadrage" className="text-[16px] font-semibold text-gray-900">Note de cadrage</h2>
      <p className="mt-1 text-[13px] text-gray-700">Version {note.version}, partagée le {longDate(note.shared_at)}.{asked ? ' Vous pouvez donner votre accord.' : note.response === 'agreed' ? ' Accord donné.' : ''}</p>
      <Link to={`/client/missions/${missionId}/note`} className={`${SECONDARY_BUTTON} mt-3 min-h-11 w-full`}>Lire la note</Link>
    </section>
  )
}
