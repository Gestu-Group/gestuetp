-- Retour arrière de 00395 : arrête le scellement de la piste d'audit.
-- Les sceaux déjà posés et leur protection sont conservés : ce sont des preuves.
-- Redéployer d'abord la version précédente de probative-seal.
drop function if exists public.get_my_activity_seal();
drop function if exists public.create_activity_seal();
drop function if exists public.verify_activity_seals();
drop function if exists public.activity_seal_hash(text, timestamptz, boolean, jsonb);
