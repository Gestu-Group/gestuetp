import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import type { MissionActionPlan } from '../../../types/database.types'
import { buildMissionSteps } from '../frame/missionSteps'
import { computeNextAction, type NextActionInput } from '../frame/nextAction'
import { isActionLate } from './actionState'
import { actionTitle, byPriority, coveredBy, countActions, isClientLate, isItemPast, itemDeadline, planState, planViewOf, summarizeDraft, type PlanData, type PlanItem } from './planModel'

const finding = (id: string, classification: string): PlanItem['findings'][number] => ({ id, classification, control_code: 'A.1', control_name: 'Contrôle', description: 'Constat', risk: null, recommendation: null })
const item = (over: Partial<PlanItem>): PlanItem => ({ id: 'i', title: 'Agir', deadline: null, state: 'kept', findings: [finding('f', 'minor_nc')], ...over }) as PlanItem
const car = (over: Partial<ActionPlanCAR>): ActionPlanCAR => ({ id: 'c', code: 'CAR-001', status: 'open', title: null, covered_findings: [], finding: null, finding_classification: 'minor_nc', control_code: 'A.1', control_name: 'Contrôle', description: 'Constat', deadline: null, client_target_date: null, response_due_date: null, ...over }) as ActionPlanCAR
const plan = (over: Partial<MissionActionPlan>): MissionActionPlan => ({ mission_id: 'm', follow_up: true, reminders: true, prepared_at: '2026-12-30T08:00:00Z', sent_at: null, ...over }) as MissionActionPlan

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-01T10:00:00Z')) })
afterEach(() => { vi.useRealTimers() })

describe('plan en préparation', () => {
  it('propose 30 jours pour une majeure et 90 sinon, sauf date choisie', () => {
    expect(itemDeadline(item({ findings: [finding('a', 'minor_nc'), finding('b', 'major_nc')] }))).toBe('2027-01-31')
    expect(itemDeadline(item({}))).toBe('2027-04-01')
    expect(itemDeadline(item({ deadline: '2027-02-15' }))).toBe('2027-02-15')
  })
  it('compte seulement les actions retenues et signale une date passée', () => {
    const items = [item({ findings: [finding('a', 'major_nc'), finding('b', 'minor_nc')] }), item({ state: 'removed', deadline: '2026-12-01' }), item({ state: 'optional' }), item({ deadline: '2026-12-31' })]
    expect(summarizeDraft(items)).toEqual({ kept: 2, findings: 3, major: 1, past: 1 })
    expect(isItemPast(item({ deadline: '2027-01-01' }))).toBe(false)
  })
})

describe('plan suivi', () => {
  it('range chaque action selon qui doit agir', () => {
    expect((['open', 'client_responded', 'in_progress', 'proof_submitted', 'verified', 'closed'] as const).map((status) => planViewOf({ status })))
      .toEqual(['client', 'a-examiner', 'client', 'a-examiner', 'terminees', 'terminees'])
  })
  it('compte un retard du client, jamais celui d’une action remise', () => {
    expect(isClientLate(car({ response_due_date: '2026-12-31', deadline: '2027-03-01' }))).toBe(true)
    expect(isClientLate(car({ response_due_date: '2027-01-10', deadline: '2027-03-01' }))).toBe(false)
    expect(isClientLate(car({ status: 'in_progress', deadline: '2026-12-31' }))).toBe(true)
    expect(isClientLate(car({ status: 'proof_submitted', deadline: '2026-12-31' }))).toBe(false)
    expect(isActionLate(car({ status: 'delivered', deadline: '2026-01-01' }))).toBe(false)
  })
  it('met les retards puis les majeures en premier', () => {
    const late = car({ code: 'late', response_due_date: '2026-12-01' })
    const major = car({ code: 'major', finding_classification: 'major_nc' })
    expect([car({ code: 'minor' }), major, late].sort(byPriority).map((c) => c.code)).toEqual(['late', 'major', 'minor'])
  })
  it('garde la copie de l’envoi et nomme une action ancienne par sa recommandation', () => {
    const old = car({ finding: { classification: 'major_nc', risk: null, recommendation: 'Écrire la procédure.\nPuis la publier.' } })
    expect(actionTitle(old)).toBe('Écrire la procédure.')
    expect(coveredBy(old)).toHaveLength(1)
    expect(coveredBy({ ...old, covered_findings: [finding('x', 'minor_nc'), finding('y', 'minor_nc')] })).toHaveLength(2)
  })
})

