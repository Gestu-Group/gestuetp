/** Nombre accordé : `plural(2, 'contrôle', 'contrôles')` → « 2 contrôles ». */
export const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`
