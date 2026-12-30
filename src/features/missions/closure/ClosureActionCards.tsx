import { FileText } from 'lucide-react'

interface ClosureActionCardsProps {
  busy?: { pdf?: boolean }
  /** Absent pour qui ne peut pas produire le rapport. */
  onGenerateAuditReport?: () => void | Promise<void>
}

export function ClosureActionCards({ busy = {}, onGenerateAuditReport }: ClosureActionCardsProps): JSX.Element | null {
  if (!onGenerateAuditReport) return null
  return (
    <button type="button" disabled={busy.pdf} onClick={() => void onGenerateAuditReport()}
      className="flex w-full items-center gap-4 rounded-xl border border-gray-200 bg-white p-5 text-left transition-colors hover:border-forest-300 hover:bg-forest-50 disabled:opacity-60">
      <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-forest-50 text-forest-700"><FileText size={22} /></span>
      <span>
        <span className="block text-sm font-semibold text-gray-900">Rapport d&rsquo;audit</span>
        <span className="block text-[13px] text-gray-600">{busy.pdf ? 'Préparation du rapport...' : 'Relire le rapport complet, puis le télécharger en PDF.'}</span>
      </span>
    </button>
  )
}
