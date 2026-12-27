import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info } from 'lucide-react'

type Tone = 'success' | 'info' | 'error'

const TONES: Record<Tone, { box: string; icon: ReactNode }> = {
  success: { box: 'border-green-200 bg-green-50 text-green-900', icon: <CheckCircle2 size={16} /> },
  info: { box: 'border-gray-300 bg-gray-50 text-gray-800', icon: <Info size={16} /> },
  error: { box: 'border-red-200 bg-red-50 text-red-800', icon: <AlertCircle size={16} /> },
}

interface AccountNoticeProps {
  tone: Tone
  title: string
  children?: ReactNode
  onRetry?: () => void
}

/** Message de la page « Mon compte », annoncé aux lecteurs d'écran. */
export function AccountNotice({ tone, title, children, onRetry }: AccountNoticeProps): JSX.Element {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-2.5 rounded-lg border p-3 text-[13px] ${TONES[tone].box}`}>
      <span aria-hidden="true" className="mt-0.5 shrink-0">{TONES[tone].icon}</span>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {children && <p className="mt-0.5 leading-relaxed">{children}</p>}
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-2 min-h-10 rounded-lg border border-gray-300 bg-white px-4 text-[13px] font-medium text-gray-800 hover:bg-gray-50">
            Réessayer
          </button>
        )}
      </div>
    </div>
  )
}
