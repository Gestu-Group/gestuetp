const MIN_DIGITS = 8
const EXAMPLE = 'Exemple : +221 77 000 00 00'

/** Numéro facultatif ; s'il est rempli, il doit être complet. */
export function checkPhone(value: string): string | null {
  const phone = value.trim()
  if (phone === '') return null
  if (!/^\+?[\d\s().-]+$/.test(phone)) return `Utilisez seulement des chiffres. ${EXAMPLE}`
  return phone.replace(/\D/g, '').length < MIN_DIGITS ? `Il manque des chiffres. ${EXAMPLE}` : null
}
