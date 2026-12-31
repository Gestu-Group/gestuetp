-- Migration 00418 : état d'activation des contacts du portail (UP)
-- « active » n'était jamais posé. set-password-with-token le tient désormais ; on rattrape l'existant.
update public.client_portal_contacts p set portal_status = 'active'
  from public.users u
  where u.id = p.user_id and u.role = 'client' and p.portal_status <> 'active'
    and (u.last_sign_in_at is not null or u.password_changed_at is not null);
