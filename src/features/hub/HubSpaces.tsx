import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { HubProduct } from '../../lib/hubProducts'
import { HubSection } from './HubSection'
import { SpaceIcon, spaceText } from './spaceLook'
import type { HubSpace } from './useHubSpaces'

/** Les cartes se partagent toute la largeur, quel que soit leur nombre. */
const COLUMNS: Record<number, string> = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3' }

export function HubSpaces({ spaces }: { spaces: HubSpace[] }): JSX.Element {
  return (
    <HubSection id="hub-espaces" title={spaces.length > 1 ? 'Vos espaces' : 'Votre espace'}>
      <ul className={`grid gap-4 ${COLUMNS[spaces.length] ?? 'sm:grid-cols-2 xl:grid-cols-4'}`}>
        {spaces.map((space) => (
          <li key={space.name} className="flex">
            <Link
              to={space.to}
              className="group flex w-full min-w-0 items-center gap-4 rounded-xl border border-gray-200 bg-white p-5 transition-colors hover:border-forest-500 hover:shadow-md sm:min-h-44 sm:flex-col sm:items-start sm:gap-3"
            >
              <SpaceIcon product={space} />
              <span className="min-w-0 flex-1">
                <span className="block text-[18px] font-semibold leading-6 text-gray-900">{space.name}</span>
                <span className="mt-1 block text-[14px] leading-5 text-gray-700">{spaceText(space)}</span>
              </span>
              <span aria-hidden="true" className="flex shrink-0 items-center gap-1.5 text-[14px] font-semibold text-forest-700 group-hover:text-forest-900">
                <span className="hidden sm:inline">Ouvrir</span><ArrowRight size={16} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HubSection>
  )
}

export function InactiveSpaces({ products }: { products: HubProduct[] }): JSX.Element {
  return (
    <HubSection id="hub-inactifs" title="Non activés">
      <p className="text-[14px] leading-5 text-gray-700">Pour les activer, adressez-vous à l&apos;administrateur de votre organisation.</p>
      <ul className={`grid gap-3 ${COLUMNS[products.length] ?? 'sm:grid-cols-2'}`}>
        {products.map((p) => (
          <li key={p.name} className="rounded-[10px] border border-dashed border-gray-500 px-4 py-3.5">
            <span className="block text-[14px] font-semibold leading-5 text-gray-700">{p.name}</span>
            <span className="block text-[13px] leading-[18px] text-gray-600">{spaceText(p)}</span>
          </li>
        ))}
      </ul>
    </HubSection>
  )
}
