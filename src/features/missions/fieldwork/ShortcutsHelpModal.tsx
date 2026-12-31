import { Modal } from '../../../components/ui/Modal'
import { CHECK } from '../scoping/formStyles'
import { useNumberKeysPreference } from './evaluate/useAnswerKeys'

const SHORTCUTS: [string, string][] = [
  ['Répondre à « Qu’avez-vous constaté ? »', '1 à 9'],
  ['Soumettre le contrôle', 'Ctrl + Entrée'],
  ['Contrôle suivant', 'Ctrl + J'],
  ['Contrôle précédent', 'Ctrl + K'],
  ['Enregistrer maintenant', 'Ctrl + S'],
  ['Afficher cette liste', '?'],
]

export function ShortcutsHelpModal({ onClose }: { onClose: () => void }): JSX.Element {
  const [numbers, setNumbers] = useNumberKeysPreference()
  return (
    <Modal open onClose={onClose} title="Raccourcis clavier">
      <div className="space-y-4 text-[13px] text-gray-900">
        <dl className="divide-y divide-gray-200">
          {SHORTCUTS.map(([label, keys]) => <div key={label} className="flex items-center justify-between gap-4 py-2.5"><dt>{label}</dt><dd className="shrink-0 font-semibold">{keys}</dd></div>)}
        </dl>
        <p className="text-gray-700">Sur Mac, la touche Commande fonctionne aussi à la place de Ctrl.</p>
        <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className={CHECK} checked={numbers} onChange={(e) => setNumbers(e.target.checked)} /> Répondre avec les chiffres</label>
      </div>
    </Modal>
  )
}
