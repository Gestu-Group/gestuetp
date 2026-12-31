import { SECONDARY_BUTTON } from './ui/buttonStyles'

/** Affiché quand une partie de la page ne se charge plus, le plus souvent après une mise en ligne. */
export function UpdateNotice(): JSX.Element {
  return (
    <div role="alert" className="fixed inset-x-4 bottom-4 z-[70] mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-xl border border-gray-400 bg-white p-4 text-sm text-gray-900 shadow-lg">
      <p className="min-w-0 flex-1 basis-64">Cette partie ne s&rsquo;ouvre pas : l&rsquo;application a peut-être été mise à jour. Enregistrez votre saisie, puis rechargez la page.</p>
      <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={() => window.location.reload()}>Recharger la page</button>
    </div>
  )
}
