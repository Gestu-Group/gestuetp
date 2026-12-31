import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { logActivity } from '../_shared/audit-log.ts'
import { corsHeaders } from '../_shared/cors.ts'

export interface ClosureContext {
  admin: SupabaseClient
  callerId: string
  mission: {
    id: string
    name: string
    cabinet_id: string
    client_id: string
    framework_id: string | null
    lead_auditor_id: string | null
    associate_id: string | null
    status: string
    is_demo: boolean
    audit_conclusion: string | null
  }
}

export const done = (body: Record<string, unknown> = {}): Response =>
  new Response(JSON.stringify({ success: true, ...body }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

export const logMission = ({ admin, mission, callerId }: ClosureContext, action: string, summary: string, metadata: Record<string, unknown> = {}): Promise<void> =>
  logActivity(admin, {
    organizationId: mission.cabinet_id, actorUserId: callerId, action, summary, metadata,
    targetType: 'mission', targetId: mission.id, targetLabel: mission.name,
  })
