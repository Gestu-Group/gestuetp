import type { MissionContact } from '../missionContacts'
import { CARD, HomeSection } from './HomeSection'

/** L'interlocuteur du client sur une mission. Rien ne s'affiche si son nom n'est pas connu. */
export function MissionContactCard({ contact }: { contact: MissionContact }): JSX.Element | null {
  if (!contact.lead_name) return null
  const initials = contact.lead_name.split(/\s+/).map((word) => word[0]).slice(0, 2).join('').toUpperCase()
  return (
    <HomeSection id="contact" title="Votre contact">
      <div className={`flex items-center gap-3.5 p-4 ${CARD}`}>
        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-forest-50 text-[14px] font-bold text-forest-900">{initials}</span>
        <div className="min-w-0 text-[13px]">
          <p className="break-words font-semibold text-gray-900">{contact.lead_name}</p>
          <p className="mt-0.5 break-words text-gray-700">{['Chef de mission', contact.cabinet_name].filter(Boolean).join(', ')}</p>
        </div>
      </div>
    </HomeSection>
  )
}
