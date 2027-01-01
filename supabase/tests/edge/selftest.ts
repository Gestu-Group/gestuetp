/**
 * Autotest : retire volontairement des contrôles sur une copie, et vérifie que les essais le voient.
 * Usage : selftest.ts <dossier des fonctions> <config.toml>
 */
import { pool } from './harness.ts'

interface Mutation { label: string; file: string; from: string; to: string; fns: string; expect: string }

const MUTATIONS: Mutation[] = [
  { label: 'second facteur ignoré', file: '_shared/mfa.ts', from: "readClaims(token)?.aal !== 'aal2'", to: 'false', fns: 'issue-measure,admin-user,assign-role', expect: 'sans second facteur' },
  { label: 'compte désactivé accepté', file: '_shared/auth.ts', from: 'if (!p.is_active)', to: 'if (false)', fns: 'smart-risks', expect: 'compte désactivé' },
  { label: 'super-administration ouverte', file: '_shared/auth-platform-owner.ts', from: '|| !row.is_platform_owner', to: '', fns: 'admin-user', expect: 'non super-administrateur' },
  { label: 'permission non vérifiée', file: '_shared/cabinet-permissions.ts', from: 'return data === true', to: 'return true', fns: 'issue-measure', expect: 'collègue sans droit' },
  { label: 'mauvaise permission exigée', file: 'issue-measure/index.ts', from: "'can_issue_measures'", to: "'can_handle_incidents'", fns: 'issue-measure', expect: 'avec can_handle_incidents seulement' },
  { label: 'équipe de mission non vérifiée', file: '_shared/mission-team.ts', from: 'if (!(await isInMissionTeam(admin, caller.id, mission)))', to: 'if (false)', fns: 'smart-risks', expect: 'collègue sans droit' },
  { label: "budget d'IA ignoré", file: '_shared/ai-budget.ts', from: "if (usage === 'none') return null", to: 'if (usage) return null', fns: 'smart-risks', expect: 'budget atteint' },
  { label: 'cloisonnement retiré', file: '_shared/auth.ts', from: 'return !!cabinetId && profile.organization_id === cabinetId', to: 'return true', fns: 'assign-controls', expect: 'autre cabinet' },
  { label: 'affectation par un simple membre', file: 'assign-controls/index.ts', from: '![mission.lead_auditor_id, mission.associate_id].includes(callerProfile.id)', to: 'false', fns: 'assign-controls', expect: 'membre sans responsabilité' },
  { label: 'équipe non vérifiée', file: '_shared/mission-team.ts', from: 'return (data ?? []).length > 0', to: 'return true', fns: 'request-evidence', expect: 'hors équipe' },
  { label: 'secret de tâche ignoré', file: '_shared/reminders.ts', from: 'timingSafeEqual(received, expected)', to: 'true', fns: 'review-reminders', expect: 'mauvais secret' },
  { label: 'rappel envoyé deux fois', file: '_shared/reminders.ts', from: "if (error.code === '23505') return false", to: "if (error.code === '23505') return true", fns: 'evidence-reminders', expect: 'déjà envoyé' },
  { label: 'réponse à une action sans rôle sur la mission', file: 'respond-car/index.ts', from: '!(await hasMissionRole(admin, caller.id, mission, ACTION_ROLES))', to: 'false', fns: 'respond-car', expect: 'collègue sans droit' },
  { label: 'preuve sans rôle sur la mission', file: 'submit-car-proof/index.ts', from: '!(await hasMissionRole(admin, caller.id, mission, ACTION_ROLES))', to: 'false', fns: 'submit-car-proof', expect: 'collègue sans droit' },
  { label: 'fichier d’un autre dossier accepté', file: '_shared/action-proofs.ts', from: '`${folder}/${r.name}` === path', to: 'path.endsWith(r.name)', fns: 'submit-car-proof', expect: 'fichier d’une autre personne' },
  { label: 'dépôt sans rôle sur la mission', file: 'submit-client-document/index.ts', from: '!(await hasMissionRole(admin, caller.id, mission, ACTION_ROLES))', to: 'false', fns: 'submit-client-document', expect: 'collègue sans droit' },
  { label: 'autre horaire sans rôle sur la mission', file: 'request-interview-change/index.ts', from: '!(await hasMissionRole(admin, caller.id, mission, ACTION_ROLES))', to: 'false', fns: 'request-interview-change', expect: 'collègue sans droit' },
  { label: 'entretien d’une mission étrangère', file: 'notify-interview/index.ts', from: 'if (!team.ok)', to: 'if (false)', fns: 'notify-interview', expect: 'hors équipe' },
  { label: 'décision sur une action par un simple membre', file: 'verify-car/index.ts', from: 'mission.lead_auditor_id !== caller.id && mission.associate_id !== caller.id', to: 'false', fns: 'verify-car', expect: 'membre de la mission' },
  { label: 'transmission sans contact du client', file: 'send-to-client-review/index.ts', from: 'contacts.length === 0 && !mission.is_demo', to: 'false', fns: 'send-to-client-review', expect: 'aucun contact' },
  { label: 'réserve sans le rôle approbateur', file: 'client-review-assessment/index.ts', from: "kind === 'reserve' && !", to: "false && !", fns: 'client-review-assessment', expect: 'réserve d’un contributeur' },
  { label: 'observation sans rôle sur la mission', file: 'client-review-assessment/index.ts', from: "!(await hasMissionRole(admin, caller.id, mission, ['contributor', 'approver']))", to: 'false', fns: 'client-review-assessment', expect: 'invité sans droit sur la mission' },
  { label: 'clôture par le chef de mission', file: 'close-mission/index.ts', from: 'if (!isAssociate) return', to: 'if (false) return', fns: 'close-mission', expect: 'clôture par le chef' },
  { label: 'accord donné par le chef de mission', file: 'review-assessment/agreement.ts', from: 'giving && mission.associate_id !== callerId', to: 'false', fns: 'review-assessment', expect: 'accord donné par le chef' },
  { label: 'renvoi par un simple membre', file: 'return-to-fieldwork/index.ts', from: 'mission.lead_auditor_id !== caller.id && mission.associate_id !== caller.id', to: 'false', fns: 'return-to-fieldwork', expect: 'simple membre' },
  { label: 'transmission sans l’accord de l’associé', file: 'send-to-client-review/index.ts', from: "outcome === 'agreement'", to: "outcome === 'x'", fns: 'send-to-client-review', expect: 'sans l\'accord' },
  { label: 'rapport remplacé', file: 'close-mission/report.ts', from: "  if (report.file_path) return refuse(ALREADY, 409)\n  if (typeof path", to: '  if (typeof path', fns: 'close-mission', expect: 'rapport déjà enregistré' },
  { label: 'secret envoyé à l\'IA', file: '_shared/ai-doc-exposure.ts', from: "if ((doc.ai_secret_count ?? 0) > 0) return 'blocked'", to: '', fns: 'ai-documents,smart-analyse', expect: 'avec secret' },
  { label: 'accord du client ignoré', file: '_shared/ai-doc-exposure.ts', from: "return hasConsent ? null : 'consent_required'", to: 'return null', fns: 'smart-analyse', expect: 'accord retiré' },
  { label: 'scan pris pour un document lu', file: 'ai-documents/index.ts', from: 'uninspected: !isTextual', to: 'uninspected: false', fns: 'ai-documents', expect: 'PDF scanné, sans accord' },
  { label: 'preuve manquante ignorée', file: '_shared/assessment-submission.ts', from: 'if (e.expected && (e.document_ids ?? []).length === 0)', to: 'if (false)', fns: 'submit-assessment,submit-assessments-bulk', expect: 'preuve manquante' },
  { label: 'non applicable sans motif', file: '_shared/assessment-submission.ts', from: 'if (!NA_REASONS.includes(na_reason) || !na_details)', to: 'if (false)', fns: 'submit-assessment,submit-assessments-bulk', expect: 'non applicable sans motif' },
  { label: 'contrôle prioritaire dans un lot', file: 'submit-assessments-bulk/index.ts', from: 'if (priority.has(', to: 'if (false && priority.has(', fns: 'submit-assessments-bulk', expect: 'à examiner en premier' },
  { label: 'relance par un simple membre', file: 'remind-client/awaited.ts', from: '![assessment.auditor_id, mission.lead_auditor_id, mission.associate_id].includes(callerId)', to: 'false', fns: 'remind-client', expect: 'membre sans ce contrôle' },
  { label: 'plan envoyé par un simple membre', file: 'generate-action-plan/index.ts', from: 'mission.lead_auditor_id !== caller.id && mission.associate_id !== caller.id', to: 'false', fns: 'generate-action-plan', expect: 'simple membre' },
  { label: 'rappel à un compte sans accès à la mission', file: 'evidence-reminders/actions.ts', from: 'mission.client_id, false)', to: 'mission.client_id)', fns: 'evidence-reminders', expect: 'seule l’équipe est prévenue' },
  { label: 'rappel d’une action remise sans suivi', file: 'evidence-reminders/actionPlan.ts', from: "if (action.status !== 'open' && action.status !== 'in_progress') return null", to: '', fns: 'evidence-reminders', expect: 'remise sans suivi' },
  { label: 'fonction non déclarée', file: 'nouvelle-fonction/index.ts', from: '', to: '', fns: 'fx-rate,issue-measure', expect: 'absente du registre' },
]

