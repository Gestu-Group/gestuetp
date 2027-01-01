import { useEffect, useRef } from 'react'

interface Shortcuts {
  ids: string[]
  currentId: string
  onOpen: (controlId: string) => void
  onSave: () => void
  onSubmit: () => void
  onShowHelp: () => void
}

const isTyping = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

/** Raccourcis des travaux. Aucun n'agit derrière une fenêtre ouverte. */
export function useFieldworkShortcuts(shortcuts: Shortcuts): void {
  const latest = useRef(shortcuts)
  useEffect(() => { latest.current = shortcuts })

  useEffect(() => {
    const handler = (e: KeyboardEvent): void => {
      const { ids, currentId, onOpen, onSave, onSubmit, onShowHelp } = latest.current
      const command = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      if (document.querySelector('dialog[open]')) return
      if (command && key === 's') { e.preventDefault(); onSave(); return }
      if (command && e.key === 'Enter') { e.preventDefault(); if (!e.repeat) onSubmit(); return }
      if (command && (key === 'j' || key === 'k')) {
        e.preventDefault()
        const at = ids.indexOf(currentId) + (key === 'j' ? 1 : -1)
        onOpen(ids[(at + ids.length) % ids.length])
        return
      }
      if (e.key === '?' && !command && !isTyping(e.target)) { e.preventDefault(); onShowHelp() }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
}
