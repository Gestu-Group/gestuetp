import { useEffect, useState } from 'react'
import { Clock, ShieldAlert, ShieldCheck } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { sealStatus, type AuditSeal, type SealTone } from './sealStatus'

const STYLE: Record<SealTone, { icon: typeof Clock; className: string }> = {
  ok: { icon: ShieldCheck, className: 'text-forest-700' },
  pending: { icon: Clock, className: 'text-gray-500' },
  late: { icon: Clock, className: 'text-amber-700' },
  broken: { icon: ShieldAlert, className: 'text-red-700' },
}

/** Dernier sceau quotidien du journal de l'organisation courante. */
export function AuditSealStatus(): JSX.Element | null {
  const [seal, setSeal] = useState<AuditSeal | null | undefined>(undefined)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const ac = new AbortController()
    const load = async (): Promise<void> => {
      const { data, error } = await supabase.rpc('get_my_activity_seal').abortSignal(ac.signal)
      if (ac.signal.aborted) return
      if (error) {
        console.error('[AuditSealStatus]', error.message)
        setFailed(true)
        return
      }
      setSeal(data[0] ?? null)
    }
    void load()
    return () => ac.abort()
  }, [])

  if (failed) return <p className="mt-2 text-[13px] text-gray-500">État du scellement indisponible pour le moment.</p>
  if (seal === undefined) return null
  const { tone, text } = sealStatus(seal, new Date())
  const { icon: Icon, className } = STYLE[tone]
  return (
    <p className={`mt-2 flex items-center gap-1.5 text-[13px] font-medium ${className}`} role={tone === 'broken' ? 'alert' : undefined}>
      <Icon size={15} className="shrink-0" aria-hidden="true" /> {text}
    </p>
  )
}
