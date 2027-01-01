import { useState } from 'react'
import { PRIMARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import type { ActionTarget, MissionAction } from '../frame/nextAction'
import { NextActionCard } from '../overview/NextActionCard'
import { useNoteAudience } from '../scoping/useNoteAudience'
import type { MissionDetail } from '../useMissionDetail'
import { DraftGroup } from './DraftGroup'
import { DraftRemoved } from './DraftRemoved'
import { DraftSettings } from './DraftSettings'
import { EditItemDialog } from './EditItemDialog'
import { OptionalItems } from './OptionalItems'
import { GRAVITY_GROUPS, gravityOf, itemDeadline, summarizeDraft, type PlanData, type PlanItem } from './planModel'
import { RemoveItemDialog } from './RemoveItemDialog'
import { SendPlanDialog } from './SendPlanDialog'
import { usePlanDraft } from './usePlanDraft'

interface PlanDraftProps { mission: MissionDetail; data: PlanData; next: MissionAction; onGo: (target: ActionTarget) => void; onRefetch: () => void }

type Open = { kind: 'send' } | { kind: 'edit' | 'remove'; item: PlanItem } | null

/** Plan en préparation : l'équipe relit, regroupe, retire et ajuste avant que le client ne voie quoi que ce soit. */
export function PlanDraft({ mission, data, next, onGo, onRefetch }: PlanDraftProps): JSX.Element {
  const toast = useToast()
  const draft = usePlanDraft(mission.id, onRefetch)
  const [open, setOpen] = useState<Open>(null)
  const always = useNoteAudience(mission) === 'information'
  const followUp = always || (data.plan?.follow_up ?? true)
  const kept = data.items.filter((i) => i.state === 'kept').sort((a, b) => itemDeadline(a).localeCompare(itemDeadline(b)))
  const report = (error: string | null, done: string): void => { if (error) toast.info(error); else toast.success(done) }
  const restore = async (item: PlanItem): Promise<void> => report(await draft.decide(item, 'kept'), 'Action remise dans le plan')
  const toggle = async (item: PlanItem, on: boolean): Promise<void> => report(await draft.decide(item, on ? 'kept' : 'optional'), on ? 'Point d’attention ajouté au plan' : 'Point d’attention laissé dans le rapport')

  // La prochaine action peut concerner la clôture : l'envoi du plan garde alors son propre bouton.
  const elsewhere = next.target && next.target.tab !== 'action_plan'
  const sendLabel = followUp ? 'Envoyer le plan' : 'Remettre le plan'

  return (
    <div className="space-y-5">
      <NextActionCard action={elsewhere || kept.length > 0 ? next : { ...next, target: undefined }} onGo={(target) => { if (target.tab === 'action_plan') setOpen({ kind: 'send' }); else onGo(target) }} />
      {elsewhere && kept.length > 0 && <div className="flex justify-end"><button type="button" className={`${PRIMARY_BUTTON} min-h-11`} onClick={() => setOpen({ kind: 'send' })}>{sendLabel}</button></div>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          {GRAVITY_GROUPS.filter((g) => g.value !== 'observation').map((g) => (
            <DraftGroup key={g.value} title={g.title} items={kept.filter((i) => gravityOf(i) === g.value)} onEdit={(item) => setOpen({ kind: 'edit', item })} onRemove={(item) => setOpen({ kind: 'remove', item })} />
          ))}
          <OptionalItems items={data.items.filter((i) => i.state !== 'removed' && gravityOf(i) === 'observation')} busy={draft.busy} onToggle={(i, on) => void toggle(i, on)} onEdit={(item) => setOpen({ kind: 'edit', item })} />
          <DraftRemoved items={data.items.filter((i) => i.state === 'removed')} busy={draft.busy} onRestore={(i) => void restore(i)} />
        </div>
        <DraftSettings plan={data.plan} followUp={followUp} always={always} draft={draft} />
      </div>
      {open?.kind === 'edit' && <EditItemDialog item={open.item} items={data.items} draft={draft} onClose={() => setOpen(null)} onRemove={() => setOpen({ kind: 'remove', item: open.item })} />}
      {open?.kind === 'remove' && <RemoveItemDialog item={open.item} draft={draft} onClose={() => setOpen(null)} />}
      {open?.kind === 'send' && data.plan && (
        <SendPlanDialog mission={mission} summary={summarizeDraft(data.items)} followUp={followUp} seenAt={data.plan.updated_at} onClose={() => setOpen(null)} onSent={onRefetch} />
      )}
    </div>
  )
}
