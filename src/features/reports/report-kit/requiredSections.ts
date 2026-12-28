import type { ReportTemplateSection } from '../../../types/database.types'
import type { SectionCatalogEntry } from './catalog'

/**
 * Garantit la présence des sections obligatoires dans un modèle, même enregistré avant leur
 * création ou modifié hors de l'éditeur. Une section absente se place avant celle qui la suit
 * dans le catalogue, sinon avant les annexes.
 */
export function withRequiredSections(
  sections: ReportTemplateSection[], catalog: SectionCatalogEntry[],
): ReportTemplateSection[] {
  const out = sections.map((s) => catalog.some((c) => c.required && c.key === s.key) ? { ...s, visible: true } : s)
  catalog.forEach((entry, i) => {
    if (!entry.required || out.some((s) => s.key === entry.key)) return
    const next = out.findIndex((s) => s.key === catalog[i + 1]?.key)
    const annex = out.findIndex((s) => s.key.startsWith('annex_'))
    const at = next >= 0 ? next : annex >= 0 ? annex : out.length
    out.splice(at, 0, { key: entry.key, visible: true })
  })
  return out
}
