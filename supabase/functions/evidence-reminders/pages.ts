const PAGE = 1000

interface Page { data: unknown[] | null; error: { message: string } | null; count: number | null }

/** Lit toutes les lignes : Supabase en renvoie mille au plus par appel. */
export async function readPages<T>(what: string, page: (from: number, to: number) => PromiseLike<Page>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error, count } = await page(rows.length, rows.length + PAGE - 1)
    if (error) throw new Error(`${what}: ${error.message}`)
    // Relations imbriquées non typées : forme fixée par le select de l'appelant.
    rows.push(...((data ?? []) as T[]))
    if (!data?.length || rows.length >= (count ?? 0)) return rows
  }
}
