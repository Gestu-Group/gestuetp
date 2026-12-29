import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { FIELD_INPUT, FIELD_LABEL } from '../vault/authFieldStyles'

interface PasswordFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  /** Aide le gestionnaire de mots de passe à proposer le bon. */
  autoComplete: 'current-password' | 'new-password'
  disabled?: boolean
  /** Taille des écrans d'accès. */
  large?: boolean
}

/** Mot de passe que la personne peut afficher pour se relire. */
export function PasswordField({ id, label, value, onChange, autoComplete, disabled = false, large = false }: PasswordFieldProps): JSX.Element {
  const [shown, setShown] = useState(false)
  return (
    <div>
      <label htmlFor={id} className={large ? FIELD_LABEL : 'block text-[13px] font-medium text-gray-700'}>{label}</label>
      <div className={`relative ${large ? '' : 'mt-1'}`}>
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          required
          disabled={disabled}
          className={large ? `${FIELD_INPUT} pr-12` : 'block w-full pr-12'}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-gray-500 hover:text-gray-800"
        >
          {shown ? <EyeOff size={large ? 20 : 16} /> : <Eye size={large ? 20 : 16} />}
        </button>
      </div>
    </div>
  )
}
