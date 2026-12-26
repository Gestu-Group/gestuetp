# Sceaux des journaux

Chaque nuit à 2 h (UTC), `probative-seal` scelle le registre du régulateur et la piste d'audit de toutes les organisations (migration 00395). Chaque sceau contient l'empreinte du précédent.

## Réglages (secrets des Edge Functions)

| Nom | Rôle |
|---|---|
| `PROBATIVE_SEAL_RECIPIENT` | Boîte qui conserve les sceaux et reçoit les alertes. Sans elle, aucun témoin hors de la base. |
| `PROBATIVE_TSA_URL` | Service d'horodatage principal, freeTSA par défaut |
| `PROBATIVE_TSA_FALLBACK_URL` | Service de secours, facultatif |

## Lire l'e-mail

- **ALERTE** : anomalie nouvelle, ou piste d'audit non scellée. À traiter le jour même.
- **Anomalie connue** : déjà signalée, avec la date du premier constat.
- **Aucun e-mail un matin** : la tâche n'a pas tourné. Voir `cron.job_run_details` et `net._http_response`.

## Contrôler un ancien sceau

Comparer l'empreinte reçue par e-mail à la base, en super-administrateur :

```sql
select sealed_at, intact from public.activity_seals where seal_hash = '<empreinte>';
```

Aucune ligne : le sceau a été modifié ou supprimé. Les têtes des journaux figurent aussi dans l'e-mail.

## Limites

- Un sceau ne dit rien de ce qui s'est passé avant sa pose.
- L'application vérifie que le jeton d'horodatage porte sur la bonne empreinte, pas la signature du service : ce contrôle se fait à part, avec le certificat du service.
- Base de test : le registre du régulateur est rompu à la ligne 8 depuis le 2026-08-05.
