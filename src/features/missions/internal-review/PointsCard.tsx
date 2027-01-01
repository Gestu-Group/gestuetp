import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { plural } from '../../../lib/plural'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { POINT_LABELS, type PointKind, type ReviewPoint } from '../review/reviewModel'

/** Contrôles qui méritent un second regard. Ils n'empêchent pas la suite. */
export function PointsCard({ points, checked, onOpen }: { points: ReviewPoint[]; checked: Set<string>; onOpen: (key: string) => void }): JSX.Element {
  const kinds = (Object.keys(POINT_LABELS) as PointKind[]).map((kind) => ({ kind, all: points.filter((p) => p.kind === kind) })).filter((k) => k.all.length > 0)
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>À vérifier</h2>
      <p className="text-[13px] text-gray-700">{kinds.length === 0 ? 'Aucune conclusion ne s’écarte de son constat et aucune preuve attendue ne manque.' : 'Ces points ne bloquent pas la suite.'}</p>
      {kinds.length > 0 && (
        <ul className="mt-2 divide-y divide-gray-200">
          {kinds.map(({ kind, all }) => {
            const left = all.filter((p) => !checked.has(p.key))
            const { one, many, detail } = POINT_LABELS[kind]
            return (
              <li key={kind} className="flex flex-wrap items-center gap-3 py-3 text-[13px]">
                <span className="min-w-0 flex-1 basis-52"><span className="block font-semibold text-gray-900">{plural(all.length, one, many)}</span>
                  <span className="block text-gray-700">{left.length === 0 ? 'Vérifié' : left.length < all.length ? `${plural(left.length, 'reste', 'restent')} à vérifier` : detail}</span></span>
                <button type="button" className={`${SECONDARY_BUTTON} min-h-11 w-full sm:w-auto`} aria-label={`Ouvrir : ${plural(all.length, one, many)}`} onClick={() => onOpen((left[0] ?? all[0]).key)}>{left.length === 0 ? 'Revoir' : 'Ouvrir'}</button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
