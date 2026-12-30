import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { missionActorName, timeAgo, useMissionActivity } from './useMissionActivity'

/** Dernières lignes de la piste d'audit ; absente pour qui n'a pas le droit de la lire. */
export function ActivityCard({ missionId, refreshToken }: { missionId: string; refreshToken: unknown }): JSX.Element | null {
  const { rows, loading } = useMissionActivity(missionId, refreshToken)
  if (loading || rows.length === 0) return null
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>Activité récente</h2>
      <ul className="mt-3 space-y-3 text-[13px]">
        {rows.slice(0, 5).map((r) => (
          <li key={r.id}>
            <span className="block text-gray-900 [overflow-wrap:anywhere]">{r.summary ?? r.action}</span>
            <span className="block text-gray-600">{missionActorName(r)}, {timeAgo(r.occurred_at)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
