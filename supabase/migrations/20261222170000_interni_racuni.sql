-- Probni računi bez admin prava (odluka vlasnika 22. 12. 2026.): njihove kupnje i spomeni ne ulaze u statistiku.
--
-- Interan je dosad bio samo admin i adresa s `admin_emails`, a upis na taj popis daje admin prava. Zato probni
-- račun ide na zaseban popis `internal_accounts`. Tko je na njemu, upisuje se izravno u bazu, ne u repozitorij.
-- Potpisi funkcija su isti, a `admin_dashboard` samo dobiva ključ `sales`, pa radi i uz stari kod.

create table if not exists public.internal_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
comment on table public.internal_accounts is
  'Računi za probe. Ne daju nikakva prava; samo se izostavljaju iz statistike, kao i admini.';
alter table public.internal_accounts enable row level security;
revoke all on public.internal_accounts from anon, authenticated;
grant select on public.internal_accounts to authenticated;
grant all on public.internal_accounts to service_role;
drop policy if exists internal_accounts_admin_select on public.internal_accounts;
create policy internal_accounts_admin_select on public.internal_accounts
  for select to authenticated using (public.is_admin());

create or replace function public.is_internal_user(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user_id is not null and (
    exists (select 1 from public.profiles p where p.id = p_user_id and p.role = 'admin')
    or exists (select 1 from public.internal_accounts i where i.user_id = p_user_id)
    or exists (
      select 1 from auth.users u
      join public.admin_emails a on a.email in (lower(u.email), lower(nullif(u.email_change, '')))
      where u.id = p_user_id
    )
  )
$$;

create or replace function public.is_internal_email(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_email is not null and btrim(p_email) <> '' and (
    exists (select 1 from public.admin_emails a where a.email = lower(btrim(p_email)))
    or exists (
      select 1 from auth.users u
      where lower(u.email) = lower(btrim(p_email)) and (
        exists (select 1 from public.profiles p where p.id = u.id and p.role = 'admin')
        or exists (select 1 from public.internal_accounts i where i.user_id = u.id)
      )
    )
  )
$$;

create or replace function public.internal_user_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p where p.role = 'admin'
  union
  select i.user_id from public.internal_accounts i
  union
  select u.id from auth.users u join public.admin_emails a on a.email = lower(u.email)
  union
  select u.id from auth.users u join public.admin_emails a on a.email = lower(nullif(u.email_change, ''))
$$;

create or replace function public.internal_email_list() returns setof text
language sql stable security definer set search_path = '' as $$
  select a.email from public.admin_emails a
  union
  select lower(u.email) from auth.users u
    where u.email is not null and u.email <> '' and (
      exists (select 1 from public.profiles p where p.id = u.id and p.role = 'admin')
      or exists (select 1 from public.internal_accounts i where i.user_id = u.id)
    )
$$;

revoke execute on function public.is_internal_user(uuid) from public, anon, authenticated;
revoke execute on function public.is_internal_email(text) from public, anon, authenticated;
revoke execute on function public.internal_user_ids() from public, anon, authenticated;
revoke execute on function public.internal_email_list() from public, anon, authenticated;

-- Nadzorna ploča: spomeni i prodaja bez internih računa, kao na stranici Statistika.
create or replace function public.admin_dashboard(p_since timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
  v_internal uuid[] := array(select public.internal_user_ids());
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  select jsonb_build_object(
    'memorials', (
      select jsonb_build_object(
        'created', count(*) filter (where m.created_at >= p_since),
        'published', count(*) filter (where m.published_at >= p_since and m.status <> 'draft'),
        'publishedTotal', count(*) filter (where m.status = 'published'),
        'onMeadow', count(*) filter (where m.status = 'published' and m.visibility = 'public'),
        'paidTotal', count(*) filter (where m.status = 'published' and m.tier <> 'free'),
        'openDrafts', count(*) filter (where m.status = 'draft')
      ) from public.memorials m where m.owner_id <> all (v_internal)
    ),
    'sales', (
      select jsonb_build_object('orders', count(*), 'revenueCents', coalesce(sum(o.total_cents), 0))
      from public.orders o
      where o.status = 'paid' and o.paid_at >= p_since
        and (o.user_id is null or o.user_id <> all (v_internal))
        and not public.is_internal_email(o.email)
    ),
    'species', (
      select coalesce(jsonb_object_agg(s.species, s.n), '{}'::jsonb) from (
        select m.species, count(*) as n from public.memorials m
        where m.status = 'published' and m.owner_id <> all (v_internal) group by m.species
      ) s
    ),
    'trails', (
      select jsonb_build_object(
        'new', count(*) filter (where f.status = 'visible' and coalesce(f.confirmed_at, f.created_at) >= p_since),
        'total', count(*) filter (where f.status = 'visible'),
        'waitingEmail', count(*) filter (where f.status = 'pending'),
        'dedicationsPending', count(*) filter (where f.dedication_status = 'pending' and f.status = 'visible')
      ) from public.meadow_flowers f
    ),
    'newsletter', (
      select jsonb_build_object(
        'confirmed', count(*) filter (where n.status = 'confirmed'),
        'newConfirmed', count(*) filter (where n.status = 'confirmed' and n.confirmed_at >= p_since),
        'pending', count(*) filter (where n.status = 'pending'),
        'unsubscribed', count(*) filter (where n.status = 'unsubscribed')
      ) from public.newsletter_subscribers n
    ),
    'accounts', (
      select jsonb_build_object(
        'total', count(*) filter (where u.email_confirmed_at is not null and not u.is_anonymous),
        'new', count(*) filter (where u.email_confirmed_at >= p_since and not u.is_anonymous)
      ) from auth.users u
    ),
    'engagement', jsonb_build_object(
      'candles', (select count(*) from public.candles c where c.created_at >= p_since),
      'messages', (select count(*) from public.guestbook_entries g
                   where g.created_at >= p_since and g.status in ('pending', 'approved')),
      'gestures', (select count(*) from public.gestures g where g.created_at >= p_since)
    ),
    'attention', jsonb_build_object(
      'reports', (select count(*) from public.reports r where r.status = 'open'),
      'questions', (select count(*) from public.topic_requests q where q.status = 'new'),
      'articlesInReview', (select count(*) from public.articles a where a.status = 'in_review'),
      'stripeErrors', (select count(*) from public.stripe_events e where e.error is not null)
    ),
    'content', jsonb_build_object(
      'articles', (select count(*) from public.articles a where a.status = 'published'),
      'questionsTotal', (select count(*) from public.topic_requests q where q.created_at >= p_since)
    )
  ) into v;

  return v;
end $$;
revoke execute on function public.admin_dashboard(timestamptz) from public, anon;
grant execute on function public.admin_dashboard(timestamptz) to authenticated, service_role;
