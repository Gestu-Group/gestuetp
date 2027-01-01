/** Étape où un rapport a échoué. La référence, affichée à l'écran, permet au support de la retrouver. */
const FAILURES = {
  read: ['Les données du rapport n’ont pas pu être lues', 'R1'],
  build: ['Le rapport n’a pas pu être mis en page', 'R2'],
  upload: ['Le rapport est prêt, mais son envoi a échoué', 'R3'],
} as const

/** Journalise la cause et rend un message à afficher. */
export function reportFailure(step: keyof typeof FAILURES, cause: unknown): Error {
  const [text, ref] = FAILURES[step]
  console.error(`rapport ${ref}:`, cause instanceof Error ? cause.message : cause)
  return new Error(`${text}. Réessayez dans un instant. Si cela se répète, signalez la référence ${ref}.`)
}
