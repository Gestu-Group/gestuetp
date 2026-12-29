import { supabase } from './supabase'

/**
 * Wrapper sur supabase.functions.invoke qui extrait correctement les
 * messages d'erreur métier renvoyés dans le body de réponses 4xx/5xx.
 *
 * Sans ce wrapper, supabase-js v2 retourne un FunctionsHttpError avec
 * le message générique "Edge Function returned a non-2xx status code"
 * pour toute réponse non-2xx, masquant le `{ error: "..." }` du body.
 */

export interface EdgeResult<T = Record<string, unknown>> {
  ok: boolean
  error?: string
  /** Critères de mot de passe non respectés, déjà cités dans `error`. */
  rules?: string[]
  /** Code HTTP du refus ; absent si le serveur n'a pas répondu. */
  status?: number
  data?: T
}

interface FunctionsErrorWithContext { message: string; context?: Response }

export async function invokeEdgeFunction<T = Record<string, unknown>>(
  functionName: string,
  body: Record<string, unknown>,
): Promise<EdgeResult<T>> {
  try {
    const { data, error } = await supabase.functions.invoke(functionName, { body })
    if (error) {
      let msg = error.message
      let rules: string[] | undefined
      const ctx = (error as FunctionsErrorWithContext).context
      if (ctx && typeof ctx.json === 'function') {
        try {
          const responseBody = await ctx.json() as { error?: string; rules?: string[] } | null
          if (responseBody?.error) msg = String(responseBody.error)
          // Règles de mot de passe non respectées : les nommer, sinon le refus est incompréhensible.
          rules = responseBody?.rules
          if (responseBody?.rules?.length) msg += ` : ${responseBody.rules.join(', ')}`
        } catch {
          // body non-JSON ou déjà consommé — on garde le message générique
        }
      }
      return { ok: false, error: msg, rules, status: ctx?.status }
    }
    const res = data as ({ error?: string } & T) | null
    if (res?.error) return { ok: false, error: String(res.error) }
    return { ok: true, data: (res ?? undefined) as T | undefined }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erreur inconnue' }
  }
}
