import { describe, expect, it } from 'vitest'
import type { AssessmentStatus, MissionStatus } from '../../../types/database.types'
import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import { conformityOf, countControls, scopeDomains, type CountedAssessment } from './missionCounts'
import { daysLeft, deadlineOf, periodLabel } from './missionDates'
import { buildMissionSteps, type StepInput } from './missionSteps'
import { computeNextAction, type NextActionInput } from './nextAction'

const a = (id: string, status: AssessmentStatus, level: string | null = null): CountedAssessment =>
  ({ control_id: id, status, auditor_id: 'u', conformity_level: level }) as CountedAssessment
const mission = (status: MissionStatus, engine: 'audit' | 'controle' = 'audit'): StepInput['mission'] =>
  ({ status, workflow_version: engine, kind: 'audit', workflow_disabled_steps: [], client_id: 'c', cabinet_id: 'k' })

describe('comptes', () => {
  it('sépare validés, à valider et à évaluer', () => {
    expect(countControls(['1', '2', '3', '4', '5'], [a('1', 'approved'), a('2', 'submitted'), a('3', 'draft'), a('4', 'rejected')]))
      .toEqual({ total: 5, evaluated: 2, approved: 1, toValidate: 1, toEvaluate: 3 })
  })
  it('retire les contrôles exclus et les domaines vides', () => {
    const domains = [{ id: 'd1', controls: [{ id: '1' }, { id: '2' }] }, { id: 'd2', controls: [{ id: '3' }] }] as unknown as DomainWithControls[]
    expect(scopeDomains(domains, new Set(['1', '3'])).map((d) => d.controls.length)).toEqual([1])
  })
  it('ne donne pas de conformité sans contrôle applicable évalué', () => {
    expect(conformityOf([a('1', 'draft', 'c'), a('2', 'approved', 'na')])).toBeNull()
    expect(conformityOf([a('1', 'approved', 'c'), a('2', 'submitted', 'nc')])).toEqual({ score: 50, basis: 2 })
  })
})

describe('échéance', () => {
  const now = new Date(2026, 11, 30, 23, 30)
  it('dit le retard au lieu de zéro jour', () => {
    expect(daysLeft('2026-12-18', now)).toBe(-12)
    expect(deadlineOf({ status: 'fieldwork', end_date: '2026-12-18' }, now)).toEqual({ text: 'En retard de 12 jours', tone: 'late' })
    expect(deadlineOf({ status: 'fieldwork', end_date: '2026-12-29' }, now)?.text).toBe('En retard de 1 jour')
    expect(deadlineOf({ status: 'fieldwork', end_date: '2026-12-30' }, now)?.tone).toBe('soon')
    expect(deadlineOf({ status: 'fieldwork', end_date: '2027-01-12' }, now)?.text).toBe('13 jours restants')
  })
  it('n’annonce ni retard sur une mission clôturée, ni date absente', () => {
    expect(deadlineOf({ status: 'closure', end_date: '2020-01-01' }, now)?.text).toBe('Clôturée')
    expect(deadlineOf({ status: 'fieldwork', end_date: null }, now)).toBeNull()
  })
  it('écrit la période', () => {
    expect(periodLabel('2026-11-01', '2027-01-12')).toBe('Du 1er novembre 2026 au 12 janvier 2027')
    expect(periodLabel('2026-11-03', '2026-12-18')).toBe('Du 3 novembre au 18 décembre 2026')
  })
})

describe('étapes', () => {
  const counts = { total: 48, evaluated: 48, approved: 48, toValidate: 0, toEvaluate: 0 }
  const step = (input: Partial<StepInput>, key: string) => buildMissionSteps({ mission: mission('client_review'), counts, known: true, allApproved: true, isPrivileged: true, ...input }).find((s) => s.key === key)

  it('ouvre la clôture quand tout est validé', () => {
    expect(step({}, 'closure')).toMatchObject({ state: 'open', detail: 'Possible', reachable: true })
    expect(step({ mission: mission('internal_review', 'controle') }, 'closure')?.reachable).toBe(true)
  })
  it('la garde fermée sinon', () => {
    expect(step({ allApproved: false }, 'closure')?.reachable).toBe(false)
    expect(step({ mission: mission('internal_review') }, 'closure')?.reachable).toBe(false)
    expect(step({ isPrivileged: false }, 'closure')?.reachable).toBe(false)
  })
  it('mène aux validations tant qu’il en reste', () => {
    const pending = { ...counts, approved: 40, toValidate: 8 }
    expect(step({ mission: mission('internal_review'), counts: pending }, 'internal_review')).toMatchObject({ tab: 'review', detail: '40 sur 48 validés' })
    expect(step({ mission: mission('internal_review') }, 'internal_review')?.tab).toBe('internal_review')
  })
  it('ne montre aucun nombre si les contrôles ne se chargent pas', () => {
    expect(step({ mission: mission('fieldwork'), known: false }, 'fieldwork')?.detail).toBe('En cours')
  })
  it('n’affiche le plan d’action qu’après la clôture et ferme les étapes réservées', () => {
    expect(step({}, 'action_plan')).toBeUndefined()
    expect(step({ mission: mission('closure') }, 'action_plan')?.state).toBe('open')
    expect(step({ mission: mission('fieldwork'), isPrivileged: false }, 'scoping')?.reachable).toBe(false)
  })
})

describe('prochaine action', () => {
  const none = { assigned: 0, toEvaluate: 0, returned: 0, toDecide: 0 }
  const input = (status: MissionStatus, over: Partial<NextActionInput> = {}): NextActionInput => ({
    mission: { status, audit_conclusion: null }, role: 'lead', mine: none, unassigned: 0, returned: 0, canClose: false, clientName: 'Banque Témoin',
    counts: { total: 10, evaluated: 10, approved: 10, toValidate: 0, toEvaluate: 0 }, ...over,
  })
  it('demande de décider avant d’évaluer', () => {
    expect(computeNextAction(input('fieldwork', { mine: { assigned: 9, toEvaluate: 5, returned: 0, toDecide: 6 } })).title).toBe('Validez 6 contrôles')
  })
  it('propose la clôture quand elle est possible', () => {
    expect(computeNextAction(input('client_review', { canClose: true })).target?.tab).toBe('closure')
  })
  it('dit à l’auditeur qu’il n’a rien à faire', () => {
    expect(computeNextAction(input('fieldwork', { role: 'auditor', mine: { ...none, assigned: 4 } })).active).toBe(false)
    expect(computeNextAction(input('client_review', { role: 'auditor', mine: { ...none, assigned: 4, returned: 1 } })).title).toBe('Corrigez 1 contrôle renvoyé')
  })
  it('attend le client sans rien demander', () => {
    const counts = { total: 10, evaluated: 10, approved: 7, toValidate: 3, toEvaluate: 0 }
    expect(computeNextAction(input('client_review', { counts })).active).toBe(false)
  })
})
