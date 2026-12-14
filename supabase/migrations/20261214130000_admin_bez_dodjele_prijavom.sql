-- Admin se više ne dodjeljuje sam od sebe kad netko potvrdi adresu s popisa (sigurnosni pregled
-- 14. 12. 2026.). Okidač na auth.users reagirao je i na promjenu e-maila: tko bi potvrdio slobodnu
-- adresu s popisa (npr. anonimni korisnik koji promijeni e-mail, a vlasnik klikne poveznicu), postao
-- bi admin. Ostaje samo izričita radnja u bazi: upis adrese na popis kad račun s potvrđenom adresom
-- već postoji (okidač admin_emails_promote) ili izravna promjena uloge u profiles.

drop trigger if exists on_auth_user_admin on auth.users;
drop function if exists public.promote_listed_admin();
