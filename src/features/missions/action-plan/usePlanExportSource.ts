import { useMemo } from 'react'
import type { MissionDetail } from '../useMissionDetail'
import type { PlanExportSource } from './usePlanExport'

export function usePlanExportSource(mission: MissionDetail, sentAt: string | null): PlanExportSource {
  return useMemo(() => ({
    missionName: mission.name, clientName: mission.client.name, frameworkId: mission.framework_id, frameworkName: mission.framework?.name ?? null,
    cabinetId: mission.cabinet_id, cabinetName: mission.cabinet?.name ?? null, sentAt,
  }), [mission, sentAt])
}
