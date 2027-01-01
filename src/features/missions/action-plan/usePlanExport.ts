import { useCallback, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { useToast } from '../../../hooks/useToast'
import { generateActionPlanXLSX, type ActionPlanCAR } from '../../reports/generateActionPlanXLSX'

const DEFAULT_BRAND = { primary: '#1B4332', accent: '#D4A843' }

interface BrandRow { primary_color: string | null; accent_color: string | null }
interface DomainRow { name: string; controls: { code: string }[] }

/** Ce que les fichiers du plan reprennent de la mission, côté équipe comme côté client. */
export interface PlanExportSource {
  missionName: string
  clientName: string
  frameworkId: string | null
  frameworkName: string | null
  cabinetId: string
  cabinetName: string | null
  /** Date d'envoi ou de remise du plan. */
  sentAt: string | null
}

export type PlanFormat = 'pdf' | 'excel'
export interface PlanExport { exporting: PlanFormat | null; exportPlan: (cars: ActionPlanCAR[], format: PlanFormat) => Promise<void> }

/** Télécharge le plan aux couleurs du cabinet. Les moteurs PDF et Excel ne sont chargés qu'à la demande. */
export function usePlanExport(source: PlanExportSource): PlanExport {
  const toast = useToast()
  const [exporting, setExporting] = useState<PlanFormat | null>(null)

  const exportPlan = useCallback(async (cars: ActionPlanCAR[], format: PlanFormat): Promise<void> => {
    setExporting(format)
    try {
      const [brand, domains] = await Promise.all([
        supabase.from('organization_branding').select('primary_color, accent_color').eq('organization_id', source.cabinetId).maybeSingle<BrandRow>(),
        source.frameworkId && format === 'excel' ? supabase.from('domains').select('name, controls(code)').eq('framework_id', source.frameworkId).returns<DomainRow[]>() : null,
      ])
      // Sans couleurs ni domaines, le plan reste complet et utilisable.
      if (brand.error) console.error('usePlanExport couleurs:', brand.error.message)
      if (domains?.error) console.error('usePlanExport domaines:', domains.error.message)
      const colors = { primary: brand.data?.primary_color ?? DEFAULT_BRAND.primary, accent: brand.data?.accent_color ?? DEFAULT_BRAND.accent }
      if (format === 'pdf') {
        const { downloadActionPlan } = await import('../../reports/action-plan/downloadActionPlan')
        await downloadActionPlan({ source, colors, cars })
      } else {
        const domainByCode = new Map((domains?.data ?? []).flatMap((d) => d.controls.map((c) => [c.code, d.name] as const)))
        await generateActionPlanXLSX({
          missionName: source.missionName, clientName: source.clientName, frameworkLabel: source.frameworkName ?? 'Référentiel',
          reportDate: new Date().toLocaleDateString('fr-FR'), brandPrimary: colors.primary, brandAccent: colors.accent,
          cars: cars.map((c) => ({ ...c, domain_name: c.control_code ? domainByCode.get(c.control_code) ?? null : null })),
        })
      }
      toast.success('Plan d’action téléchargé')
    } catch (err) {
      toast.error('Le plan n’a pas pu être téléchargé. Réessayez dans un instant.', err)
    } finally {
      setExporting(null)
    }
  }, [source, toast])

  return { exporting, exportPlan }
}
