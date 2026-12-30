import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearRecentFiles, openedOn, readRecentFiles, recentFromPath, recordRecentFile } from './recentFiles'

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

beforeEach(() => {
  const store: Record<string, string> = {}
  Object.defineProperties(store, {
    getItem: { value: (k: string) => store[k] ?? null },
    setItem: { value: (k: string, v: string) => { store[k] = v } },
    removeItem: { value: (k: string) => { delete store[k] } },
  })
  vi.stubGlobal('localStorage', store)
})

describe('recentFromPath', () => {
  it('reconnaît les pages de dossier', () => {
    expect(recentFromPath(`/missions/${id(1)}`)).toEqual({ kind: 'mission', id: id(1) })
    expect(recentFromPath(`/controles/${id(1)}/`)).toEqual({ kind: 'mission', id: id(1) })
    expect(recentFromPath(`/clients/${id(2)}`)).toEqual({ kind: 'client', id: id(2) })
    expect(recentFromPath(`/assujettis/${id(3)}`)).toEqual({ kind: 'entity', id: id(3) })
  })
  it('ignore les listes, les créations et le portail client', () => {
    for (const p of ['/missions', '/missions/nouvelle', '/clients/nouveau', `/client/missions/${id(1)}`, '/hub']) expect(recentFromPath(p)).toBeNull()
  })
})

describe('liste conservée', () => {
  it('place le dernier ouvert en tête, sans doublon, huit au plus', () => {
    for (let n = 1; n <= 10; n++) recordRecentFile('u', 'o', { kind: 'mission', id: id(n) }, n)
    recordRecentFile('u', 'o', { kind: 'mission', id: id(5) }, 99)
    const list = readRecentFiles('u', 'o')
    expect(list).toHaveLength(8)
    expect(list[0]).toEqual({ kind: 'mission', id: id(5), at: 99 })
    expect(list.filter((f) => f.id === id(5))).toHaveLength(1)
  })
  it('sépare les personnes et les organisations', () => {
    recordRecentFile('u', 'o', { kind: 'client', id: id(1) })
    expect(readRecentFiles('autre', 'o')).toEqual([])
    expect(readRecentFiles('u', 'autre')).toEqual([])
  })
  it('écarte un contenu abîmé', () => {
    localStorage.setItem('gestu.recent.u.o', '{')
    expect(readRecentFiles('u', 'o')).toEqual([])
    localStorage.setItem('gestu.recent.u.o', JSON.stringify([null, { kind: 'mission', id: '../x', at: 1 }, { kind: 'mission', id: id(1), at: 1 }]))
    expect(readRecentFiles('u', 'o')).toHaveLength(1)
  })
  it('efface tout à la déconnexion, sans toucher au reste', () => {
    recordRecentFile('u', 'o', { kind: 'client', id: id(1) })
    localStorage.setItem('sidebar-collapsed', '1')
    clearRecentFiles()
    expect(Object.keys(localStorage)).toEqual(['sidebar-collapsed'])
  })
})

describe('openedOn', () => {
  const now = new Date(2026, 11, 30, 0, 30)
  it('compte en jours du calendrier', () => {
    expect(openedOn(new Date(2026, 11, 30, 0, 5).getTime(), now)).toBe("Aujourd'hui")
    expect(openedOn(new Date(2026, 11, 29, 23, 50).getTime(), now)).toBe('Hier')
    expect(openedOn(new Date(2026, 11, 22, 9).getTime(), now)).toBe('22 décembre')
    expect(openedOn(new Date(2025, 11, 22, 9).getTime(), now)).toBe('22 décembre 2025')
  })
})
