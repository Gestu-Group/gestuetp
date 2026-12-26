import { describe, expect, it } from 'vitest'
import { sealStatus } from './sealStatus'

const now = new Date('2026-12-27T10:00:00Z')

describe('sealStatus', () => {
  it('annonce un journal scellé et intact', () => {
    const s = sealStatus({ sealed_at: '2026-12-27T02:00:00Z', intact: true }, now)
    expect(s.tone).toBe('ok')
    expect(s.text).toContain('intact')
  })
  it('signale une anomalie, même si le sceau est ancien', () => {
    expect(sealStatus({ sealed_at: '2026-12-01T02:00:00Z', intact: false }, now).tone).toBe('broken')
  })
  it('signale un scellement en retard', () => {
    expect(sealStatus({ sealed_at: '2026-12-24T02:00:00Z', intact: true }, now).tone).toBe('late')
  })
  it('ne promet rien avant le premier sceau', () => {
    expect(sealStatus(null, now).tone).toBe('pending')
  })
})
