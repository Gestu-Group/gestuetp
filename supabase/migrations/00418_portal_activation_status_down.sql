-- Migration 00418 : état d'activation des contacts du portail (DOWN)
update public.client_portal_contacts set portal_status = 'invited' where portal_status = 'active';
