# Configuration opérationnelle - Relances graduées

Ce document décrit les étapes à effectuer après le déploiement du chantier #4
(relances graduées sur les demandes de preuves).

## 1. Variables d'environnement Edge Functions

À configurer dans Supabase Dashboard → Settings → Edge Functions :

| Variable | Valeur | Note |
|----------|--------|------|
| `RESEND_API_KEY` | clé API Resend | Déjà présente (utilisée par `_shared/resend.ts`) |
| `RESEND_FROM_EMAIL` | `Gëstu Comply <noreply@gestugroup.com>` | Optionnel, fallback prévu |
| `APP_BASE_URL` | `https://app.gestugroup.com` | URL publique de l'application - utilisée pour les liens dans les emails |

## 2. Migrations à appliquer

```bash
supabase db push
```

Vérifier que les migrations 00064, 00065, 00066 sont bien appliquées.

```sql
-- Vérification rapide
SELECT count(*) FROM public.email_preferences;
SELECT column_name FROM information_schema.columns
  WHERE table_name = 'mission_evidence_requests'
    AND column_name IN ('due_date', 'last_reminder_at');
```

## 3. Déploiement des Edge Functions

```bash
supabase functions deploy evidence-reminders
supabase functions deploy email-preferences
```

## 4. Planification

**Relances désactivées** depuis la migration 00392. Leur contenu a été corrigé ; elles seront replanifiées après
un essai réussi sur l'environnement de test, par une migration sur le modèle de 00363 qui lit
`evidence_cron_secret` dans Vault.

Les clés des tâches planifiées se posent une fois par environnement, sans être affichées :

```bash
bash scripts/setup-scheduler-secrets.sh <ref-du-projet>
```

Pour vérifier les tâches et leurs réponses :

```sql
SELECT jobname, schedule, active FROM cron.job;
SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;
SELECT status_code, error_msg, created FROM net._http_response ORDER BY created DESC LIMIT 10;
```

## 5. Configuration DNS du domaine d'envoi

Sans SPF / DKIM / DMARC, les emails partent en spam. À configurer une seule fois sur
`gestugroup.com` (ou le domaine d'envoi choisi) :

- **SPF** : `v=spf1 include:_spf.resend.com ~all`
- **DKIM** : suivre les instructions Resend Dashboard → Domains → Add domain
- **DMARC** : `v=DMARC1; p=quarantine; rua=mailto:postmaster@gestugroup.com`

Vérifier la délivrabilité avec [mail-tester.com](https://www.mail-tester.com/) avant la mise en prod.

## 6. Tests manuels

La fonction n'accepte que le secret `EVIDENCE_CRON_SECRET`, dans l'en-tête `x-cron-secret`. Corps facultatif :

- `{"dry_run": true}` : compte les messages, sans rien envoyer ni enregistrer. **Toujours commencer par là.**
- `{"mission_id": "..."}` : se limite à une mission, par exemple une mission dont tous les contacts sont à toi.

Règles : J+3, J+7 et J+14 après l'échéance (à défaut, après la demande). Un seul message par personne et par
mission. Une nouvelle échéance ou une demande renvoyée relance un nouveau cycle. Les missions de démonstration,
inactives ou clôturées sont ignorées. Un envoi en échec est réessayé au passage suivant.

### Tester le désabonnement

1. Récupérer un token : `SELECT unsubscribe_token FROM email_preferences WHERE user_id = '...';`
2. Ouvrir `https://app.gestugroup.com/unsubscribe?token=<token>` dans un navigateur privé
3. Désactiver un toggle → vérifier en SQL : `SELECT reminders_enabled FROM email_preferences WHERE user_id = '...';`

## 7. Surveillance

Une absence d'envois pendant 48 h peut signaler un cron arrêté :

```sql
SELECT max(sent_at) FROM public.email_log WHERE type LIKE 'reminder_%';
```

À industrialiser plus tard via une métrique Grafana ou un check Statuscake.
