import { describe, expect, it } from 'vitest'
import { SECTION_CATALOG } from '../audit-report-v2/section-catalog'
import { withRequiredSections } from './requiredSections'

const keys = (list: { key: string }[]): string[] => list.map((s) => s.key)
const on = (key: string): { key: string; visible: boolean } => ({ key, visible: true })

describe('withRequiredSections', () => {
  it('insère les réserves avant la conclusion dans un ancien modèle', () => {
    expect(keys(withRequiredSections([on('context'), on('conclusion'), on('annex_glossary')], SECTION_CATALOG)))
      .toEqual(['context', 'client_reserves', 'conclusion', 'annex_glossary'])
  })
  it('les place avant les annexes sans conclusion, sinon à la fin', () => {
    expect(keys(withRequiredSections([on('context'), on('annex_glossary')], SECTION_CATALOG))).toEqual(['context', 'client_reserves', 'annex_glossary'])
    expect(keys(withRequiredSections([on('context')], SECTION_CATALOG))).toEqual(['context', 'client_reserves'])
  })
  it('garde la position choisie et réaffiche une section masquée', () => {
    const out = withRequiredSections([{ key: 'client_reserves', visible: false }, on('context'), { key: 'synthesis', visible: false }], SECTION_CATALOG)
    expect(out).toEqual([on('client_reserves'), on('context'), { key: 'synthesis', visible: false }])
  })
})
