import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { authenticateCaller } from '../_shared/auth.ts'
import { hasCabinetPerm } from '../_shared/cabinet-permissions.ts'
import { sendEmail } from '../_shared/resend.ts'
import { timestamp, tsaUrls } from '../_shared/rfc3161.ts'
import { sealEmail, type ActivitySeal, type RegisterSeal } from './email.ts'

// Ancrage externe des journaux probants.
//  - seal                 : scelle le registre du régulateur (probative_log), puis tous les
//                           journaux de la piste d'audit (activity_log, 00395). Horodate les
//                           deux sceaux et les envoie à un témoin externe, avec une alerte
//                           si un journal ne correspond plus à ce qui avait été scellé.
//  - verify-seal          : confronte un sceau du registre (seq + head_hash) à la base.
//  - verify-activity-seal : confronte un sceau de la piste d'audit (seal_hash) à la base.
// Auth : seal = secret d'ordonnancement (x-cron-secret) seulement ;
//        vérifications = ce secret, ou une personne ayant can_view_audit_trail.

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let out = 0
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return out === 0
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const json = (b: unknown, s: number): Response =>
    new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const cronSecret = req.headers.get('x-cron-secret')
    const expected = Deno.env.get('PROBATIVE_CRON_SECRET')
    let scheduled = false
    if (cronSecret && expected && timingSafeEqual(cronSecret, expected)) {
      scheduled = true
    } else {
      const auth = await authenticateCaller(admin, req)
      if (!auth.ok) return json({ error: auth.message }, auth.status)
      if (auth.profile.role === 'client') return json({ error: 'Accès refusé' }, 403)
      if (!(await hasCabinetPerm(admin, auth.profile.id, 'can_view_audit_trail'))) {
        return json({ error: 'Vous n\'avez pas la permission de consulter la piste d\'audit.' }, 403)
      }
    }

    const body = (await req.json().catch(() => ({}))) as { action?: string; seq?: number; head_hash?: string; seal_hash?: string }
    const action = body.action ?? 'seal'
    if (action === 'seal' && !scheduled) return json({ error: 'Le scellement est réservé à la tâche planifiée.' }, 403)

    if (action === 'verify-activity-seal') {
      if (typeof body.seal_hash !== 'string' || !body.seal_hash) return json({ error: 'seal_hash requis' }, 400)
      const { data: row, error } = await admin.from('activity_seals').select('sealed_at, intact').eq('seal_hash', body.seal_hash).maybeSingle()
      const { data: chainOk, error: chainErr } = await admin.rpc('verify_activity_seals')
      if (error || chainErr) { console.error('[probative-seal] verify:', (error ?? chainErr)?.message); return json({ error: 'Vérification impossible' }, 500) }
      return json({ matches: !!row, sealed_at: row?.sealed_at ?? null, intact: row?.intact ?? null, seals_ok: chainOk === true }, 200)
    }

    // Intégrité globale de la chaîne (SECURITY DEFINER, renvoie ok/checked/broken_seq).
    const { data: vres } = await admin.rpc('verify_probative_chain')
    const v = (Array.isArray(vres) ? vres[0] : vres) as { ok: boolean; checked: number; broken_seq: number | null } | null
    const chainOk = v?.ok ?? false
    const brokenSeq = v?.broken_seq ?? null

    if (action === 'verify-seal') {
      if (typeof body.seq !== 'number' || !body.head_hash) return json({ error: 'seq et head_hash requis' }, 400)
      const { data: row } = await admin.from('probative_log').select('seq, hash').eq('seq', body.seq).maybeSingle()
      const matches = !!row && (row as { hash: string }).hash === body.head_hash
      return json({ matches, chain_ok: chainOk, broken_seq: brokenSeq }, 200)
    }

    if (action === 'seal') {
      const { data: headRows } = await admin.from('probative_log').select('seq, hash').order('seq', { ascending: false }).limit(1)
      const head = (headRows && headRows[0]) as { seq: number; hash: string } | undefined
      const { count } = await admin.from('probative_log').select('id', { count: 'exact', head: true })

      const headHash = head?.hash ?? ''

      const { data: activityData, error: activityErr } = await admin.rpc('create_activity_seal')
      const activity = activityErr ? null : (activityData as ActivitySeal | null)
      if (!activity) console.error('[probative-seal] ALERTE : piste d\'audit non scellée :', activityErr?.message ?? 'réponse vide')

      // Horodatages (best-effort) : un sceau sans jeton sera couvert par le suivant, qui le contient.
      const urls = tsaUrls()
      const [tsa, activityTsa] = await Promise.all([
        headHash && urls.length ? timestamp(headHash, urls) : null,
        activity && urls.length ? timestamp(activity.seal_hash, urls) : null,
      ])

      const seal = {
        seq_head: head?.seq ?? 0,
        entry_count: count ?? 0,
        head_hash: headHash,
        chain_ok: chainOk,
        broken_seq: brokenSeq,
        emitted_to: Deno.env.get('PROBATIVE_SEAL_RECIPIENT') ?? null,
        tst: tsa?.tst ?? null,
        tsa_url: tsa?.url ?? null,
        tst_status: tsa?.status ?? null,
      }
      const { data: inserted, error } = await admin.from('probative_seals').insert(seal).select('*').single()
      if (error) { console.error('[probative-seal] insert:', error.message); return json({ error: 'Échec de scellement' }, 500) }

      if (activity && activityTsa?.status === 'granted') {
        const { error: tstErr } = await admin.from('activity_seal_timestamps')
          .insert({ seal_id: activity.id, tsa_url: activityTsa.url, tst: activityTsa.tst })
        if (tstErr) console.error('[probative-seal] horodatage:', tstErr.message)
      }

      // Émission vers le témoin externe (hors base) : e-mail archivable, en alerte si besoin.
      const recipient = Deno.env.get('PROBATIVE_SEAL_RECIPIENT')
      let emailed = false
      if (recipient) {
        const mail = sealEmail(inserted as RegisterSeal, activity, activityTsa?.status ?? null)
        const r = await sendEmail({ to: recipient, ...mail, from: Deno.env.get('PROBATIVE_SEAL_FROM') })
        emailed = !r.error
        if (r.error) console.error('[probative-seal] email:', r.error)
      } else {
        console.warn('[probative-seal] PROBATIVE_SEAL_RECIPIENT non défini : sceaux enregistrés sans émission externe')
      }

      if (!chainOk) console.error(`[probative-seal] ALERTE : chaîne rompue au seq ${brokenSeq}`)
      if (activity && !activity.intact) console.error(`[probative-seal] ALERTE : anomalie dans la piste d'audit, sceau ${activity.id}`)
      return json({
        seal: inserted, emailed,
        activity: activity && { id: activity.id, intact: activity.intact, timestamp: activityTsa?.status ?? null },
      }, activity ? 201 : 500)
    }

    return json({ error: 'Action inconnue' }, 400)
  } catch (e) {
    console.error('[probative-seal] unexpected:', e instanceof Error ? e.message : String(e))
    return json({ error: 'Erreur interne' }, 500)
  }
})
