import { useCallback, useMemo } from 'react'
import type { HubProduct } from '../../lib/hubProducts'
import type { Capability } from '../../types/database.types'
import { useEdition } from '../edition/EditionContext'
import { APP_MODULES } from '../edition/moduleRegistry'
import { useHubProducts } from './useHubProducts'

export interface HubSpace extends HubProduct { to: string }

interface HubSpaces {
  open: HubSpace[]
  /** Modules publiés que l'organisation n'a pas activés. */
  inactive: HubProduct[]
  loading: boolean
  error: boolean
  retry: () => void
}

/** Modules ouverts par un droit précis. Comply et Regul dépendent, eux, du métier de l'organisation. */
const BY_CAPABILITY: Record<string, { capability: Capability; to: string }> = {
  Risk: { capability: 'risk', to: '/risque' },
  Policy: { capability: 'policy', to: '/politiques' },
  Vendor: { capability: 'vendor', to: '/fournisseurs' },
}
const CORE_PRODUCTS = new Set(APP_MODULES.map((m) => m.product))

export function useHubSpaces(): HubSpaces {
  const catalog = useHubProducts()
  const edition = useEdition()
  const { hasCapability } = edition

  const { open, inactive } = useMemo(() => {
    const core = APP_MODULES.find((m) => m.enabled(hasCapability))?.product
    const result: { open: HubSpace[]; inactive: HubProduct[] } = { open: [], inactive: [] }
    for (const p of catalog.products) {
      if (CORE_PRODUCTS.has(p.name)) {
        if (p.name === core) result.open.push({ ...p, to: '/' })
        continue
      }
      const access = BY_CAPABILITY[p.name]
      if (access && hasCapability(access.capability)) result.open.push({ ...p, to: access.to })
      else result.inactive.push(p)
    }
    return result
  }, [catalog.products, hasCapability])

  const { error: catalogError, retry: retryCatalog } = catalog
  const { error: rightsError, retry: retryRights } = edition
  const retry = useCallback(() => {
    if (catalogError) retryCatalog()
    if (rightsError) retryRights()
  }, [catalogError, rightsError, retryCatalog, retryRights])

  return { open, inactive, loading: catalog.loading || edition.loading, error: catalogError || rightsError, retry }
}
