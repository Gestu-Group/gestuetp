import { describe, expect, it } from 'vitest'
import type { AssessmentVersion, VersionFinding } from '../../../../types/database.types'
import { compareVersions, wordDiff } from './versionDiff'

const finding = (over: Partial<VersionFinding> = {}): VersionFinding => ({ id: 'f1', classification: 'major_nc', description: 'Aucune procédure.', risk: null, recommendation: 'Écrire la procédure.', priority: 'high', proposed_deadline: null, proof: null, ...over })
const version = (over: Partial<AssessmentVersion> = {}): AssessmentVersion => ({
  id: 'v', assessment_id: 'a', version: 1, validation_id: null, submitted_by: null, submitted_at: '2027-01-01T10:00:00Z', conformity_level: 'nc', override_reason: null,
  na_reason: null, na_details: null, notes: null, observations: null, findings: [finding()], documents: [], gap: null, ...over,
})

describe('wordDiff', () => {
  const rebuild = (before: string, after: string): void => {
    const parts = wordDiff(before, after)
    expect(parts.filter((p) => p.kind !== 'added').map((p) => p.text).join('')).toBe(before)
    expect(parts.filter((p) => p.kind !== 'removed').map((p) => p.text).join('')).toBe(after)
  }
  it('montre seulement les mots changés', () => {
    expect(wordDiff('La revue est annuelle', 'La revue est trimestrielle')).toEqual([
      { kind: 'same', text: 'La revue est ' }, { kind: 'removed', text: 'annuelle' }, { kind: 'added', text: 'trimestrielle' },
    ])
  })
  it('redonne toujours les deux textes complets', () => {
    rebuild('', 'Un texte')
    rebuild('Un texte\nsur deux lignes', '')
    rebuild('a b c d e f', 'b x d f g')
    rebuild(Array.from({ length: 900 }, (_, i) => `m${i}`).join(' '), Array.from({ length: 900 }, (_, i) => `n${i}`).join(' '))
  })
})

describe('compareVersions', () => {
  it('ne signale rien quand rien ne change', () => {
    expect(compareVersions(version(), version({ version: 2, observations: ' ' })).empty).toBe(true)
  })
  it('rapproche les constats par identifiant', () => {
    const changes = compareVersions(version(), version({ conformity_level: 'pc', findings: [finding({ id: 'f2', description: 'Nouveau' }), finding({ classification: 'minor_nc' })], documents: ['Preuve.pdf'] }))
    expect(changes.fields).toEqual([{ label: 'Conclusion', before: 'Non conforme', after: 'Partiellement conforme' }])
    expect(changes.findings.map((f) => [f.id, f.state])).toEqual([['f2', 'added'], ['f1', 'changed']])
    expect(changes.findings[1].fields.map((f) => f.label)).toEqual(['Type'])
    expect(changes.documents).toEqual({ added: ['Preuve.pdf'], removed: [] })
  })
  it('garde le contenu d’un constat retiré', () => {
    const [gone] = compareVersions(version(), version({ findings: [] })).findings
    expect(gone.state).toBe('removed')
    expect(gone.fields.find((f) => f.label === 'Constat')?.before).toBe('Aucune procédure.')
  })
})
