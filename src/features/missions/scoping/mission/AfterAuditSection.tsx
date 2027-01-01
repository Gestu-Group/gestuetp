import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { useToast } from '../../../../hooks/useToast'
import { usePlanDraft } from '../../action-plan/usePlanDraft'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import type { MissionDetail } from '../../useMissionDetail'
import { useNoteAudience } from '../useNoteAudience'
import { useFollowUpChoice } from './useFollowUpChoice'

const CHOICES = [
  { value: true, label: 'Le suivre avec le client', effect: 'Il répond à chaque action, puis envoie une preuve que vous vérifiez.' },
  { value: false, label: 'Le remettre au client, sans suivi', effect: 'Il reçoit le plan final et le mène de son côté. La mission est alors terminée.' },
]

/** Ce qui est convenu avec le client pour la suite. Sans objet pour un régulateur : le plan est toujours suivi. */
export function AfterAuditSection({ mission, visible }: { mission: MissionDetail; visible: boolean }): JSX.Element | null {
  const toast = useToast()
  const always = useNoteAudience(mission) === 'information'
  const choice = useFollowUpChoice(mission.id, visible && !always)
  const plan = usePlanDraft(mission.id, choice.reload)
  if (always) return null
  const change = async (followUp: boolean): Promise<void> => {
    const error = await plan.setOptions({ followUp })
    if (error) { toast.info(error); choice.reload() } else toast.success('Choix enregistré')
  }
  return (
    <section className={`${CARD} space-y-3`}>
      <h2 className={CARD_TITLE}>Après l&rsquo;audit</h2>
      {choice.failed && <div className="space-y-3"><ErrorAlert message="Ce choix ne se charge pas." /><button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={choice.reload}>Réessayer</button></div>}
      {choice.followUp !== null && (
        <fieldset disabled={choice.sent} aria-busy={plan.busy} className="min-w-0">
          <legend className="text-sm font-semibold text-gray-900">Que devient le plan d&rsquo;action ?</legend>
          <p className="text-[13px] text-gray-600">{choice.sent ? 'Le plan est déjà parti : ce choix ne change plus.' : 'La note de cadrage le précise au client. Vous pourrez encore changer avant l’envoi du plan.'}</p>
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            {CHOICES.map((c) => (
              <label key={c.label} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 text-[13px] ${choice.followUp === c.value ? 'border-forest-700 bg-forest-50' : 'border-gray-300'}`}>
                <input type="radio" name="follow-up" className="mt-0.5 h-5 w-5 shrink-0 accent-forest-700" checked={choice.followUp === c.value} aria-disabled={plan.busy} onChange={() => { if (!plan.busy) void change(c.value) }} />
                <span><span className="block text-sm font-semibold text-gray-900">{c.label}</span><span className="text-gray-700">{c.effect}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </section>
  )
}
