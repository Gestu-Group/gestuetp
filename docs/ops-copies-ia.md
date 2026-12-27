# Copies de documents chez Anthropic

Un document autorisé est copié chez Anthropic pour être analysé. La base programme l'effacement de cette copie (`ai_file_deletions`, migration 00397) quand :

- le document ou sa mission est supprimé ;
- la copie est remplacée ;
- le client retire son accord et que le document en dépendait.

La fonction `ai-file-cleanup` passe toutes les 15 minutes s'il reste une copie à effacer.

## Vérifier

```sql
select count(*) filter (where deleted_at is null) as en_attente,
       max(attempts) filter (where deleted_at is null) as essais,
       string_agg(distinct last_error, ', ') filter (where deleted_at is null) as motifs
from public.ai_file_deletions;
```

Une copie en attente depuis plus d'une heure mérite un contrôle : `http_401` signale une clé Anthropic invalide, `http_429` une limite de débit.

## Limites

- Les documents gardés par une mission clôturée conservent leur copie.
- Couper l'IA d'une organisation arrête les envois, sans effacer les copies existantes.
