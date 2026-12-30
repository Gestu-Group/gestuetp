import { useState } from 'react'
import { Check, ChevronDown, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useOnboardingTasks } from './useOnboardingTasks'
import { useDismissedTips } from '../../hooks/useDismissedTips'

/**
 * « Prise en main », sur le Hub. Les étapes dépendent des droits de la personne et leur
 * avancement est déduit des données. Disparaît quand tout est fait, ou une fois masquée.
 */
const TIP_KEY = 'onboarding.checklist'
const OPEN_KEY = 'gestu.onboarding.panelOpen'

function readStoredOpen(): boolean | null {
  try {
    const v = localStorage.getItem(OPEN_KEY)
    return v === null ? null : v === '1'
  } catch { return null }
}

export function OnboardingProgress(): JSX.Element | null {
  const { loading, tasks, doneCount, totalCount } = useOnboardingTasks()
  const { isDismissed, dismiss, loading: tipLoading } = useDismissedTips()
  const [override, setOverride] = useState<boolean | null>(readStoredOpen)

  if (loading || tipLoading) return null
  if (totalCount === 0 || doneCount >= totalCount) return null
  if (isDismissed(TIP_KEY)) return null

  // Ouvert par défaut pour un tout nouveau compte (rien de fait), replié ensuite.
  const open = override ?? doneCount === 0

  const toggle = (): void => {
    const next = !open
    setOverride(next)
    try { localStorage.setItem(OPEN_KEY, next ? '1' : '0') } catch { /* stockage indisponible */ }
  }

  return (
    <section aria-labelledby="hub-prise-en-main" className="rounded-xl border border-gray-200 bg-white px-3 py-2 sm:px-4">
      <div className="flex items-center gap-2">
        <h2 id="hub-prise-en-main" className="min-w-0 flex-1">
          <button type="button" onClick={toggle} aria-expanded={open} aria-controls="hub-etapes" className="flex min-h-11 w-full items-center gap-3 rounded-lg px-1 text-left">
            {open ? <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-gray-600" /> : <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-gray-600" />}
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-3">
              <span className="text-[16px] font-semibold leading-6 text-gray-900">Prise en main</span>
              <span className="text-[14px] leading-5 text-gray-700">{doneCount} étape{doneCount > 1 ? 's' : ''} sur {totalCount} terminée{doneCount > 1 ? 's' : ''}</span>
            </span>
          </button>
        </h2>
        <button type="button" onClick={() => void dismiss(TIP_KEY)} aria-label="Masquer la prise en main" className="min-h-11 shrink-0 rounded-lg px-3 text-[14px] font-semibold text-gray-700 hover:bg-gray-100">
          Masquer
        </button>
      </div>

      {open && (
        <ul id="hub-etapes" className="pb-1">
          {tasks.map((t) => (
            <li key={t.key}>
              <Link to={t.to} className="flex min-h-11 items-center gap-3 rounded-lg px-1 text-[14px] leading-5 hover:bg-forest-50">
                <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${t.done ? 'border-forest-700 bg-forest-700 text-white' : 'border-gray-500'}`}>
                  {t.done && <Check size={12} strokeWidth={3} />}
                </span>
                <span className={`flex-1 ${t.done ? 'text-gray-600' : 'font-medium text-gray-900'}`}>{t.label}{t.done && <span className="sr-only">, terminé</span>}</span>
                {!t.done && <ChevronRight size={16} aria-hidden="true" className="text-gray-600" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
