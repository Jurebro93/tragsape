-- Mjerenje ponude i zaštita poslužitelja (izvještaj od 21. 12. 2026., potez 2 i dio 6).
-- 1. Brojač otvaranja uz /izradi i /livada broji i naslovnicu, /cjenik, /primjer, /poklon i /popust.
--    I dalje samo zbroj po danu i stranici, bez ikakvog identifikatora posjetitelja.
-- 2. Novi korak lijevka: otvorena kartica Memorijala na pregledu (`memorial_card_opened`).
-- 3. Lijevak u adminu ne broji interne račune: ulogu admin u `profiles` i adrese s `admin_emails`.
-- 4. Provjera prava i granice fotografija prije nego poslužitelj počne obrađivati sliku.

-- ---------------------------------------------------------------------------------------------
-- 1. Stranice koje brojač smije brojiti
-- ---------------------------------------------------------------------------------------------
alter table public.page_views_daily drop constraint page_views_daily_page_check;
alter table public.page_views_daily add constraint page_views_daily_page_check
  check (page in ('/', '/izradi', '/livada', '/cjenik', '/primjer', '/poklon', '/popust'));

-- ---------------------------------------------------------------------------------------------
-- 2. Korak „otvorena kartica Memorijala na pregledu"
-- ---------------------------------------------------------------------------------------------
alter table public.funnel_events drop constraint funnel_events_name_check;
alter table public.funnel_events add constraint funnel_events_name_check check (name in (
  'draft_started', 'story_saved', 'photo_added', 'step_review', 'memorial_card_opened', 'email_entered',
  'email_confirmed', 'published_free', 'checkout_started', 'paid'));

