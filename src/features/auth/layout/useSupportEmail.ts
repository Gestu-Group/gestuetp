import { useBranding } from '../../branding/useBranding'
import { SUPPORT_CONTACT } from '../../support/help/helpContent'

/** Adresse d'assistance du cabinet sur son domaine, sinon celle de Gëstu. */
export function useSupportEmail(): string {
  const { branding } = useBranding()
  return branding?.support_email?.trim() || SUPPORT_CONTACT.email
}
