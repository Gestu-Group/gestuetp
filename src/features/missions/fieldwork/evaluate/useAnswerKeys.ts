import { useEffect, useState } from 'react'

const KEY = 'gestu:fieldwork-number-keys'
const CHANGED = 'gestu:number-keys'
const read = (): boolean => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } }

/** Répondre avec les chiffres : actif au départ, désactivable (WCAG 2.1.4). */
export function useNumberKeysPreference(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(read)
  useEffect(() => {
    const sync = (): void => setOn(read())
    window.addEventListener(CHANGED, sync)
    return () => window.removeEventListener(CHANGED, sync)
  }, [])
  return [on, (next) => {
    try { localStorage.setItem(KEY, next ? 'on' : 'off') } catch { /* réglage non conservé, sans conséquence */ }
    window.dispatchEvent(new Event(CHANGED))
  }]
}

const isTyping = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

/** Appelle `onNumber` avec la position choisie (0 pour la touche 1), hors saisie et hors fenêtre ouverte. */
export function useAnswerKeys(enabled: boolean, count: number, onNumber: (index: number) => void): void {
  useEffect(() => {
    if (!enabled) return
    const handler = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target) || document.querySelector('dialog[open]')) return
      // Position physique d'abord : sur un clavier français, les chiffres du haut demandent Maj.
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]
      const index = Number(digit ?? 0) - 1
      if (index < 0 || index >= count) return
      e.preventDefault()
      onNumber(index)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [enabled, count, onNumber])
}
