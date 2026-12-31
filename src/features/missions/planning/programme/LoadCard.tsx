import { plural } from '../../../../lib/plural'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import type { Assignee } from './planningModel'

/** Nombre de contrôles par personne, la plus longue barre servant de repère. */
export function LoadCard({ title, people }: { title: string; people: Assignee[] }): JSX.Element {
  const most = Math.max(1, ...people.map((p) => p.load))
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>{title}</h2>
      {people.length === 0 && <p className="mt-2 text-[13px] text-gray-700">Personne ne peut recevoir de contrôle. Ajoutez un auditeur à l&rsquo;équipe, dans la vue d&rsquo;ensemble.</p>}
      <ul className="mt-3 space-y-3 text-[13px]">
        {people.map((p) => (
          <li key={p.id}>
            <span className="flex justify-between gap-3"><span className="font-medium text-gray-900">{p.name}</span><span className="shrink-0 text-gray-700">{plural(p.load, 'contrôle', 'contrôles')}</span></span>
            <span aria-hidden="true" className="mt-1.5 block h-2 rounded-full bg-gray-100"><span className="block h-2 rounded-full bg-forest-700" style={{ width: `${(p.load / most) * 100}%` }} /></span>
          </li>
        ))}
      </ul>
    </section>
  )
}
