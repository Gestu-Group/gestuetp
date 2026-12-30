import type { ControlCounts } from '../frame/missionCounts'

/** Barre validés / à valider / à évaluer. Les nombres sont toujours écrits à côté. */
export function ProgressBar({ counts, size = 'h-1.5' }: { counts: ControlCounts; size?: string }): JSX.Element {
  const width = (n: number): string => `${counts.total > 0 ? (n / counts.total) * 100 : 0}%`
  return (
    <span aria-hidden="true" className={`flex w-full gap-0.5 overflow-hidden rounded-full bg-gray-300 ${size}`}>
      {counts.approved > 0 && <span className="bg-forest-700" style={{ width: width(counts.approved) }} />}
      {counts.toValidate > 0 && <span className="bg-gold-500" style={{ width: width(counts.toValidate) }} />}
    </span>
  )
}
