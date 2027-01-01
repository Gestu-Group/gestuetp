/**
 * Lance une Edge Function en local face à un faux serveur Supabase.
 * Aucun appel ne sort de la machine : la fonction n'a accès qu'à 127.0.0.1.
 */
export interface Persona {
  role: 'auditor' | 'client'
  active: boolean
  owner: boolean
  /** Permissions de cabinet accordées ; « * » les donne toutes. */
  perms: string[]
  /** La personne visée est administratrice, l'appelant ne l'est pas. */
  adminTarget?: boolean
  /** Rattaché à la mission : équipe du cabinet, ou contact habilité pour un client. */
  team: boolean
  /** Organisation propriétaire des lignes lues ; celle de l'appelant est toujours « org ». */
  rowsOrg: string
  /** Entité à laquelle la mission appartient ; « ent » est celle visée par les appels. */
  missionEntity: string
  aal: 'aal1' | 'aal2'
  /** Réponse du contrôle de budget d'IA ; « ok » par défaut. */
  aiGate?: string
  /** Colonnes à forcer sur les lignes lues, par exemple le statut de la mission. */
  row?: Record<string, unknown>
  /** Colonnes à forcer sur une seule table ; « null » la rend vide. */
  tables?: Record<string, Record<string, unknown> | null>
  /** Tables en panne : toute lecture ou écriture y échoue. */
  broken?: string[]
  /** Documents de la mission. Leur présence active la fausse IA, qui note tout ce qu'elle reçoit. */
  docs?: Record<string, unknown>[]
  /** Active la fausse messagerie : elle accepte les messages ou tombe en panne, et note ce qu'elle reçoit. */
  mail?: 'ok' | 'panne'
  /** Tables où toute insertion est refusée comme doublon. */
  duplicates?: string[]
  /** Le résultat n'attend plus le client : une autre personne vient de répondre. */
  changed?: boolean
  /** Preuves attendues d'un contrôle, telles que la base les renvoie. */
  evidence?: { name: string; document_ids: string[] }[]
  /** Ce qui empêche la clôture, tel que la base le renvoie. */
  blocker?: string
  /** Fichiers reçus dans un dossier de stockage, tels que Supabase les liste. */
  received?: { name: string; created_at?: string; metadata: { size: number } }[]
  /** Contenu du fichier stocké. */
  stored?: string
  /** Réponse de ai-documents quand une autre fonction lui demande un contrôle. */
  scan?: Record<string, unknown>
  /** Vérification du mot de passe actuel : juste par défaut, faux, ou service en panne. */
  password?: 'faux' | 'panne'
  /** Session ouverte depuis un lien reçu par e-mail. */
  emailLink?: boolean
  /** Supabase refuse le changement fait au nom de la personne. */
  ownUpdate?: 'refusé'
}

export interface Call {
  body?: Record<string, unknown>
  form?: FormData
  headers?: Record<string, string>
  anonymous?: boolean
}

export interface Outcome {
  status: number
  text: string
  /** Écritures reçues par le faux serveur : « POST missions ». */
  writes: string[]
  /** Contenu de ces écritures. */
  stored: string[]
  /** Envois reçus par la fausse IA ou la fausse messagerie : méthode, chemin et contenu. */
  sent: string[]
}

export const INSIDER: Persona = {
  role: 'auditor', active: true, owner: false, perms: [], team: false, rowsOrg: 'org', missionEntity: 'ent', aal: 'aal2',
}

/** La bibliothèque Supabase refuse un identifiant de compte qui n'a pas ce format. */
const AUTH_ID = '00000000-0000-4000-8000-000000000001'
export const CRON_SECRET = 'secret-de-test'
/** Tables vides pour une personne qui n'est pas rattachée à la mission. */
const LINK_TABLES = ['mission_members', 'client_portal_contacts', 'client_mission_access']
/** Tables dont le filtre sur le statut est respecté, pour essayer les étapes d'une mission. */
const STEP_TABLES = ['missions', 'control_assessments']
/** Tables vides, sauf si l'essai leur donne une ligne. */
const EMPTY_TABLES = ['questionnaire_instances', 'mission_risk_controls']

