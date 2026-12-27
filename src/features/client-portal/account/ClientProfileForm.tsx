import { useState } from 'react'
import type { FormEvent } from 'react'
import { FormField } from '../../../components/ui/FormField'
import { required, useFieldValidation } from '../../../hooks/useFieldValidation'
import { useAuth } from '../../../hooks/useAuth'
import { useUpdateProfile } from '../../profile/useUpdateProfile'
import type { User } from '../../../types/database.types'
import { AccountCard } from './AccountCard'
import { AccountNotice } from './AccountNotice'
import { CHECK_CONNECTION, PRIMARY_BUTTON, QUIET_BUTTON } from './accountStyles'
import { checkPhone } from './checkPhone'

interface ClientProfileFormProps {
  profile: User
  description: string
}

export function ClientProfileForm({ profile, description }: ClientProfileFormProps): JSX.Element {
  const { refreshProfile } = useAuth()
  const firstName = useFieldValidation(profile.first_name, required('Indiquez votre prénom.'))
  const lastName = useFieldValidation(profile.last_name, required('Indiquez votre nom.'))
  const phone = useFieldValidation(profile.phone ?? '', checkPhone)
  const [jobTitle, setJobTitle] = useState(profile.job_title ?? '')
  const [saved, setSaved] = useState(false)
  const { updateProfile, updating, error } = useUpdateProfile()

  const isDirty = firstName.value !== profile.first_name || lastName.value !== profile.last_name
    || phone.value !== (profile.phone ?? '') || jobTitle !== (profile.job_title ?? '')

  const cancel = (): void => {
    firstName.reset(profile.first_name)
    lastName.reset(profile.last_name)
    phone.reset(profile.phone ?? '')
    setJobTitle(profile.job_title ?? '')
  }

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setSaved(false)
    for (const field of [firstName, lastName, phone]) field.forceShow()
    if (!firstName.isValid || !lastName.isValid || !phone.isValid) return
    const ok = await updateProfile(profile.id, {
      first_name: firstName.value.trim(),
      last_name: lastName.value.trim(),
      phone: phone.value.trim() || null,
      job_title: jobTitle.trim() || null,
    })
    if (!ok) return
    await refreshProfile()
    setSaved(true)
  }

  return (
    <AccountCard title="Vos informations" description={description}>
      <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4 px-4 py-4 md:px-6">
        {error && <AccountNotice tone="error" title="Vos informations ne sont pas enregistrées">{CHECK_CONNECTION}</AccountNotice>}
        {saved && !isDirty && <AccountNotice tone="success" title="Vos informations sont enregistrées" />}
        <div className="grid gap-4 md:grid-cols-2">
          <FormField id="compte-prenom" label="Prénom" value={firstName.value} onChange={firstName.onChange} onBlur={firstName.onBlur} error={firstName.error} disabled={updating} />
          <FormField id="compte-nom" label="Nom" value={lastName.value} onChange={lastName.onChange} onBlur={lastName.onBlur} error={lastName.error} disabled={updating} />
          <FormField id="compte-fonction" label="Fonction (facultatif)" value={jobTitle} onChange={setJobTitle} disabled={updating} />
          <FormField id="compte-telephone" label="Téléphone (facultatif)" type="tel" value={phone.value} onChange={phone.onChange} onBlur={phone.onBlur} error={phone.error} disabled={updating} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={updating || !isDirty} className={PRIMARY_BUTTON}>{updating ? 'Enregistrement...' : 'Enregistrer'}</button>
          {isDirty && !updating && <button type="button" onClick={cancel} className={QUIET_BUTTON}>Annuler mes modifications</button>}
        </div>
      </form>
    </AccountCard>
  )
}