const [root, config] = Deno.args
const here = new URL('.', import.meta.url).pathname

async function copy(from: string, to: string): Promise<void> {
  await Deno.mkdir(to, { recursive: true })
  for await (const e of Deno.readDir(from)) {
    if (e.isDirectory) await copy(`${from}/${e.name}`, `${to}/${e.name}`)
    else await Deno.copyFile(`${from}/${e.name}`, `${to}/${e.name}`)
  }
}

async function detected(m: Mutation): Promise<boolean> {
  const dir = await Deno.makeTempDir({ prefix: 'gestu-edge-' })
  try {
    await copy(root, dir)
    if (m.from) {
      const source = await Deno.readTextFile(`${dir}/${m.file}`)
      if (!source.includes(m.from)) { console.log(`Code introuvable pour « ${m.label} » : mettre à jour selftest.ts`); return false }
      await Deno.writeTextFile(`${dir}/${m.file}`, source.replace(m.from, m.to))
    } else await Deno.mkdir(`${dir}/${m.file.split('/')[0]}`)
    const { stdout, stderr } = await new Deno.Command('deno', {
      args: ['run', '--no-lock', '--node-modules-dir=none', '--allow-all', `${here}run.ts`, dir, config, m.fns],
    }).output()
    const found = new TextDecoder().decode(stdout).split('\n').some((l) => l.startsWith('ÉCART') && l.includes(m.expect))
    // Un essai qui plante n'est pas une faille non détectée : en montrer la cause.
    if (!found) console.log(new TextDecoder().decode(stderr).slice(0, 2000))
    return found
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
}

const seen = await pool(MUTATIONS, 2, detected)
MUTATIONS.forEach((m, i) => console.log(`${seen[i] ? 'détectée    ' : 'NON DÉTECTÉE'} ${m.label}`))
if (seen.some((s) => !s)) Deno.exit(1)
console.log('Autotest OK : toutes les failles volontaires sont détectées.')
