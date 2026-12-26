// E-mail envoyé au témoin externe. Il ne contient que des identifiants techniques et des empreintes.

export interface RegisterSeal {
  id: string; sealed_at: string; seq_head: number; entry_count: number; head_hash: string
  chain_ok: boolean; broken_seq: number | null; tst_status: string | null; tsa_url: string | null
}
export interface ActivitySeal {
  id: number; sealed_at: string; intact: boolean; prev_hash: string; seal_hash: string
  entries: Record<string, { seq: number; hash: string; ok: boolean; since?: string }>
}

function stamp(status: string | null): string {
  if (status === 'granted') return 'obtenu'
  return status === 'failed' ? 'échec, sera couvert par le prochain sceau horodaté' : 'non demandé'
}

export function sealEmail(register: RegisterSeal, activity: ActivitySeal | null, activityStamp: string | null): { subject: string; html: string } {
  const broken = activity ? Object.entries(activity.entries).filter(([, e]) => !e.ok) : []
  const names = broken.map(([journal, e]) => `${journal} depuis le ${(e.since ?? '').slice(0, 10)}`).join(', ')
  // Une anomalie déjà signalée ne relance pas une alerte chaque nuit, sinon plus personne ne les lit.
  const known = activity !== null && broken.length > 0
    && broken.every(([, e]) => e.since !== undefined && Date.parse(e.since) < Date.parse(activity.sealed_at))
  const alert = !activity || (!activity.intact && !known)
  const trail = activity
    ? `<ul>
        <li><b>Sceau n°</b> : ${activity.id}, posé le ${activity.sealed_at}</li>
        <li><b>Journaux scellés</b> : ${Object.keys(activity.entries).length}</li>
        <li><b>Résultat</b> : ${activity.intact ? 'intacts' : `ANOMALIE (${names})`}</li>
        <li><b>Empreinte du sceau</b> : <code>${activity.seal_hash}</code></li>
        <li><b>Empreinte du sceau précédent</b> : <code>${activity.prev_hash || '(premier sceau)'}</code></li>
        <li><b>Horodatage</b> : ${stamp(activityStamp)}</li>
      </ul>
      <p>Têtes des journaux :</p><pre>${Object.entries(activity.entries).map(([j, e]) => `${j} ${e.seq} ${e.hash}`).join('\n')}</pre>`
    : '<p><b>ANOMALIE : la piste d\'audit n\'a pas pu être scellée.</b></p>'

  return {
    subject: `${alert ? 'ALERTE, ' : known ? 'Anomalie connue, ' : ''}Sceau des journaux du ${register.sealed_at.slice(0, 10)}`,
    html: `<h2>Sceau quotidien des journaux</h2>
      <p>Conservez cet e-mail : il atteste l'état des journaux à cette date.</p>
      <h3>Piste d'audit</h3>
      ${trail}
      <h3>Registre du régulateur</h3>
      <ul>
        <li><b>Réf. sceau</b> : ${register.id}</li>
        <li><b>Entrées</b> : ${register.entry_count}, dernière n° ${register.seq_head}</li>
        <li><b>Empreinte de tête</b> : <code>${register.head_hash || '(registre vide)'}</code></li>
        <li><b>Résultat</b> : ${register.chain_ok ? 'intact' : `ROMPU (n° ${register.broken_seq})`}</li>
        <li><b>Horodatage</b> : ${stamp(register.tst_status)}</li>
      </ul>
      <p>Pour contrôler plus tard : actions <code>verify-activity-seal</code> (empreinte du sceau) et <code>verify-seal</code> (n° et empreinte de tête).</p>`,
  }
}