describe('étape et prochaine action', () => {
  const data = (over: Partial<PlanData>): PlanData => ({ plan: null, items: [], cars: [], ...over })
  const next = (d: PlanData | null, role: NextActionInput['role'] = 'lead') => computeNextAction({
    mission: { status: 'closure', audit_conclusion: 'favorable', observations_due_date: null }, role, clientName: 'Société Exemple', plan: d && planState(d), counts: {}, mine: { assigned: 1 },
  } as unknown as NextActionInput)
  const step = (d: PlanData, isPrivileged = true) => buildMissionSteps({
    mission: { status: 'closure', workflow_version: 'audit', kind: 'audit', workflow_disabled_steps: [], client_id: 'c', cabinet_id: 'k' },
    counts: { total: 1, evaluated: 1, approved: 1, toValidate: 0, toEvaluate: 0 }, known: true, allApproved: true, agreed: true, isPrivileged, plan: planState(d),
  }).find((s) => s.key === 'action_plan')

  it('dit s’il faut envoyer ou remettre', () => {
    expect(step(data({ plan: plan({}), items: [item({})] }))).toMatchObject({ state: 'open', detail: 'À envoyer' })
    expect(step(data({ plan: plan({ follow_up: false }), items: [item({})] }))?.detail).toBe('À remettre')
    expect(step(data({}), false)?.detail).toBe('En préparation')
    expect(next(data({ plan: plan({}), items: [item({})] }))).toMatchObject({ active: true, title: 'Relisez le plan, puis envoyez-le au client', detail: '1 action pour 1 écart. Le client ne voit rien avant l’envoi.' })
    expect(next(data({ plan: plan({}), items: [item({ state: 'optional' })] })).active).toBe(false)
  })
  it('n’attend rien d’une mission sans écart, mais propose de préparer un plan jamais ouvert', () => {
    expect(step(data({ plan: plan({}) }))).toMatchObject({ state: 'done', detail: 'Aucun écart' })
    expect(next(data({ plan: plan({}) }))).toMatchObject({ active: false, title: 'Aucun écart à corriger' })
    expect(next(data({ plan: plan({ prepared_at: null }) }))).toMatchObject({ active: true, title: 'Préparez le plan d’action, puis envoyez-le au client' })
  })
  it('termine la mission après une remise', () => {
    const delivered = data({ plan: plan({ follow_up: false, sent_at: '2026-12-30T09:00:00Z' }), cars: [car({ status: 'delivered' })] })
    expect(step(delivered)).toMatchObject({ state: 'done', detail: 'Remis', reachable: true })
    expect(next(delivered)).toMatchObject({ active: false, detail: 'Le plan d’action a été remis à Société Exemple le 30 décembre 2026, sans suivi.' })
  })
  it('suit les réponses, puis les retards', () => {
    const sent = plan({ sent_at: '2026-12-30T09:00:00Z' })
    const cars = [car({ status: 'proof_submitted' }), car({ status: 'proof_submitted' }), car({ status: 'client_responded' }), car({ status: 'verified' })]
    expect(next(data({ plan: sent, cars }))).toMatchObject({ title: '3 actions attendent votre décision', detail: '2 preuves à vérifier et 1 réponse à examiner.' })
    expect(step(data({ plan: sent, cars }))?.detail).toBe('1 terminée sur 4')
    expect(next(data({ plan: sent, cars: [car({ response_due_date: '2026-12-31' })] })).title).toBe('1 action est en retard chez le client')
    expect(next(data({ plan: sent, cars: [car({ status: 'verified' })] })).title).toBe('Toutes les actions sont terminées')
    expect(countActions(cars)).toMatchObject({ total: 4, toExamine: 3, withClient: 0, done: 1 })
  })
  it('ne promet rien si le plan ne se charge pas', () => { expect(next(null).active).toBe(false) })
})
