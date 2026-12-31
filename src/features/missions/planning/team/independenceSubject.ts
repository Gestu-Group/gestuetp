import type { MissionDetail } from '../../useMissionDetail'

/** Une mission interne audite sa propre organisation : la question porte alors sur les activités auditées. */
export const independenceSubject = (mission: Pick<MissionDetail, 'client_id' | 'cabinet_id' | 'client'>): string =>
  mission.client_id === mission.cabinet_id ? 'les activités auditées' : (mission.client?.name ?? 'l’organisation auditée')
