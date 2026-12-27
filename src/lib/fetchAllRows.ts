interface Page<T> {
  data: T[] | null
  error: { message: string } | null
  count: number | null
}

const PAGE_SIZE = 1000

/**
 * Lit toutes les lignes d'une requête : l'API en limite le nombre par réponse, sans le signaler.
 * La requête doit demander `count: 'exact'` et un ordre stable (par exemple `.order('id')`).
 * En cas d'erreur, aucune ligne n'est renvoyée : un résultat partiel donnerait des chiffres faux.
 */
export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<Page<T>>,
): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = []
  for (;;) {
    const { data, error, count } = await page(rows.length, rows.length + PAGE_SIZE - 1)
    if (error) return { data: [], error }
    rows.push(...(data ?? []))
    if (!data?.length || rows.length >= (count ?? 0)) return { data: rows, error: null }
  }
}
