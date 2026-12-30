import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { HubProduct } from '../../lib/hubProducts'

interface HubProductsState {
  products: HubProduct[]
  loading: boolean
  error: boolean
  retry: () => void
}

/** Modules publiés du catalogue (table `products`), dans leur ordre d'affichage. */
export function useHubProducts(): HubProductsState {
  const [products, setProducts] = useState<HubProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    void (async () => {
      const { data, error: readError } = await supabase
        .from('products')
        .select('name, title, accent_color')
        .eq('is_published', true)
        .order('sort_order', { ascending: true })
        .abortSignal(controller.signal)
      if (controller.signal.aborted) return
      if (readError) console.error('useHubProducts:', readError.message)
      setError(Boolean(readError))
      setProducts((data ?? []).map((p) => ({ name: p.name, title: p.title, color: p.accent_color })))
      setLoading(false)
    })()
    return () => controller.abort()
  }, [attempt])

  return { products, loading, error, retry }
}
