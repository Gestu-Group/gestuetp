import { useCallback, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import { useToast } from '../../../../hooks/useToast'
import { generateActionPlanXLSX, type ActionPlanCAR } from '../../../reports/generateActionPlanXLSX'
import type { ClientMissionDetail } from '../useClientMissionDetail'

const DEFAULT_BRAND = { primary: '#1B4332', accent: '#D4A843' }

interface BrandRow { primary_color: string | null; accent_color: string | null }
interface DomainRow { name: string; controls: { code: string }[] }

/** Télécharge le plan en Excel, aux couleurs du cabinet. */
export function usePlanExport(mission: ClientMissionDetail): { exporting: boolean; exportPlan: (cars: ActionPlanCAR[]) => Promise<void> } {
  const toast = useToast()
  const [exporting, setExporting] = useState(false)

  const exportPlan = useCallback(async (cars: ActionPlanCAR[]): Promise<void> => {
    setExporting(true)
    try {
      const [brand, domains] = await Promise.all([
        mission.cabinet_id ? supabase.from('organization_branding').select('primary_color, accent_color').eq('organization_id', mission.cabinet_id).maybeSingle<BrandRow>() : null,
        mission.framework_id ? supabase.from('domains').select('name, controls(code)').eq('framework_id', mission.framework_id).returns<DomainRow[]>() : null,
      ])
      // Sans couleurs ni domaines, le plan reste complet et utilisable.
      if (brand?.error) console.error('usePlanExport couleurs:', brand.error.message)
      if (domains?.error) console.error('usePlanExport domaines:', domains.error.message)
      const domainByCode = new Map((domains?.data ?? []).flatMap((d) => d.controls.map((c) => [c.code, d.name] as const)))
      await generateActionPlanXLSX({
        missionName: mission.name,
        clientName: mission.client_name ?? 'Client',
        frameworkLabel: mission.framework_name ?? 'Référentiel',
        reportDate: new Date().toLocaleDateString('fr-FR'),
        brandPrimary: brand?.data?.primary_color ?? DEFAULT_BRAND.primary,
        brandAccent: brand?.data?.accent_color ?? DEFAULT_BRAND.accent,
        cars: cars.map((c) => ({ ...c, domain_name: c.control_code ? domainByCode.get(c.control_code) ?? null : null })),
      })
      toast.success('Plan d\'action téléchargé')
    } catch (err) {
      console.error('usePlanExport:', err)
      toast.error('Le plan n\'a pas pu être téléchargé')
    } finally {
      setExporting(false)
    }
  }, [mission, toast])

  return { exporting, exportPlan }
}
