/** Amène le premier champ signalé à l'écran, une fois les messages affichés. Un message flottant couvrirait le bouton de soumission. */
export function showFirstError(): void {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const error = document.querySelector('[data-field-error]')
    error?.scrollIntoView({ block: 'center' })
    error?.parentElement?.querySelector<HTMLElement>('select, textarea, button')?.focus({ preventScroll: true })
  }))
}
