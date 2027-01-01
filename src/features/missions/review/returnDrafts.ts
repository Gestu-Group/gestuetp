const keyOf = (assessmentId: string): string => `gestu:return:${assessmentId}`

/** Motif de renvoi commencé : gardé dans cet onglet du navigateur jusqu'à l'envoi. */
export function readReturnDraft(assessmentId: string): string {
  try { return sessionStorage.getItem(keyOf(assessmentId)) ?? '' } catch { return '' }
}

export function saveReturnDraft(assessmentId: string, text: string): void {
  try { if (text) sessionStorage.setItem(keyOf(assessmentId), text); else sessionStorage.removeItem(keyOf(assessmentId)) } catch { /* texte gardé à l'écran seulement */ }
}
