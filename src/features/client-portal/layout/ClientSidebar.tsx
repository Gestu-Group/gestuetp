import { ClientBrand } from './ClientBrand'
import { ClientMenu } from './ClientMenu'
import { useClientSurface } from './useClientSurface'

/** Menu latéral du portail, sur ordinateur et tablette. */
export function ClientSidebar(): JSX.Element {
  const surface = useClientSurface()
  return (
    <aside className={`hidden h-full w-60 shrink-0 flex-col md:flex ${surface.background.className}`} style={surface.background.style}>
      <div className={`border-b px-5 py-4 ${surface.border}`}><ClientBrand /></div>
      <ClientMenu />
    </aside>
  )
}
