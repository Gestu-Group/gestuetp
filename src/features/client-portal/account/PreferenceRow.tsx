import { Switch } from '../../../components/ui/Switch'

interface PreferenceRowProps {
  label: string
  description: string
  enabled: boolean
  disabled: boolean
  onChange: (next: boolean) => void
}

export function PreferenceRow({ label, description, enabled, disabled, onChange }: PreferenceRowProps): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-gray-200 px-4 py-3 last:border-b-0 md:px-6">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-gray-900">{label}</p>
        <p className="mt-0.5 text-[13px] text-gray-600">{description}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span aria-hidden="true" className="hidden text-[12px] text-gray-600 sm:inline">{enabled ? 'Activé' : 'Désactivé'}</span>
        <Switch label={label} checked={enabled} disabled={disabled} onChange={onChange} />
      </div>
    </div>
  )
}
