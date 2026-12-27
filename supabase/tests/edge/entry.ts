/** Point d'entrée des essais : détourne les envois à l'IA vers le faux serveur, puis charge la fonction. */
const AI = 'https://api.anthropic.com/'
const realFetch = globalThis.fetch
if (Deno.env.get('FAKE_AI') === 'on') {
  globalThis.fetch = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input)
    return url.startsWith(AI) ? realFetch(`${Deno.env.get('SUPABASE_URL')}/fausse-ia/${url.slice(AI.length)}`, init) : realFetch(input, init)
  }
}
await import(`file://${Deno.args[0]}`)
