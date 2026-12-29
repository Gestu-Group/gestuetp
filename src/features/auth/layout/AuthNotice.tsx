import type { ReactNode } from 'react'
import { AlertCircle, AlertTriangle } from 'lucide-react'

interface AuthNoticeProps {
  tone: 'error' | 'warning'
  title: string
  children?: ReactNode
}

const TONES = {
  error: 'border-[#C0392B] bg-red-50 text-[#9B2C20]',
  warning: 'border-[#B45309] bg-amber-50 text-[#92400E]',
} as const

/** Message d'un écran d'accès : ce qui s'est passé, puis quoi faire. */
export function AuthNotice({ tone, title, children }: AuthNoticeProps): JSX.Element {
  const Icon = tone === 'error' ? AlertCircle : AlertTriangle
  return (
    <div role="alert" className={`flex gap-3 rounded-[10px] border px-4 py-3.5 text-[14px] leading-[22px] ${TONES[tone]}`}>
      <Icon size={20} className="mt-px shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {children && <p className="mt-0.5">{children}</p>}
      </div>
    </div>
  )
}
