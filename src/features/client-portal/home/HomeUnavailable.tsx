import type { ReactNode } from 'react'
import { ClipboardList, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../account/accountStyles'
import { CARD } from './HomeSection'

function Message({ icon, title, children, alert }: { icon: ReactNode; title: string; children: ReactNode; alert?: boolean }): JSX.Element {
  return (
    <div role={alert ? 'alert' : 'status'} className={`flex flex-col items-center gap-3 px-6 py-10 text-center ${CARD}`}>
      <span aria-hidden="true" className={`grid h-14 w-14 place-items-center rounded-full ${alert ? 'bg-amber-50 text-amber-700' : 'bg-forest-50 text-forest-700'}`}>{icon}</span>
      <h2 className="text-[16px] font-semibold text-gray-900">{title}</h2>
      {children}
    </div>
  )
}

const TEXT = 'max-w-[480px] text-[13px] leading-relaxed text-gray-700'

export function HomeError({ onRetry }: { onRetry: () => void }): JSX.Element {
  return (
    <Message icon={<TriangleAlert size={26} />} title="Votre accueil ne se charge pas" alert>
      <p className={TEXT}>Vos données ne sont pas en cause. Vérifiez votre accès à Internet, puis réessayez.</p>
      <button type="button" onClick={onRetry} className={PRIMARY_BUTTON}>Réessayer</button>
    </Message>
  )
}

export function HomeWithoutMission({ provider }: { provider: string }): JSX.Element {
  return (
    <Message icon={<ClipboardList size={26} />} title="Aucune mission pour le moment">
      <p className={TEXT}>Vos missions apparaîtront ici dès que {provider} vous y donnera accès. Si vous en attendiez une, écrivez à votre contact habituel.</p>
      <Link to="/client/aide" className={SECONDARY_BUTTON}>Consulter l&apos;aide</Link>
    </Message>
  )
}
