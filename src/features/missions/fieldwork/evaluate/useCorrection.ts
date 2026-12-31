import { useState } from 'react'

export interface Correction { text: string; set: (text: string) => void; clear: () => void }

const keyOf = (id: string): string => `gestu:correction:${id}`

/** « Ce que vous avez corrigé » : gardé dans cet onglet du navigateur jusqu'à la soumission. */
export function useCorrection(assessmentId: string): Correction {
  const [text, setText] = useState(() => { try { return sessionStorage.getItem(keyOf(assessmentId)) ?? '' } catch { return '' } })
  const store = (value: string): void => {
    setText(value)
    try { if (value) sessionStorage.setItem(keyOf(assessmentId), value); else sessionStorage.removeItem(keyOf(assessmentId)) } catch { /* texte gardé à l'écran seulement */ }
  }
  return { text, set: store, clear: () => store('') }
}
