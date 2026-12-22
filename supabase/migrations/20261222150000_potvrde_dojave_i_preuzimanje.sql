-- Potvrda kupcu, dojave vlasniku servisa, zapis dnevnog posla i preuzimanje narudžbi uz nacrt
-- (prijedlozi iz pregleda koda 22. 12. 2026.). Samo dodaje tablice, stupce i funkcije, a
-- `claim_drafts` i `admin_attention` zadržavaju potpis, pa smije na bazu prije novog koda.
--
-- 1. `service_notices`: svaka servisna poruka (potvrda kupnje, dojava) šalje se jednom.
-- 2. `stripe_events`: narudžba uz događaj i oznaka „riješeno" koju upisuje admin kroz RLS.
-- 3. `job_runs`: zadnje pokretanje dnevnog posla.
-- 4. `claim_drafts`: uz nacrt na račun prelaze i narudžbe i prava.

-- ---------------------------------------------------------------------------------------------
-- 1. Servisne poruke koje se šalju jednom
-- ---------------------------------------------------------------------------------------------

create table public.service_notices (
  key text primary key check (char_length(key) between 1 and 200),
  attempts integer not null default 0 check (attempts >= 0),
  claimed_at timestamptz,
  failed_at timestamptz,
  sent_at timestamptz
);
comment on table public.service_notices is
  'Servisne poruke koje se šalju jednom, po ključu (npr. „potvrda:<narudžba>"). Redak nastaje prije slanja. Ponavlja se samo redak s `failed_at`; redak bez `sent_at` i `failed_at` znači da se ishod ne zna, pa se ne ponavlja. Bez adresa i sadržaja poruke.';
alter table public.service_notices enable row level security;
revoke all on public.service_notices from anon, authenticated;
grant all on public.service_notices to service_role;

-- Uzima poruku za slanje. True dobiva samo jedan pozivatelj; nakon neuspjeha opet, dok ima pokušaja.
create function public.claim_service_notice(p_key text, p_max_attempts integer, p_retry_minutes integer)
returns boolean
language plpgsql set search_path = '' as $$
begin
  insert into public.service_notices as n (key, attempts, claimed_at) values (p_key, 1, now())
  on conflict (key) do update
    set attempts = n.attempts + 1, claimed_at = now(), failed_at = null
    where n.sent_at is null
      and n.failed_at <= now() - make_interval(mins => p_retry_minutes)
      and n.attempts < p_max_attempts;
  return found;
end $$;

-- Plaćene narudžbe čiji kupac još nije dobio potvrdu: nikad pokušano (prekid odmah nakon ispunjenja)
-- ili neuspjelo slanje, dok ima pokušaja.
create function public.orders_awaiting_receipt(p_since timestamptz, p_max_attempts integer, p_limit integer)
returns setof uuid
language sql stable set search_path = '' as $$
  select o.id
  from public.orders o
  left join public.service_notices n on n.key = 'potvrda:' || o.id::text
  where o.status = 'paid' and o.paid_at >= p_since and o.email is not null
    and (n.key is null or (n.sent_at is null and n.failed_at is not null and n.attempts < p_max_attempts))
  order by o.paid_at
  limit p_limit
$$;

