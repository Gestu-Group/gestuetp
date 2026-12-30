import { Check, FileText, Mail, TriangleAlert, Users } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge'
import type { CabinetClient } from '../../../types/database.types'
import type { ScopingTab } from '../missionTab'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import type { ScopingItem } from './scopingChecklist'

export interface ScopingNotice { ok: boolean; text: string }

interface ScopingProgressSidebarProps {
  client: CabinetClient | null
  items: ScopingItem[]
  onRemindClient: () => void
  onGenerateNote: () => void
  onValidateScoping: () => void
  /** Chef de mission, associé ou permission d'affecter l'équipe. */
  canValidateScoping: boolean
  onInvitePortal: () => void
  onNavigate: (tab: ScopingTab) => void
  actionLoading: boolean
  notice: ScopingNotice | null
  /** Portail côté partie auditée disponible (faux en édition Entreprise ou mission réflexive, RFC 0013 F5). */
  showPortal: boolean
}

const TITLE = 'mb-3 text-[13px] font-semibold text-gray-900'
const IMPACT = { fort: ['Fort', 'red'], moyen: ['Moyen', 'gold'], faible: ['Faible', 'gray'] } as const

export function ScopingProgressSidebar({ client, items, onRemindClient, onGenerateNote, onValidateScoping, canValidateScoping, onInvitePortal, onNavigate, actionLoading, notice, showPortal }: ScopingProgressSidebarProps): JSX.Element {
  const wide = `${SECONDARY_BUTTON} w-full gap-2`
  return (
    <div className="divide-y divide-gray-200 bg-[#FAFAF8]">
      <section className="p-4">
        <h3 className={TITLE}>Pour terminer le cadrage</h3>
        <ul>
          {items.map((item) => (
            <li key={item.key}>
              <button type="button" onClick={() => onNavigate(item.key)} className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-forest-50">
                <span role="img" aria-label={item.done ? 'Fait' : 'À faire'} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${item.done ? 'bg-forest-700 text-white' : 'border-2 border-gray-400 bg-white'}`}>
                  {item.done && <Check size={13} />}
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block text-[13px] font-medium text-gray-900">{item.label}</span>
                  <span className="block text-xs text-gray-600">{item.detail}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {client && client.exigences_reglementaires.length > 0 && (
        <section className="p-4">
          <h3 className={TITLE}>Réglementations</h3>
          <ul className="space-y-2">
            {client.exigences_reglementaires.map((e) => {
              const [label, variant] = e.impact === 'fort' ? IMPACT.fort : e.impact === 'moyen' ? IMPACT.moyen : IMPACT.faible
              return <li key={e.nom} className="flex items-start gap-2 text-[13px] text-gray-800"><Badge label={label} variant={variant} /><span className="min-w-0">{e.nom}</span></li>
            })}
          </ul>
        </section>
      )}

      <section className="space-y-2 p-4">
        <h3 className={TITLE}>Actions</h3>
        {notice && (
          <p role={notice.ok ? 'status' : 'alert'} className={`flex items-start gap-2 rounded-lg border p-3 text-[13px] ${notice.ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
            {notice.ok ? <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0" /> : <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />}
            <span>{notice.text}</span>
          </p>
        )}
        {showPortal && <button type="button" onClick={onInvitePortal} disabled={actionLoading} className={wide}><Users size={16} aria-hidden="true" /> Inviter au portail</button>}
        {showPortal && <button type="button" onClick={onRemindClient} disabled={actionLoading} className={wide}><Mail size={16} aria-hidden="true" /> Relancer le client</button>}
        <button type="button" onClick={onGenerateNote} disabled={actionLoading} className={wide}><FileText size={16} aria-hidden="true" /> Générer la note de cadrage</button>
        <button type="button" onClick={onValidateScoping} disabled={actionLoading || !canValidateScoping} className={`${PRIMARY_BUTTON} w-full gap-2`}><Check size={16} aria-hidden="true" /> Valider le cadrage</button>
        {!canValidateScoping && <p className="text-xs text-gray-600">Réservé au chef de mission, à l&rsquo;associé et aux personnes qui affectent l&rsquo;équipe.</p>}
      </section>
    </div>
  )
}
