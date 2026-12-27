interface SwitchProps {
  /** Nom du réglage, lu par les lecteurs d'écran. */
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}

/** Interrupteur activé / désactivé. */
export function Switch({ label, checked, disabled = false, onChange }: SwitchProps): JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700 ${checked ? 'bg-forest-700' : 'bg-gray-400'} ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
    >
      <span className={`absolute top-[2px] h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-[2px]'}`} />
    </button>
  )
}
