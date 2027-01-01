import type { Assignee } from './planningModel'

interface AuditorSelectProps {
  /** Contrôle concerné, pour les lecteurs d'écran. */
  label: string
  people: Assignee[]
  value: string | null
  /** Nom de la personne actuelle, même si elle ne peut plus évaluer. */
  currentName?: string
  disabled: boolean
  onChange: (auditorId: string) => void
}

/** Responsable d'un contrôle, enregistré dès qu'il est choisi. */
export function AuditorSelect({ label, people, value, currentName, disabled, onChange }: AuditorSelectProps): JSX.Element {
  const gone = value !== null && !people.some((p) => p.id === value)
  const attention = value === null || gone
  return (
    <select aria-label={`Responsable de ${label}`} value={value ?? ''} disabled={disabled} onChange={(e) => { if (e.target.value) onChange(e.target.value) }}
      className={`min-h-11 w-full rounded-lg border bg-white px-3 text-[13px] text-gray-900 sm:w-52 ${attention ? 'border-2 border-gold-500' : 'border-gray-400'}`}>
      {value === null && <option value="">Choisir</option>}
      {gone && <option value={value ?? ''}>{currentName ?? 'Personne retirée'} (indisponible)</option>}
      {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  )
}