revoke execute on function public.claim_service_notice(text, integer, integer) from public, anon, authenticated;
revoke execute on function public.orders_awaiting_receipt(timestamptz, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_service_notice(text, integer, integer) to service_role;
grant execute on function public.orders_awaiting_receipt(timestamptz, integer, integer) to service_role;

-- Dosadašnje kupnje i događaji: bez poruka unatrag.
insert into public.service_notices (key)
  select 'potvrda:' || o.id::text from public.orders o where o.status in ('paid', 'refunded');
insert into public.service_notices (key)
  select 'stripe-dogadaj:' || e.event_id from public.stripe_events e where e.error is not null
  on conflict (key) do nothing;

-- ---------------------------------------------------------------------------------------------
-- 2. Stripe događaji: narudžba i oznaka „riješeno"
-- ---------------------------------------------------------------------------------------------

alter table public.stripe_events
  add column order_id uuid,
  add column resolved_at timestamptz,
  add column resolved_by uuid references auth.users (id) on delete set null,
  add column resolution_note text check (char_length(resolution_note) <= 500);

comment on column public.stripe_events.order_id is
  'Narudžba kako je navodi Stripe. Namjerno bez stranog ključa: događaj može navesti narudžbu koje više nema.';
comment on column public.stripe_events.resolved_at is 'Kad je admin označio da je slučaj riješen; zvono broji samo neriješene.';

-- Admin smije mijenjati samo oznaku, i samo na događajima s greškom.
create policy stripe_events_admin_resolve on public.stripe_events for update to authenticated
  using (public.is_admin() and error is not null)
  with check (public.is_admin());
revoke insert, update, delete on public.stripe_events from anon, authenticated;
grant update (resolved_at, resolved_by, resolution_note) on public.stripe_events to authenticated;

create or replace function public.admin_attention()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'stripeErrors', (select count(*) from public.stripe_events e where e.error is not null and e.resolved_at is null),
    'reports', (select count(*) from public.reports r where r.status = 'open'),
    'corrections', (select count(*) from public.correction_reports c where c.status = 'new'),
    'questions', (select count(*) from public.topic_requests q where q.status = 'new'),
    'dedicationsPending', (select count(*) from public.meadow_flowers f
                           where f.dedication_status = 'pending' and f.status = 'visible'),
    'articlesInReview', (select count(*) from public.articles a where a.status = 'in_review'),
    'newTrails', (select count(*) from public.meadow_flowers f
                  where f.status = 'visible' and coalesce(f.confirmed_at, f.created_at) >= now() - interval '3 days'),
    'newMemorials', (select count(*) from public.memorials m
                     where m.status = 'published' and m.published_at >= now() - interval '3 days')
  );
end $$;

-- ---------------------------------------------------------------------------------------------
-- 3. Zadnje pokretanje zakazanog posla
-- ---------------------------------------------------------------------------------------------

create table public.job_runs (
  job text primary key check (char_length(job) between 1 and 40),
  started_at timestamptz not null,
  finished_at timestamptz not null,
  ok boolean not null,
  last_ok_at timestamptz,
  summary jsonb not null default '{}',
  failed_parts text[] not null default '{}'
);
comment on table public.job_runs is
  'Zadnje pokretanje svakog zakazanog posla: zbroj i nazivi dijelova koji nisu prošli. Bez adresa i bez teksta greške (on je u dnevniku poslužitelja).';
alter table public.job_runs enable row level security;
create policy job_runs_admin on public.job_runs for select to authenticated using (public.is_admin());
revoke all on public.job_runs from anon, authenticated;
grant select on public.job_runs to authenticated;
grant all on public.job_runs to service_role;

-- ---------------------------------------------------------------------------------------------
-- 4. Preuzimanje nacrta: s nacrtom idu i narudžbe i prava
-- ---------------------------------------------------------------------------------------------

create or replace function public.claim_drafts(p_token text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_hash text := encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  v_anon uuid;
  v_moved integer := 0;
begin
  if v_uid is null or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) then
    raise exception 'email_required' using errcode = 'P0001';
  end if;
  select c.anon_user_id into v_anon from public.draft_claims c
    where c.token_hash = v_hash and c.created_at > now() - interval '1 day';
  if not found then
    return 0;
  end if;
  delete from public.draft_claims where token_hash = v_hash;
  -- Prenosi se samo s računa koji je i dalje anoniman, i nikad na samoga sebe.
  if v_anon = v_uid or not exists (
    select 1 from auth.users u where u.id = v_anon and u.is_anonymous
  ) then
    return 0;
  end if;
  -- Narudžbe idu prije spomena, istim redom kojim ih zaključava `fulfill_order`: uplata koja stigne
  -- usred preuzimanja pričeka i zatim ispuni narudžbu na novom računu.
  update public.orders set user_id = v_uid where user_id = v_anon;
  update public.memorials set owner_id = v_uid where owner_id = v_anon;
  get diagnostics v_moved = row_count;
  update public.entitlements set owner_id = v_uid where owner_id = v_anon;
  -- Pristanak na podsjetnike pripada osobi, pa ide s njom. Postojeći izbor na računu ima prednost.
  insert into public.reminder_prefs (memorial_id, user_id, birthday, adoption, anniversary)
    select r.memorial_id, v_uid, r.birthday, r.adoption, r.anniversary
      from public.reminder_prefs r where r.user_id = v_anon
    on conflict (memorial_id, user_id) do nothing;
  delete from public.reminder_prefs where user_id = v_anon;
  update public.memorial_photos set created_by = v_uid where created_by = v_anon;
  return v_moved;
end $$;
