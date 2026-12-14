-- Jednostavniji tijek objave (odluka vlasnika 14. 12. 2026.): spomen se objavljuje ili plaća odmah
-- uz upisanu e-mail adresu, a adresa se potvrđuje nakon toga, poveznicom ili kodom iz e-maila.
--
-- Anonimni vlasnik nacrta smije objaviti tek kad je upisao adresu (Supabase je drži kao promjenu
-- adrese koja čeka potvrdu, auth.users.email_change). Dok adresa nije potvrđena, na nju ne idu
-- poruke iz knjige sjećanja ni podsjetnici: oni se šalju samo potvrđenoj adresi iz Autha.

create or replace function public.publish_memorial(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  m public.memorials;
  v_free integer;
begin
  select * into m from public.memorials where id = p_id;
  if not found or v_uid is null or m.owner_id <> v_uid then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  -- Anonimni vlasnik mora barem upisati adresu; potvrđuje je poslije.
  if coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
     and not exists (
       select 1 from auth.users u
       where u.id = v_uid and coalesce(u.email_change, '') <> ''
     ) then
    raise exception 'email_required' using errcode = 'P0001';
  end if;
  if m.status = 'hidden' then
    raise exception 'hidden_by_admin' using errcode = 'P0001';
  end if;
  if m.tier = 'free' and m.status = 'draft' then
    select count(*) into v_free from public.memorials x
      where x.owner_id = v_uid and x.tier = 'free' and x.status = 'published';
    if v_free >= 10 then
      raise exception 'free_limit' using errcode = 'P0001';
    end if;
  end if;
  return public.finalize_publish(p_id);
end $$;
