/** Rubriques de l'onglet « Échanges ». Le nom dans l'adresse est repris par les messages (_shared/client-exchanges.ts). */
export const EXCHANGE_SECTIONS = [
  { key: 'documents', label: 'Documents' },
  { key: 'questionnaire', label: 'Questionnaire' },
  { key: 'entretiens', label: 'Entretiens' },
] as const

export type ExchangeSection = typeof EXCHANGE_SECTIONS[number]['key']

export const parseSection = (value: string | null): ExchangeSection =>
  EXCHANGE_SECTIONS.find((s) => s.key === value)?.key ?? 'documents'

export const PRIMARY = 'min-h-[40px] px-4 py-2 rounded-lg bg-forest-700 text-white text-[13.5px] font-semibold hover:bg-forest-900 disabled:opacity-60'
export const SECONDARY = 'min-h-[40px] px-4 py-2 rounded-lg border border-gray-300 bg-white text-gray-900 text-[13.5px] font-semibold hover:border-forest-700 disabled:opacity-60'
