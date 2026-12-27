import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

type CopyState = 'idle' | 'copied' | 'failed'

/** Copie la clé, pour l'ajouter à l'application de son choix. En cas d'échec, l'affiche pour la recopier. */
export function CopySecretButton({ secret }: { secret: string }): JSX.Element {
  const [state, setState] = useState<CopyState>('idle')

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(secret)
      setState('copied')
    } catch (e) {
      console.error('CopySecretButton:', e instanceof Error ? e.message : String(e))
      setState('failed')
    }
  }

  return (
    <div>
      <button type="button" onClick={() => void copy()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-gray-300 px-5 text-[13px] font-medium text-gray-800">
        {state === 'copied' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        {state === 'copied' ? 'Clé copiée' : 'Copier la clé'}
      </button>
      <p role="status" className={`text-[13px] text-gray-700 ${state === 'idle' ? '' : 'mt-1.5'}`}>
        {state === 'copied' && 'Collez-la dans votre application, puis revenez saisir le code.'}
        {state === 'failed' && <>La copie n&apos;a pas fonctionné. Recopiez cette clé&nbsp;: <code className="break-all">{secret}</code></>}
      </p>
    </div>
  )
}