create or replace function public.track_funnel(p_name text, p_memorial_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_name not in ('draft_started', 'story_saved', 'photo_added', 'step_review', 'memorial_card_opened',
                    'email_entered', 'email_confirmed', 'published_free') then
    raise exception 'invalid_event' using errcode = 'P0001';
  end if;
  if not public.can_edit_memorial(p_memorial_id) then
    return;
  end if;
  -- Svaki korak se za jedan memorijal bilježi jednom.
  if exists (select 1 from public.funnel_events f where f.memorial_id = p_memorial_id and f.name = p_name) then
    return;
  end if;
  insert into public.funnel_events (name, memorial_id, attribution)
  select p_name, m.id, m.attribution from public.memorials m where m.id = p_memorial_id;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 3. Interni računi izvan lijevka
-- ---------------------------------------------------------------------------------------------
-- Interni račun: uloga admin ili adresa (potvrđena ili ona koja čeka potvrdu) s popisa admin_emails.
create or replace function public.is_internal_user(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user_id is not null and (
    exists (select 1 from public.profiles p where p.id = p_user_id and p.role = 'admin')
    or exists (
      select 1 from auth.users u
      join public.admin_emails a on a.email in (lower(u.email), lower(nullif(u.email_change, '')))
      where u.id = p_user_id
    )
  )
$$;

-- Interna adresa: na popisu admin_emails ili pripada računu s ulogom admin.
create or replace function public.is_internal_email(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_email is not null and btrim(p_email) <> '' and (
    exists (select 1 from public.admin_emails a where a.email = lower(btrim(p_email)))
    or exists (
      select 1 from auth.users u
      join public.profiles p on p.id = u.id and p.role = 'admin'
      where lower(u.email) = lower(btrim(p_email))
    )
  )
$$;

revoke execute on function public.is_internal_user(uuid) from public, anon, authenticated;
revoke execute on function public.is_internal_email(text) from public, anon, authenticated;

-- Događaj je interan ako je spomen ili narudžba uz njega interna. Događaj kojem su spomen i
-- narudžba obrisani nema vlasnika, pa se broji.
create or replace function public.admin_funnel_counts(p_since timestamptz)
returns table (name text, total bigint, from_meadow bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return query
  select f.name,
         count(*),
         count(*) filter (where f.attribution ->> 'iz' = 'livada')
  from public.funnel_events f
  left join public.memorials m on m.id = f.memorial_id
  left join public.orders o on o.id = f.order_id
  where f.occurred_at >= p_since
    and not public.is_internal_user(m.owner_id)
    and not public.is_internal_user(o.user_id)
    and not public.is_internal_email(o.email)
  group by f.name;
end $$;

revoke execute on function public.admin_funnel_counts(timestamptz) from public, anon;
grant execute on function public.admin_funnel_counts(timestamptz) to authenticated, service_role;

create or replace function public.admin_attribution_report(p_since timestamptz default now() - interval '90 days')
returns table (source text, drafts bigint, published bigint, paid_orders bigint, revenue_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return query
  with events as (
    select coalesce(nullif(f.attribution ->> 'iz', ''), nullif(f.attribution ->> 'utm_source', ''), '(izravno)') as src,
           f.name, o.total_cents
    from public.funnel_events f
    left join public.memorials m on m.id = f.memorial_id
    left join public.orders o on o.id = f.order_id
    where f.occurred_at >= p_since
      and not public.is_internal_user(m.owner_id)
      and not public.is_internal_user(o.user_id)
      and not public.is_internal_email(o.email)
  )
  select e.src,
         count(*) filter (where e.name = 'draft_started'),
         count(*) filter (where e.name = 'published_free'),
         count(*) filter (where e.name = 'paid'),
         coalesce(sum(e.total_cents) filter (where e.name = 'paid'), 0)::bigint
  from events e
  group by e.src
  order by 4 desc, 2 desc;
end $$;

create or replace function public.admin_meadow_funnel(p_since timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return (
    with external as (
      select f.created_at, f.email_confirmed_at
      from public.meadow_flowers f
      left join public.memorials m on m.id = f.memorial_id
      where not public.is_internal_email(f.email)
        and not public.is_internal_user(m.owner_id)
    )
    select jsonb_build_object(
      'trails', count(*) filter (where e.created_at >= p_since),
      'confirmed', count(*) filter (where e.email_confirmed_at >= p_since)
    )
    from external e
  );
end $$;

-- ---------------------------------------------------------------------------------------------
-- 4. Fotografije: provjera prije obrade
-- ---------------------------------------------------------------------------------------------
-- Granica broja fotografija po paketu na jednom mjestu: besplatni spomen 2, Memorijal 50.
create or replace function public.photo_limit_for_tier(p_tier text) returns integer
language sql immutable set search_path = '' as $$
  select case when p_tier = 'free' then 2 else 50 end
$$;

create or replace function public.enforce_photo_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_tier text;
  v_count integer;
begin
  if new.kind <> 'photo' then
    return new;
  end if;
  select m.tier into v_tier from public.memorials m where m.id = new.memorial_id for update;
  select count(*) into v_count from public.memorial_photos p
    where p.memorial_id = new.memorial_id and p.kind = 'photo';
  if v_count >= public.photo_limit_for_tier(v_tier) then
    raise exception 'photo_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Smije li pozivatelj sada dodati fotografiju: 'ok', 'forbidden' (nije njegov spomen ili ne postoji)
-- ili 'limit'. Poslužitelj to pita prije obrade slike; konačnu riječ i dalje ima okidač pri upisu.
create or replace function public.photo_upload_check(p_memorial_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tier text;
  v_count integer;
begin
  if not public.can_edit_memorial(p_memorial_id) then
    return 'forbidden';
  end if;
  select m.tier into v_tier from public.memorials m where m.id = p_memorial_id;
  select count(*) into v_count from public.memorial_photos p
    where p.memorial_id = p_memorial_id and p.kind = 'photo';
  if v_count >= public.photo_limit_for_tier(v_tier) then
    return 'limit';
  end if;
  return 'ok';
end $$;

revoke execute on function public.photo_limit_for_tier(text) from public, anon;
grant execute on function public.photo_limit_for_tier(text) to authenticated, service_role;
revoke execute on function public.photo_upload_check(uuid) from public, anon;
grant execute on function public.photo_upload_check(uuid) to authenticated, service_role;
