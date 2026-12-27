import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Reply = { data: unknown; error: { message: string } | null }
const db = vi.hoisted(() => ({ replies: {} as Record<string, unknown>, calls: [] as string[], pending: [] as (() => void)[], hold: false }))
const toastError = vi.hoisted(() => vi.fn())

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      db.calls.push(table)
      const answer = (): Promise<unknown> => new Promise((resolve) => {
        const send = (): void => resolve(db.replies[table])
        if (db.hold) db.pending.push(send); else send()
      })
      const query: Record<string, unknown> = { then: (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => answer().then(ok, ko) }
      for (const m of ['select', 'eq', 'order', 'abortSignal', 'maybeSingle']) query[m] = () => query
      return query
    },
  },
}))
vi.mock('../../hooks/useToast', () => { const toast = { error: toastError }; return { useToast: () => toast } })

import { useMissionDetail } from './useMissionDetail'
import { useMissionEvidenceRequests } from './useMissionEvidenceRequests'

const ok = (data: unknown): Reply => ({ data, error: null })
const mission = (id: string): Reply => ok({ id, status: 'fieldwork', framework: { id: 'f1' } })

function fakeContainer(): Element {
  const node = { nodeType: 1, nodeName: 'DIV', tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml', addEventListener() {}, removeEventListener() {} }
  const doc = { nodeType: 9, addEventListener() {}, removeEventListener() {}, activeElement: null, defaultView: globalThis }
  // Cast : React n'utilise ici que ces champs.
  return { ...node, ownerDocument: doc } as unknown as Element
}

let root: Root
let detail: ReturnType<typeof useMissionDetail>
let loadings: boolean[]
function Detail({ id }: { id: string }): null {
  const value = useMissionDetail(id)
  useEffect(() => { detail = value; loadings.push(value.loading) })
  return null
}

async function flush(): Promise<void> {
  await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve() })
}
async function release(): Promise<void> {
  while (db.pending.length > 0) { db.pending.splice(0).forEach((send) => send()); await flush() }
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('HTMLIFrameElement', class {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  toastError.mockClear()
  loadings = []; db.calls = []; db.pending = []; db.hold = false
  db.replies = {
    missions: mission('m1'), mission_members: ok([{ id: 'mm1' }]), mission_control_assignments: ok([{ id: 'a1' }]),
    domains: ok([{ id: 'd1', controls: [{ id: 'c2', sort_order: 2 }, { id: 'c1', sort_order: 1 }] }]),
  }
  root = createRoot(fakeContainer())
})
afterEach(async () => { await act(async () => { root.unmount() }); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('useMissionDetail', () => {
  it('demande mission, équipe et affectations en même temps', async () => {
    db.hold = true
    await act(async () => { root.render(<Detail id="m1" />) })
    expect([...db.calls].sort()).toEqual(['mission_control_assignments', 'mission_members', 'missions'])
    await release()
    expect(detail.loading).toBe(false)
    expect(detail.domains[0].controls.map((c) => c.id)).toEqual(['c1', 'c2'])
  })

  it('garde la page affichée pendant une actualisation', async () => {
    await act(async () => { root.render(<Detail id="m1" />) }); await flush()
    loadings = []
    db.replies.mission_members = ok([{ id: 'mm1' }, { id: 'mm2' }])
    await act(async () => { detail.refetch() }); await flush()
    expect(loadings).not.toContain(true)
    expect(detail.members).toHaveLength(2)
  })

  it('garde les données et prévient si une actualisation échoue', async () => {
    await act(async () => { root.render(<Detail id="m1" />) }); await flush()
    db.replies.mission_members = { data: null, error: { message: 'panne' } }
    await act(async () => { detail.refetch() }); await flush()
    expect(detail.mission?.id).toBe('m1')
    expect(detail.error).toBeNull()
    expect(toastError).toHaveBeenCalledOnce()
  })

  it("affiche une erreur générique si le premier chargement échoue", async () => {
    db.replies.domains = { data: null, error: { message: 'détail technique' } }
    await act(async () => { root.render(<Detail id="m1" />) }); await flush()
    expect(detail.mission).toBeNull()
    expect(detail.error).toMatch(/Impossible de charger/)
  })

  it('repasse en chargement quand on change de mission', async () => {
    await act(async () => { root.render(<Detail id="m1" />) }); await flush()
    loadings = []; db.replies.missions = mission('m2')
    await act(async () => { root.render(<Detail id="m2" />) }); await flush()
    expect(loadings).toContain(true)
    expect(detail.mission?.id).toBe('m2')
  })
})

describe('useMissionEvidenceRequests', () => {
  it('ne change pas la liste des preuves demandées à chaque rendu', async () => {
    db.replies.mission_evidence_requests = ok([{ id: 'r1', evidence_catalog_id: 'e1' }])
    const seen: Set<string>[] = []
    function Requests({ tick }: { tick: number }): null {
      const { requestedIds } = useMissionEvidenceRequests('m1')
      useEffect(() => { seen.push(requestedIds) }, [requestedIds, tick])
      return null
    }
    for (const tick of [0, 1, 2]) { await act(async () => { root.render(<Requests tick={tick} />) }); await flush() }
    expect(seen.at(-1)).toBe(seen.at(-2))
    expect([...(seen.at(-1) ?? [])]).toEqual(['e1'])
    expect(db.calls.filter((t) => t === 'mission_evidence_requests')).toHaveLength(1)
  })
})
