import { describe, expect, it } from 'vitest'
import type { AssessmentStatus } from '../../../types/database.types'
import { countObservations, levelAfter, sortObservations, stateOf, type MissionObservation } from './observationState'

const observation = (over: Partial<MissionObservation> = {}, status: AssessmentStatus = 'approved', level = 'lc'): MissionObservation => ({
  id: 'o', assessment_id: 'a', kind: 'reconsider', reason: 'r', contested_at: '2026-12-01T10:00:00Z', shown_level: 'nc', shown_findings: [], decision: null,
  instruction: null, response: null, response_at: null, file_path: null, file_name: null, author: null,
  control: { control_id: 'k', status, auditor_id: 'u', conformity_level: level, control: null, auditor: null }, ...over,
})

describe('suivi des observations', () => {
  it('suit la correction jusqu’à la relecture', () => {
    const state = (o: MissionObservation) => stateOf(o, [o])
    expect(state(observation())).toBe('to_examine')
    expect(state(observation({ decision: 'changed' }, 'rejected'))).toBe('correcting')
    expect(state(observation({ decision: 'changed' }, 'in_review'))).toBe('reviewing')
    expect(state(observation({ decision: 'changed' }))).toBe('done')
    expect(state(observation({ decision: 'kept' }))).toBe('done')
  })
  it('garde le résultat de chaque échange', () => {
    const first = observation({ id: '1', decision: 'changed' }, 'rejected', 'c')
    const second = observation({ id: '2', decision: 'changed', contested_at: '2026-12-05T10:00:00Z', shown_level: 'pc' }, 'rejected', 'c')
    const all = [first, second]
    expect(all.map((o) => stateOf(o, all))).toEqual(['done', 'correcting'])
    expect(all.map((o) => levelAfter(o, all))).toEqual(['pc', 'c'])
    expect(sortObservations(all)[0].id).toBe('2')
    expect(countObservations(all)).toEqual({ total: 2, toExamine: 0, correcting: 1, reserves: 0 })
  })
})
