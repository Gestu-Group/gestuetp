import { useState } from 'react'
import { AccountCard } from './AccountCard'
import { AccountNotice } from './AccountNotice'
import { PasswordForm } from './PasswordForm'
import { SECONDARY_BUTTON } from './accountStyles'

export function PasswordCard(): JSX.Element {
  const [editing, setEditing] = useState(false)
  const [changed, setChanged] = useState(false)

  return (
    <AccountCard title="Mot de passe" description={editing ? "Choisissez un mot de passe que vous n'utilisez nulle part ailleurs." : undefined}>
      <div className="space-y-3 px-4 py-4 md:px-6">
        {editing ? (
          <PasswordForm onCancel={() => setEditing(false)} onChanged={() => { setEditing(false); setChanged(true) }} />
        ) : (
          <>
            {changed && (
              <AccountNotice tone="success" title="Votre mot de passe est changé">
                Vos autres appareils sont déconnectés. Un e-mail de confirmation vous est envoyé.
              </AccountNotice>
            )}
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] text-gray-700">{changed ? "Changé aujourd'hui." : "Changez-le si vous pensez que quelqu'un le connaît."}</p>
              <button type="button" onClick={() => { setChanged(false); setEditing(true) }} className={SECONDARY_BUTTON}>Changer</button>
            </div>
          </>
        )}
      </div>
    </AccountCard>
  )
}
