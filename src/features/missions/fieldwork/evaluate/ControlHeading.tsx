import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { SafeMarkdown } from '../../../../components/ui/SafeMarkdown'
import { TAG } from '../../scoping/formStyles'
import { STATUS_LABELS, type WorkItem, type WorkStatus } from '../fieldworkModel'
import { RiskFlag } from '../list/StatusIcon'

const TONES: Record<WorkStatus, string> = {
  todo: 'bg-gray-100 text-gray-800', waiting: 'bg-blue-50 text-blue-800', returned: 'bg-red-50 text-red-800',
  submitted: 'bg-gold-200 text-gray-900', approved: 'bg-green-100 text-green-800',
}

/** Titre du contrôle ouvert, son risque, et les consignes du référentiel, repliées. `focused` : placer le lecteur ici. */
export function ControlHeading({ item, focused }: { item: WorkItem; focused: boolean }): JSX.Element {
  const title = useRef<HTMLHeadingElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!focused) return
    title.current?.focus({ preventScroll: true })
    title.current?.scrollIntoView({ block: 'nearest' })
  }, [focused])
  const control = item.assessment?.control
  const checklist = (control?.audit_checklist ?? []).filter((c) => c.label?.trim())

  return (
    <header className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-[13px] text-gray-700">{item.code}, {item.domain}</p>
          <h2 ref={title} tabIndex={-1} className="scroll-mt-60 text-xl font-bold text-gray-900 outline-none [overflow-wrap:anywhere]">{item.name}</h2>
        </div>
        <span className={`${TAG} ${TONES[item.status]}`}>{STATUS_LABELS[item.status]}</span>
      </div>
      {item.risk && (
        <p className="flex gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-[13px] text-gray-900">
          <span className="mt-0.5"><RiskFlag level={item.risk.level.value} /></span>
          <span className="min-w-0 [overflow-wrap:anywhere]"><strong className="font-semibold">À examiner en premier.</strong> Risque {item.risk.level.label.toLowerCase()} : {item.risk.risks.join(' ; ')}</span>
        </p>
      )}
      {control?.description && <p className="whitespace-pre-wrap text-sm text-gray-800 [overflow-wrap:anywhere]">{control.description}</p>}
      {(control?.guidance || checklist.length > 0) && (
        <div className="border-y border-gray-200">
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between text-left text-[13px] font-semibold text-gray-900">
            Consignes et points à vérifier <ChevronDown size={16} aria-hidden="true" className={open ? 'rotate-180' : ''} />
          </button>
          {open && (
            <div className="space-y-3 pb-3 text-[13px] text-gray-800">
              {control?.guidance && <SafeMarkdown className="leading-relaxed">{control.guidance}</SafeMarkdown>}
              {checklist.length > 0 && <ol className="list-decimal space-y-1.5 pl-5">{checklist.map((c) => <li key={c.label}>{c.label}{c.hint && <span className="block text-gray-600">{c.hint}</span>}</li>)}</ol>}
            </div>
          )}
        </div>
      )}
    </header>
  )
}
