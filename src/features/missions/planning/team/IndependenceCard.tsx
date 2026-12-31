import { useState } from 'react'
import { useAuth } from '../../../../hooks/useAuth'
import { useToast } from '../../../../hooks/useToast'
import { CARD, CARD_TITLE, TEXT_LINK } from '../../frame/frameStyles'
import type { MissionDetail, MissionMemberRow } from '../../useMissionDetail'
import { DeclarationForm } from './DeclarationForm'
import { independenceSubject } from './independenceSubject'
import { useIndependence } from './useIndependence'

/** Déclaration de la personne connectée, dans la vue d'ensemble de la mission. */
export function IndependenceCard({ mission, members }: { mission: MissionDetail; members: MissionMemberRow[] }): JSX.Element | null {
  const { profile } = useAuth()
  const toast = useToast()
  const { answers, loaded, refetch } = useIndependence(mission.id, mission)
  const [editing, setEditing] = useState(false)
  const mine = answers.find((a) => a.user_id === profile?.id)
  if (!loaded || mission.status === 'closure' || !members.some((m) => m.user_id === profile?.id)) return null
  // Une mission déjà lancée ne relance personne d'elle-même : seulement si une réponse a été demandée.
  const before = ['initialization', 'scoping', 'planning'].includes(mission.status)
  if (!mine?.answer && !before && !mine?.requested_at) return null
  const subject = independenceSubject(mission)

  if (mine?.answer && !editing) {
    return (
      <section className={CARD}>
        <h2 className={CARD_TITLE}>Votre indépendance</h2>
        <p className="mt-1 text-[13px] text-gray-700">{mine.answer === 'none' ? `Vous avez déclaré n’avoir aucun lien avec ${subject}.` : `Vous avez signalé un lien avec ${subject}. Vos responsables vous préviennent de la suite.`}</p>
        <button type="button" className={`${TEXT_LINK} mt-1 min-h-11`} onClick={() => setEditing(true)}>Modifier ma réponse</button>
      </section>
    )
  }
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>Avez-vous un lien avec {subject} ?</h2>
      <p className="mb-3 mt-1 text-[13px] text-gray-700">Un conseil donné, un ancien emploi, un proche concerné : dites-le avant les travaux. Cela protège la valeur de l&rsquo;audit. Seuls les responsables de la mission lisent votre réponse, et vous pouvez la modifier.</p>
      <DeclarationForm missionId={mission.id} subject={subject} previous={mine} onCancel={editing ? () => setEditing(false) : undefined}
        onSent={() => { toast.success('Réponse envoyée'); setEditing(false); refetch() }} />
    </section>
  )
}
