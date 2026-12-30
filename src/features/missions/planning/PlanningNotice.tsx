import { Check, TriangleAlert, X } from 'lucide-react'

export interface PlanningNoticeData { ok: boolean; text: string }

/** Résultat de la dernière action : un refus ne ressemble jamais à une réussite. */
export function PlanningNotice({ notice, onClose }: { notice: PlanningNoticeData; onClose: () => void }): JSX.Element {
  const Icon = notice.ok ? Check : TriangleAlert
  return (
    <div role={notice.ok ? 'status' : 'alert'} className={`flex items-center gap-2 border-b px-4 py-2 text-[13px] font-medium ${notice.ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
      <Icon size={16} aria-hidden="true" className="shrink-0" />
      <p className="flex-1">{notice.text}</p>
      <button type="button" onClick={onClose} aria-label="Fermer le message" className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-700 hover:bg-white"><X size={16} /></button>
    </div>
  )
}
