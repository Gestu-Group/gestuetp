import { describe, expect, it } from 'vitest'
import type { AssessmentEvidenceGap, AssessmentStatus, FindingClassification } from '../../../types/database.types'
import { associateGroups, canDecide, leadOnly, pointsToCheck, reviewGroups, type GroupContext, type ReviewEntry } from './reviewModel'

interface Spec { status?: AssessmentStatus; level?: string; finding?: FindingClassification; risk?: boolean; by?: string; /** Date de la dernière soumission, quand l'associé a relu le contrôle à la date 2. */ read?: string }
// Cast : seuls les champs lus par la relecture sont fournis.
const entry = (id: string, { status = 'in_review', level = 'c', finding, risk = false, by = 'aud', read }: Spec = {}): ReviewEntry => ({
  item: { controlId: id, code: id, name: id, risk: risk ? {} : null },
  assessment: { id, status, conformity_level: level, auditor_id: by, findings: finding ? [{ classification: finding }] : [], validations: read ? [{ stage: 'associate_review', decision: 'approved', created_at: '2' }, { stage: 'auditor_submitted', decision: 'approved', created_at: read }] : [] },
}) as unknown as ReviewEntry
const ctx = (isLead: boolean, isAssociate = !isLead): GroupContext => ({ mission: { status: 'internal_review', lead_auditor_id: 'lead' }, reviewer: { isLead, isAssociate }, leadName: 'Awa Diop' })
const ids = (groups: { key: string; entries: ReviewEntry[] }[]): Record<string, string[]> => Object.fromEntries(groups.map((g) => [g.key, g.entries.map((e) => e.item.controlId)]))

describe('canDecide', () => {
  const lead = { isLead: true, isAssociate: false }
  const associate = { isLead: false, isAssociate: true }
  it('le chef relit, puis l’associé', () => {
    for (const status of ['fieldwork', 'internal_review', 'client_review']) {
      expect([canDecide('submitted', lead, status), canDecide('in_review', lead, status)]).toEqual([true, false])
      expect([canDecide('submitted', associate, status), canDecide('in_review', associate, status)]).toEqual([false, true])
    }
  })
  it('une personne qui tient les deux rôles décide à chaque étape, plus personne après la clôture', () => {
    const both = { isLead: true, isAssociate: true }
    expect(canDecide('submitted', both, 'fieldwork') && canDecide('in_review', both, 'fieldwork')).toBe(true)
    expect(canDecide('submitted', both, 'closure')).toBe(false)
  })
})

describe('répartition', () => {
  const entries = [
    entry('ecart', { level: 'nc', finding: 'major_nc', status: 'approved', read: '1' }), entry('mineur', { level: 'lc', finding: 'minor_nc' }), entry('risque', { risk: true }),
    entry('chef', { by: 'lead' }), entry('simple', { status: 'approved' }), entry('attente', { status: 'submitted' }), entry('renvoi', { status: 'rejected', level: 'nc' }),
  ]
  it('l’associé relit écarts, risques et travail du chef, une seule fois chacun', () => {
    const groups = associateGroups(entries, ctx(false))
    expect(ids(groups)).toEqual({ gaps: ['ecart', 'mineur'], priority: ['risque'], lead: ['chef'], other: [] })
    expect(groups[0].read).toBe(1)
    expect(leadOnly(entries, ctx(false)).map((e) => e.item.controlId)).toEqual(['simple'])
  })
  it('un écart validé sans l’associé, ou corrigé depuis sa lecture, ne compte pas comme relu', () => {
    const groups = associateGroups([entry('ancien', { level: 'nc', status: 'approved' }), entry('corrige', { level: 'nc', status: 'approved', read: '3' })], ctx(false))
    expect([groups[0].entries.length, groups[0].read]).toEqual([2, 0])
  })
  it('un conforme relu par l’associé n’est pas attribué au chef seul', () => {
    const own = [entry('relu', { status: 'approved', read: '1' })]
    expect([ids(associateGroups(own, ctx(false))).other, leadOnly(own, ctx(false)).length]).toEqual([['relu'], 0])
  })
  it('chaque contrôle apparaît une fois pour chaque rôle', () => {
    for (const c of [ctx(true), ctx(false), ctx(true, true)]) {
      expect(reviewGroups(entries, c).flatMap((g) => g.entries.map((e) => e.item.controlId)).sort()).toEqual(entries.map((e) => e.item.controlId).sort())
    }
  })
  it('le chef valide les écarts d’abord', () => {
    const own = [entry('b', { status: 'submitted' }), entry('a', { status: 'submitted', level: 'pc' })]
    expect(ids(reviewGroups(own, ctx(true)))).toEqual({ lead_gaps: ['a'], lead_rest: ['b'] })
  })
})

describe('points à vérifier', () => {
  it('signale une conclusion qui s’écarte et une preuve absente, pas un conforme sans constat', () => {
    const gap = { assessment_id: 'z', evidence_names: ['Contrat'] } as AssessmentEvidenceGap
    const points = pointsToCheck([entry('ok'), entry('x', { level: 'c', finding: 'major_nc' }), entry('z'), entry('r', { level: 'c', finding: 'major_nc', status: 'rejected' })], [gap])
    expect(points.map((p) => [p.kind, p.entry.item.controlId])).toEqual([['conclusion', 'x'], ['evidence', 'z']])
  })
})
