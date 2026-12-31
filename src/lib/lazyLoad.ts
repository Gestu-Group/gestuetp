import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { UpdateNotice } from '../components/UpdateNotice'
import { reloadForUpdate } from './pageUpdate'

/** Page chargée à la demande. Si son fichier a changé après une mise en ligne, la page se recharge seule. */
export function lazyPage(loader: () => Promise<Record<string, unknown>>, name: string): LazyExoticComponent<ComponentType> {
  return lazy(async () => {
    try {
      // Le nom vient de l'import écrit juste à côté, dans App.tsx.
      return { default: (await loader())[name] as ComponentType }
    } catch (err: unknown) {
      console.error('lazyPage:', name, err instanceof Error ? err.message : err)
      // L'écran d'attente reste affiché pendant le rechargement.
      if (reloadForUpdate()) return new Promise<never>(() => undefined)
      throw err
    }
  })
}

/** Partie d'une page chargée à la demande. Jamais de rechargement seul : une saisie peut être en cours. */
export function lazyPart<P extends object>(loader: () => Promise<{ default: ComponentType<P> }>): LazyExoticComponent<ComponentType<P>> {
  return lazy(async () => {
    try {
      return await loader()
    } catch (err: unknown) {
      console.error('lazyPart:', err instanceof Error ? err.message : err)
      return { default: UpdateNotice }
    }
  })
}
