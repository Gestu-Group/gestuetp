import { useState } from 'react'
import { Smartphone } from 'lucide-react'
import { AddAuthenticatorDialog } from '../../account/mfa/AddAuthenticatorDialog'
import { RemoveAuthenticatorDialog } from '../../account/mfa/RemoveAuthenticatorDialog'
import type { TotpFactor } from '../../auth/mfa/useMfa'
import { useTotpFactors } from '../../auth/mfa/useTotpFactors'
import { AccountCard } from './AccountCard'
import { AccountNotice } from './AccountNotice'
import { CHECK_CONNECTION, PRIMARY_BUTTON, SECONDARY_BUTTON } from './accountStyles'

const formatDate = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

/** Appareils de double vérification. Le seul appareil restant ne peut pas être retiré. */
export function DevicesCard(): JSX.Element {
  const { factors, loading, failed, reload } = useTotpFactors()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<TotpFactor | null>(null)
  const isOnly = factors.length === 1

  return (
    <AccountCard title="Double vérification" description="Un code de votre application est demandé à chaque connexion.">
      {failed ? (
        <div className="p-4 md:px-6">
          <AccountNotice tone="error" title="La liste de vos appareils ne se charge pas" onRetry={reload}>
            La double vérification reste active. {CHECK_CONNECTION}
          </AccountNotice>
        </div>
      ) : loading && factors.length === 0 ? (
        <p role="status" className="px-4 py-4 text-[13px] text-gray-600 md:px-6">Chargement de vos appareils</p>
      ) : (
        <>
          {isOnly && (
            <div className="px-4 pt-4 md:px-6">
              <AccountNotice tone="info" title="Ajoutez un second appareil">Si vous perdez votre téléphone, vous pourrez encore vous connecter.</AccountNotice>
            </div>
          )}
          <ul className="divide-y divide-gray-200 border-b border-gray-200">
            {factors.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 px-4 py-3 md:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <Smartphone size={18} aria-hidden="true" className="shrink-0 text-gray-600" />
                  <div className="min-w-0">
                    <p className="break-words text-[13px] font-semibold text-gray-900">{f.friendlyName}</p>
                    <p className="text-[12px] text-gray-600">Ajouté le {formatDate(f.createdAt)}</p>
                  </div>
                </div>
                {!isOnly && <button type="button" onClick={() => setRemoving(f)} aria-label={`Retirer ${f.friendlyName}`} className={`${SECONDARY_BUTTON} shrink-0`}>Retirer</button>}
              </li>
            ))}
          </ul>
          <div className="px-4 py-4 md:px-6">
            <button type="button" onClick={() => setAdding(true)} className={isOnly ? PRIMARY_BUTTON : SECONDARY_BUTTON}>Ajouter un appareil</button>
            {isOnly && <p className="mt-2 text-[13px] text-gray-600">Vous ne pouvez pas retirer votre seul appareil.</p>}
          </div>
        </>
      )}
      <AddAuthenticatorDialog open={adding} onClose={() => setAdding(false)} onAdded={reload} title="Ajouter un appareil" />
      <RemoveAuthenticatorDialog open={removing !== null} onClose={() => setRemoving(null)} factor={removing} onRemoved={reload} title="Retirer un appareil" />
    </AccountCard>
  )
}
