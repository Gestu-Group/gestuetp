/** Contrôles d'une adresse avant d'y envoyer une invitation. */

const FORMAT = /^[^\s@,;<>()"]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/

export const normalizeEmail = (raw: unknown): string => typeof raw === 'string' ? raw.trim().toLowerCase() : ''

/** Motif ILIKE qui ne reconnaît que cette adresse, sans tenir compte des majuscules. */
export const sameEmail = (email: string): string => email.replace(/[\\%_]/g, (c) => `\\${c}`)

async function hasRecord(domain: string, type: 'MX' | 'A' | 'AAAA'): Promise<boolean> {
  try {
    if (type !== 'MX') return (await Deno.resolveDns(`${domain}.`, type)).length > 0
    // Un MX « . » dit que le domaine ne reçoit aucun e-mail (RFC 7505).
    const records = await Deno.resolveDns(`${domain}.`, 'MX')
    return records.some((r) => r.exchange !== '.' && r.exchange !== '')
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return false
    throw err
  }
}

/**
 * Motif de refus, ou null. Seuls le format et le domaine se vérifient : aucun service ne dit
 * de façon fiable si une boîte existe. Une panne du contrôle ne bloque jamais l'invitation.
 */
export async function emailRefusal(email: string): Promise<string | null> {
  if (email.length > 254 || !FORMAT.test(email)) return 'Cette adresse e-mail n\'est pas valide. Vérifiez-la.'
  const domain = email.slice(email.lastIndexOf('@') + 1)
  try {
    const checks = (async () => await hasRecord(domain, 'MX') || await hasRecord(domain, 'A') || await hasRecord(domain, 'AAAA'))()
    checks.catch(() => {})
    let timer: number | undefined
    const late = new Promise<boolean>((done) => { timer = setTimeout(() => done(true), 4000) })
    const reachable = await Promise.race([checks, late])
    clearTimeout(timer)
    return reachable ? null : `Le domaine « ${domain} » ne reçoit pas d'e-mails. Vérifiez l'adresse.`
  } catch (err) {
    console.warn('[email-address] contrôle du domaine impossible:', err instanceof Error ? err.message : err)
    return null
  }
}
