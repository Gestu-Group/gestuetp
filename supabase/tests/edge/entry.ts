/**
 * Point d'entrée des essais : détourne l'IA et la messagerie vers le faux serveur, puis charge la fonction
 * sur un port libre, qu'il annonce au faux serveur.
 */
const REROUTES = [
  { active: Deno.env.get('FAKE_AI') === 'on', from: 'https://api.anthropic.com/', to: 'fausse-ia' },
  { active: Deno.env.get('FAKE_MAIL') === 'on', from: 'https://api.resend.com/', to: 'faux-courrier' },
].filter((r) => r.active)
const realFetch = globalThis.fetch
globalThis.fetch = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const url = input instanceof Request ? input.url : String(input)
  const route = REROUTES.find((r) => url.startsWith(r.from))
  return route ? realFetch(`${Deno.env.get('SUPABASE_URL')}/${route.to}/${url.slice(route.from.length)}`, init) : realFetch(input, init)
}
// Annuaire des domaines : aucun essai ne sort de la machine.
Object.defineProperty(Deno, 'resolveDns', {
  value: (name: string) => name.startsWith('inconnu.') ? Promise.reject(new Deno.errors.NotFound('aucun')) : Promise.resolve([{ preference: 1, exchange: 'mx.example.test.' }]),
})
const realServe = Deno.serve
// Les fonctions n'utilisent que la forme Deno.serve(gestionnaire).
Object.defineProperty(Deno, 'serve', {
  value: (handler: Deno.ServeHandler) => realServe({
    hostname: '127.0.0.1', port: 0,
    onListen: ({ port }) => { void realFetch(`${Deno.env.get('SUPABASE_URL')}/essai-pret/${port}`) },
  }, handler),
})
await import(`file://${Deno.args[0]}`)