const b64 = (v: unknown): string => btoa(JSON.stringify(v)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const token = (p: Persona): string => `${b64({ alg: 'none' })}.${b64({ sub: AUTH_ID, aal: p.aal, amr: [{ method: p.emailLink ? 'otp' : 'password' }] })}.sig`

/** Ligne unique servie pour toutes les tables : elle porte toutes les colonnes de rattachement. */
function row(p: Persona, table: string, isCaller: boolean): Record<string, unknown> {
  const mine = p.team ? 'u' : 'autre'
  const mission = { id: 'm', cabinet_id: p.rowsOrg, client_id: p.missionEntity, lead_auditor_id: mine, associate_id: 'autre', status: 'fieldwork', kind: 'continuous_supervision', ...p.row }
  return {
    ...mission,
    id: isCaller ? 'u' : table === 'organizations' ? 'ent' : 'x', auth_id: AUTH_ID, email: 'test@example.test',
    organization_id: isCaller ? 'org' : p.rowsOrg,
    role: p.role, is_active: p.active, is_platform_owner: p.owner, is_globally_enabled: true,
    types: ['group'], mission_id: 'm', entity_id: p.missionEntity, client_org_id: 'ent', framework_id: 'f',
    client_portal_contacts: { client_org_id: 'ent', users: { id: 'v', is_active: true } },
    source: 'manual', actor_org_id: p.rowsOrg, target_org_id: 'ent', nature: 'supplier', auditor_id: mine, user_id: mine, seq: 1, hash: 'h',
    mission, missions: mission, permissions: { can_manage_subsidiaries: false }, platform_roles: { permissions: { can_manage_subsidiaries: false } }, evidence_catalog: { id: 'c', name: 'n', control_id: 'k' },
    ...(table === 'incidents' ? { status: 'declared' } : {}),
    ...p.row,
    ...p.tables?.[table],
    // Le compte de l'appelant garde le rôle du profil essayé.
    ...(isCaller ? { role: p.role } : {}),
  }
}

function answer(p: Persona, url: URL, body: string): unknown[] | Record<string, unknown> | boolean | number | null {
  const path = url.pathname
  if (path.includes('/auth/v1/user')) return { id: AUTH_ID, email: 'test@example.test', factors: [{ id: 'f', status: 'verified', factor_type: 'totp' }] }
  if (path.includes('/rpc/user_has_cabinet_permission')) {
    const { p_perm, p_user_id } = JSON.parse(body) as { p_perm: string }
    if (p.adminTarget && p_perm === 'can_manage_roles') return p_user_id !== 'u'
    return p.active && (p.perms.includes('*') || p.perms.includes(p_perm))
  }
  if (path.includes('/rpc/get_subsidiary_ids') || path.includes('/rpc/get_entity_descendants')) return p.rowsOrg === 'org' ? ['ent'] : []
  if (path.includes('/rpc/verify_probative_chain')) return [{ ok: true, checked: 1, broken_seq: null }]
  if (path.includes('/rpc/create_activity_seal')) {
    return { id: 1, sealed_at: '2026-01-01T02:00:00Z', intact: true, prev_hash: '', seal_hash: 'h', entries: {} }
  }
  if (/\/rpc\/(decide_observation|respond_to_action|decide_action|submit_action_proof)$/.test(path)) return p.changed !== true
  if (path.includes('/rpc/add_client_observation')) return p.changed ? 'waiting' : 'ok'
  if (/\/rpc\/(return_controls|request_review_agreement|give_review_agreement|send_mission_results)$/.test(path)) return p.blocker ?? (p.changed ? 'changed' : 'ok')
  if (path.includes('/rpc/needs_associate_review')) return p.changed !== true
  if (path.includes('/rpc/close_mission')) return p.changed ? 'changed' : 'ok'
  if (path.includes('/rpc/share_scoping_note')) return p.changed ? { status: 'incomplete' } : { status: 'ok', id: 'n', version: 2, approval: true }
  if (path.includes('/rpc/send_action_plan')) return { status: p.blocker ?? 'ok', count: 2, major: 1, follow_up: p.changed !== true }
  if (path.includes('/rpc/open_action_plan_follow_up')) return p.changed ? 0 : 2
  if (path.includes('/rpc/mission_closure_blocker')) return p.blocker ?? null
  if (path.includes('/rpc/portal_account_shared') || path.includes('/rpc/org_followed_elsewhere')) return p.changed === true
  if (path.includes('/rpc/open_mission_leads')) return p.blocker ? [{ id: 'm', name: p.blocker }] : []
  if (path.includes('/rpc/close_account')) return 'closed'
  if (path.includes('/rpc/set_account_active')) return true
  if (path.includes('/rpc/revoke_portal_access')) return 1
  if (/\/rpc\/(archive|delete)_client$/.test(path)) return p.blocker ?? 'ok'
  if (path.includes('/rpc/assessment_evidence')) {
    const { p_assessments } = JSON.parse(body) as { p_assessments: string[] }
    return p_assessments.flatMap((assessment_id) => (p.evidence ?? []).map((e) => ({ assessment_id, expected: true, ...e })))
  }
  if (path.includes('/rpc/entitlement_allows')) return true
  if (path.includes('/rpc/ai_usage_gate')) return p.aiGate ?? 'ok'
  if (path.includes('/rpc/')) return null
  const table = path.split('/').pop() ?? ''
  if (table === 'documents' && p.docs) return matching(p.docs, url.searchParams)
  if (p.tables?.[table] === null) return []
  const r = row(p, table, table === 'users' && url.searchParams.has('auth_id'))
  if (isHidden(p, table, r, url.searchParams)) return []
  // « id=in.(a,b) » : une ligne par identifiant demandé.
  const ids = url.searchParams.get('id')?.match(/^in\.\((.*)\)$/)?.[1].split(',')
  return ids ? ids.map((id) => ({ ...r, id })) : [r]
}

/** Filtres PostgREST utilisés sur les documents : égalité, liste, non nul. */
function matching(docs: Record<string, unknown>[], filters: URLSearchParams): Record<string, unknown>[] {
  return docs.map((d): Record<string, unknown> => ({ mission_id: 'm', control_id: null, evidence_request_id: null, ...d })).filter((d) => [...filters].every(([column, f]) => {
    if (f.startsWith('eq.')) return String(d[column]) === f.slice(3)
    if (f.startsWith('in.(')) return f.slice(4, -1).split(',').includes(String(d[column]))
    return f !== 'not.is.null' || d[column] !== null
  }))
}

/** La ligne n'est pas servie si la personne n'est pas rattachée, ou si un filtre d'organisation l'exclut. */
function isHidden(p: Persona, table: string, r: Record<string, unknown>, filters: URLSearchParams): boolean {
  if ((EMPTY_TABLES.includes(table) && !p.tables?.[table]) || (LINK_TABLES.includes(table) && !p.team)) return true
  const status = STEP_TABLES.includes(table) ? filters.get('status') : null
  if (status === `neq.${r.status}` || (status?.startsWith('eq.') && status !== `eq.${r.status}`)) return true
  const permission = filters.get('permission')?.match(/^in\.\((.*)\)$/)?.[1].split(',')
  if (permission && r.permission && !permission.includes(String(r.permission))) return true
  const contactOrg = filters.get('client_portal_contacts.client_org_id')
  if (contactOrg && contactOrg !== `eq.${r.client_org_id}`) return true
  return ['organization_id', 'cabinet_id'].some((c) => {
    const f = filters.get(c)
    return f !== null && f.startsWith('eq.') && f.slice(3) !== r[c]
  })
}

function fakeSupabase(p: Persona, writes: string[], stored: string[], sent: string[], onReady: (port: number) => void): Deno.HttpServer<Deno.NetAddr> {
  return Deno.serve({ hostname: '127.0.0.1', port: 0, onListen: () => {} }, async (req) => {
    const url = new URL(req.url)
    const path = url.pathname
    const body = await req.text()
    if (path.startsWith('/essai-pret/')) {
      onReady(Number(path.split('/').pop()))
      return new Response('ok')
    }
    if (path.startsWith('/fausse-ia/')) {
      sent.push(`${req.method} ${path.slice('/fausse-ia'.length)} ${body}`)
      return Response.json({ id: 'copie-neuve', content: [{ type: 'text', text: '{"findings":[]}' }], usage: {} })
    }
    if (path.startsWith('/faux-courrier/')) {
      sent.push(`${req.method} ${path} ${body}`)
      return p.mail === 'panne' ? new Response('panne', { status: 500 }) : Response.json({ id: 'message' })
    }
    if (path.startsWith('/storage/v1/object/list/')) return Response.json(p.received ?? [])
    if (path.startsWith('/storage/v1/object/upload/sign/')) return Response.json({ url: `${path.slice('/storage/v1'.length)}?token=droit` })
    if ((p.docs || p.stored !== undefined) && path.startsWith('/storage/')) return new Response(p.stored ?? '')
    if (p.scan && path === '/functions/v1/ai-documents') return Response.json(p.scan)
    if (path === '/auth/v1/token') {
      if (p.password === 'panne') return Response.json({ error_code: 'over_request_rate_limit' }, { status: 429 })
      return p.password === 'faux' ? Response.json({ error_code: 'invalid_credentials' }, { status: 400 }) : Response.json({ access_token: 'verif' })
    }
    if (path === '/auth/v1/logout') return new Response(null, { status: 204 })
    if (path === '/auth/v1/user' && req.method === 'PUT') {
      if (p.ownUpdate) return Response.json({ error_code: 'reauthentication_needed' }, { status: 400 })
      writes.push('PUT /auth/v1/user')
      stored.push(body)
    }
    const isWrite = !['GET', 'HEAD'].includes(req.method)
    if (isWrite && !path.includes('/rpc/') && !path.includes('/auth/v1/user')) {
      writes.push(`${req.method} ${path.split('/').pop()}`)
      stored.push(body)
    }
    if (/\/rpc\/(decide_observation|respond_to_action|decide_action|submit_action_proof|add_client_observation|close_mission|share_scoping_note|close_account|set_account_active|revoke_portal_access|archive_client|delete_client|return_controls|send_action_plan|request_review_agreement|give_review_agreement|send_mission_results)$/.test(path)) stored.push(body)
    if (path.startsWith('/auth/v1/admin/')) writes.push(`${req.method} ${path}`)
    if (p.broken?.includes(path.split('/').pop() ?? '')) return Response.json({ message: 'panne' }, { status: 500 })
    if (req.method === 'POST' && p.duplicates?.includes(path.split('/').pop() ?? '')) return Response.json({ code: '23505', message: 'doublon' }, { status: 409 })
    const single = (req.headers.get('accept') ?? '').includes('pgrst.object')
    // Table vide avant l'écriture : la ligne créée est tout de même rendue.
    const created = req.method === 'POST' && EMPTY_TABLES.includes(path.split('/').pop() ?? '')
    const data = created ? [{ id: 'x' }] : answer(p, url, body)
    const wantsRow = single && path.startsWith('/rest/') && !path.includes('/rpc/') && Array.isArray(data)
    if (wantsRow && data.length === 0) return Response.json({ code: 'PGRST116', message: 'aucune ligne', details: 'The result contains 0 rows' }, { status: 406 })
    return Response.json(wantsRow ? data[0] : data)
  })
}

/** Démarre la fonction une seule fois pour ce profil et joue les appels dans l'ordre. */
export async function run(root: string, fn: string, persona: Persona, calls: Call[]): Promise<Outcome[]> {
  const writes: string[] = []
  const stored: string[] = []
  const sent: string[] = []
  // La fonction choisit un port libre et l'annonce (entry.ts) : deux essais ne peuvent pas prendre le même.
  const ready = Promise.withResolvers<number>()
  const server = fakeSupabase(persona, writes, stored, sent, ready.resolve)
  const child = new Deno.Command('deno', {
    args: ['run', '--no-check', '--no-lock', '--allow-env', '--allow-read', '--allow-sys', '--allow-net=127.0.0.1', '--node-modules-dir=none', new URL('./entry.ts', import.meta.url).pathname, `${root}/${fn}/index.ts`],
    clearEnv: true, stdout: 'null', stderr: 'null', cwd: Deno.env.get('TMPDIR') ?? '/tmp',
    env: {
      PATH: Deno.env.get('PATH') ?? '', HOME: Deno.env.get('HOME') ?? '',
      SUPABASE_URL: `http://127.0.0.1:${server.addr.port}`,
      SUPABASE_SERVICE_ROLE_KEY: 'k', SUPABASE_ANON_KEY: 'k', ANTHROPIC_API_KEY: 'k', MFA_ENFORCE: 'on',
      PROBATIVE_CRON_SECRET: CRON_SECRET, PROBATIVE_TSA_URL: 'off', CONNECTOR_CRON_SECRET: CRON_SECRET, REVIEW_CRON_SECRET: CRON_SECRET,
      FEASIBILITY_CALLBACK_SECRET: CRON_SECRET, AI_CLEANUP_CRON_SECRET: CRON_SECRET, FAKE_AI: persona.docs ? 'on' : 'off',
      EVIDENCE_CRON_SECRET: CRON_SECRET, FAKE_MAIL: persona.mail ? 'on' : 'off', ...(persona.mail ? { RESEND_API_KEY: 'k' } : {}),
    },
  }).spawn()
  let stopped = false
  const ended = child.status.then(() => { stopped = true })
  const timeout = setTimeout(() => ready.resolve(0), 30_000)
  try {
    const port = await Promise.race([ready.promise, ended.then(() => 0)])
    if (port === 0) return calls.map(() => ({ status: 0, text: 'non démarrée', writes: [], stored: [], sent: [] }))
    const out: Outcome[] = []
    for (const c of calls) {
      writes.length = 0
      stored.length = 0
      sent.length = 0
      const { status, text } = await send(port, persona, c)
      // Les envois en tâche de fond finissent juste après la réponse.
      if (persona.docs) await new Promise((ok) => setTimeout(ok, 300))
      out.push({ status, text, writes: [...writes], stored: [...stored], sent: [...sent] })
    }
    return out
  } finally {
    clearTimeout(timeout)
    if (!stopped) child.kill()
    await ended
    await server.shutdown()
  }
}

async function send(port: number, p: Persona, c: Call): Promise<{ status: number; text: string }> {
  const headers: Record<string, string> = { ...(c.form ? {} : { 'content-type': 'application/json' }), ...c.headers }
  if (!c.anonymous) headers.authorization = `Bearer ${token(p)}`
  try {
    const r = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', headers, body: c.form ?? JSON.stringify(c.body ?? {}), signal: AbortSignal.timeout(15_000) })
    return { status: r.status, text: (await r.text()).slice(0, 2000) }
  } catch {
    return { status: 0, text: 'sans réponse' }
  }
}

/** Exécute les tâches par lots de `size` en parallèle, en gardant l'ordre des résultats. */
export async function pool<T, R>(items: T[], size: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) { const i = next++; out[i] = await work(items[i]) }
  }))
  return out
}
