import { describe, expect, it, vi } from 'vitest'
import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import type { MissionCalendarEntry, MissionIndependence } from '../../../types/database.types'
import { controlIndex } from '../scoping/controls/controlIndex'
import type { ScopingRisk } from '../scoping/useScopingData'
import { calendarRows, calendarWarnings, fridayOf, mondayOf, weeksOf, weekSpan } from './calendar/weeks'
import { priorityControls, proposeAssignments, type Assignee } from './programme/planningModel'
import { answerState } from './team/independenceState'

vi.mock('../../../lib/supabase', () => ({ supabase: {} }))

// Casts : seuls les champs lus par ces règles sont fournis.
const domain = (id: string, n: number): DomainWithControls => ({ id, name: id, controls: Array.from({ length: n }, (_, i) => ({ id: `${id}${i}`, code: `${id}.${i}`, name: `Contrôle ${i}` })) }) as unknown as DomainWithControls
const risk = (title: string, risk_level: string, control_ids: string[]): ScopingRisk => ({ title, risk_level, control_ids }) as unknown as ScopingRisk
const entry = (slot: string, start_date: string, end_date: string, domain_id: string | null = null): MissionCalendarEntry => ({ slot, start_date, end_date, domain_id }) as unknown as MissionCalendarEntry
const people = (...ids: string[]): Assignee[] => ids.map((id) => ({ id, name: id, load: 0 }))

describe('contrôles à examiner en premier', () => {
  it('garde le niveau du risque le plus élevé et ignore les contrôles exclus', () => {
    const list = priorityControls([risk('Moyen', 'medium', ['A1', 'A0', 'parti']), risk('Critique', 'critical', ['A1'])], controlIndex([domain('A', 3)]))
    expect(list.map((c) => [c.id, c.level.value, c.risks])).toEqual([['A1', 'critical', ['Moyen', 'Critique']], ['A0', 'medium', ['Moyen']]])
  })
})

describe('répartition proposée', () => {
  it('équilibre la charge et garde un petit domaine entier', () => {
    const changes = proposeAssignments([domain('A', 6), domain('B', 3), domain('C', 3)], new Map(), people('p', 'q'))
    const of = (id: string): string[] => changes.filter((c) => c.to === id).map((c) => c.controlId[0])
    expect(changes).toHaveLength(12)
    expect(new Set(of('p'))).toEqual(new Set(['A']))
    expect(of('q')).toHaveLength(6)
  })
  it('ne touche pas aux affectations valables, mais remplace une personne indisponible', () => {
    const changes = proposeAssignments([domain('A', 3)], new Map([['A0', 'p'], ['A1', 'partie']]), [{ id: 'p', name: 'p', load: 1 }, ...people('q')])
    expect(changes.map((c) => [c.controlId, c.from])).toEqual([['A1', 'partie'], ['A2', null]])
  })
  it('ne propose rien sans auditeur', () => { expect(proposeAssignments([domain('A', 3)], new Map(), [])).toEqual([]) })
})

describe('calendrier', () => {
  const mission = { start_date: '2026-12-30', end_date: '2027-01-20' }
  it('compte en semaines civiles, même au changement d’année', () => {
    expect([mondayOf('2027-01-03'), mondayOf('2027-01-04'), fridayOf('2026-12-28')]).toEqual(['2026-12-28', '2027-01-04', '2027-01-01'])
    expect(weeksOf(mission, [], '2026-12-31')).toEqual(['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'])
    expect(weeksOf(mission, [entry('domain', '2027-01-25', '2027-01-29')], '2026-12-31')).toHaveLength(5)
    expect(weeksOf({ start_date: '2026-11-02', end_date: '2026-11-30' }, [], '2026-12-31').slice(-1)).toEqual(['2027-01-25'])
    expect(weekSpan({ start_date: '2026-12-28', end_date: '2027-01-08' })).toBe(2)
  })
  it('sépare les contrôles prioritaires et retire un domaine vide', () => {
    const rows = calendarRows([domain('A', 2), domain('B', 1)], new Set(['B0']), [entry('domain', '2027-01-04', '2027-01-08', 'A')])
    expect(rows.map((r) => [r.key, r.count, r.dates !== null])).toEqual([['priority', 1, false], ['A', 2, true]])
  })
  it('signale un dépassement, pas une fin dans la même semaine', () => {
    const rows = (end: string): ReturnType<typeof calendarRows> => calendarRows([domain('A', 2)], new Set(), [entry('domain', '2027-01-04', end, 'A')])
    expect(calendarWarnings(rows('2027-01-22'), [], mission)).toEqual([])
    expect(calendarWarnings(rows('2027-01-29'), [], mission)).toHaveLength(1)
    expect(calendarWarnings(rows('2027-01-22'), [entry('fieldwork', '2027-01-04', '2027-01-15')], mission)).toHaveLength(1)
  })
})

describe('indépendance', () => {
  const row = (answer: 'none' | 'link' | null, answered_at: string | null): MissionIndependence[] => [{ mission_id: 'm', user_id: 'u', requested_at: null, answer, link_kind: null, details: null, answered_at }]
  it('demande une nouvelle décision quand la réponse change', () => {
    const decided = [{ user_id: 'u', answered_at: '1' }]
    expect([answerState('u', [], []), answerState('u', row(null, null), []), answerState('u', row('none', '1'), []), answerState('u', row('link', '1'), decided), answerState('u', row('link', '2'), decided)])
      .toEqual(['waiting', 'waiting', 'none', 'decided', 'to_decide'])
  })
})
