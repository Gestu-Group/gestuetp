import { useState } from 'react'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { useCabinetPermissions } from '../../../../hooks/useCabinetPermissions'
import { useToast } from '../../../../hooks/useToast'
import { supabase } from '../../../../lib/supabase'
import { HINT } from '../formStyles'
import type { ClientLists } from './scopeDraft'

interface ScopeSourceNoticeProps {
  missionId: string
  /** Audit de sa propre organisation : il n'y a pas de fiche client. */
  ownOrganization: boolean
  /** La fiche n'a pas pu être lue. */
  unread: boolean
  lists: ClientLists
  /** Noms de la mission absents de la fiche du client. */
  missing: number
  beforeSave: () => Promise<boolean>
  onAskClient?: () => void
  onClientUpdated: () => void
}

/** D'où viennent les cases à cocher, et comment compléter une fiche vide. */
export function ScopeSourceNotice({ missionId, ownOrganization, unread, lists, missing, beforeSave, onAskClient, onClientUpdated }: ScopeSourceNoticeProps): JSX.Element {
  const { canManageClients } = useCabinetPermissions()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const empty = lists.sites.length === 0 && lists.systems.length === 0

  const complete = async (): Promise<void> => {
    setBusy(true)
    if (await beforeSave()) {
      const { data, error } = await supabase.rpc('add_scope_to_client', { p_mission_id: missionId })
      if (error || data !== 'ok') toast.error(data === 'no_sheet' ? 'Cette organisation n’a pas de fiche client à compléter.' : 'La fiche n’est pas mise à jour. Réessayez dans un instant.', error ?? undefined)
      else { toast.success('Fiche complétée', { description: 'Ces noms seront proposés à la prochaine mission.' }); onClientUpdated() }
    }
    setBusy(false)
  }

  if (ownOrganization) return <p className={HINT}>Ajoutez les sites et les systèmes concernés par cet audit.</p>
  if (unread) return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold-400 bg-gold-50 p-3 text-[13px] text-gray-900">
      <p className="min-w-0 flex-1 basis-60">La fiche de l&rsquo;organisation ne se charge pas. Vous pouvez réessayer, ou remplir cette partie ici.</p>
      <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={onClientUpdated}>Réessayer</button>
    </div>
  )
  return (
    <>
      {!empty ? <p className={HINT}>Repris de la fiche de l&rsquo;organisation. Décochez ce qui n&rsquo;est pas concerné, ou ajoutez ce qui manque.</p> : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold-400 bg-gold-50 p-3">
          <p className="min-w-0 flex-1 basis-60 text-[13px] text-gray-900"><strong className="block font-semibold">La fiche ne contient ni site ni système.</strong>Ajoutez-les ici{onAskClient ? ', ou posez la question dans le questionnaire' : ''}.</p>
          {onAskClient && <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={onAskClient}>Demander au client</button>}
        </div>
      )}
      {missing > 0 && canManageClients && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-50 p-3">
          <p className="min-w-0 flex-1 basis-60 text-[13px] text-gray-700">{missing > 1 ? `${missing} noms ne sont pas` : 'Un nom n’est pas'} dans la fiche de l&rsquo;organisation.</p>
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={busy} onClick={() => void complete()}>Compléter aussi la fiche</button>
        </div>
      )}
    </>
  )
}
