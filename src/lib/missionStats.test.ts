import { describe, expect, it, vi } from 'vitest'
import { fetchAllRows } from './fetchAllRows'
import { addCount, approvedPct, EMPTY_STATS, statsByMission } from './missionStats'

vi.mock('./supabase', () => ({ supabase: {} }))

const row = (mission_id: string, status: string, n: number) => ({ mission_id, status, conformity_level: null, n })

describe('compteurs de mission', () => {
  it('additionne au-delà de 1 000 évaluations', () => {
    const rows = Array.from({ length: 9 }, (_, i) => [row(`m${i}`, 'approved', 100), row(`m${i}`, 'draft', 33)]).flat()
    const stats = rows.reduce(addCount, EMPTY_STATS)
    expect(stats).toMatchObject({ total: 1197, evaluated: 900, approved: 900 })
    expect(approvedPct(stats)).toBe(75)
    expect(statsByMission(rows).get('m0')).toMatchObject({ total: 133, evaluated: 100 })
  })

  it('renvoie 0 % sans évaluation', () => expect(approvedPct(EMPTY_STATS)).toBe(0))
})

describe('fetchAllRows', () => {
  const server = (total: number, cap: number) => vi.fn(async (from: number, to: number) => ({
    data: Array.from({ length: Math.max(0, Math.min(to + 1, from + cap, total) - from) }, (_, i) => from + i), error: null, count: total,
  }))

  it('lit tout, même si le serveur renvoie moins de lignes que demandé', async () => {
    const page = server(1065, 500)
    const { data } = await fetchAllRows(page)
    expect(data).toEqual(Array.from({ length: 1065 }, (_, i) => i))
    expect(page).toHaveBeenCalledTimes(3)
  })

  it('ne fait qu’un appel quand tout tient dans une réponse', async () => {
    const page = server(1000, 1000)
    await fetchAllRows(page)
    expect(page).toHaveBeenCalledTimes(1)
  })

  it('ne renvoie aucune ligne si une page échoue', async () => {
    const ok = server(1500, 1000)
    const page = (from: number, to: number) => from === 0 ? ok(from, to) : Promise.resolve({ data: null, error: { message: 'panne' }, count: null })
    expect(await fetchAllRows(page)).toEqual({ data: [], error: { message: 'panne' } })
  })
})
