-- Statistika za admina (`/admin/statistika`): brojke po danu, usporedba razdoblja, lijevak i izvori.
--
-- 1. Brojač otvaranja broji i tri skupine: Vodič, imenik i javne spomene (skupno, bez oznake spomena).
-- 2. `article_views_daily`: otvaranja objavljenih članaka po danu. Bez ikakvog podatka o posjetitelju.
-- 3. `admin_statistics_days`: jedan zbroj po danu i mjeri. `admin_statistics_period`: izvori, lijevak i
--    stanje stranice za razdoblje. Obje provjeravaju ulogu admin i ne vraćaju ni adrese ni sadržaj.
--
-- Dan je uvijek kalendarski dan u zoni Europe/Zagreb. Interni računi (uloga admin i `admin_emails`)
-- isključeni su isto kao u lijevku. Migracija samo dodaje, pa smije na bazu prije novog koda.

-- ---------------------------------------------------------------------------------------------
-- 1. Skupine stranica
-- ---------------------------------------------------------------------------------------------
alter table public.page_views_daily drop constraint if exists page_views_daily_page_check;
alter table public.page_views_daily add constraint page_views_daily_page_check
  check (page in ('/', '/izradi', '/livada', '/cjenik', '/primjer', '/poklon', '/popust',
                  '/vodic', '/imenik', '/spomen'));

-- ---------------------------------------------------------------------------------------------
-- 2. Otvaranja članaka
-- ---------------------------------------------------------------------------------------------
create table if not exists public.article_views_daily (
  day date not null,
  article_id uuid not null references public.articles (id) on delete cascade,
  views integer not null default 0 check (views >= 0),
  primary key (day, article_id)
);
create index if not exists article_views_daily_article_idx on public.article_views_daily (article_id);

alter table public.article_views_daily enable row level security;
revoke all on public.article_views_daily from anon, authenticated;
grant select on public.article_views_daily to authenticated;
grant all on public.article_views_daily to service_role;
drop policy if exists article_views_daily_admin_select on public.article_views_daily;
create policy article_views_daily_admin_select on public.article_views_daily
  for select to authenticated using (public.is_admin());

-- Broji otvaranje članka: u zbroj Vodiča i u zbroj tog članka. Adresa bez objavljenog članka (stranica
-- „nema je") ne broji se nigdje. Poziva ga samo poslužitelj.
create or replace function public.count_article_view(p_slug text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Europe/Zagreb')::date;
  v_article uuid;
begin
  select a.id into v_article from public.articles a where a.slug = p_slug and a.status = 'published';
  if v_article is null then
    return;
  end if;
  insert into public.article_views_daily (day, article_id, views) values (v_day, v_article, 1)
  on conflict (day, article_id) do update set views = public.article_views_daily.views + 1;
  perform public.count_page_view('/vodic');
end $$;

revoke execute on function public.count_article_view(text) from public, anon, authenticated;
grant execute on function public.count_article_view(text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 3. Tko je interan, kao skup (isto pravilo kao `is_internal_user` i `is_internal_email`)
-- ---------------------------------------------------------------------------------------------
-- Statistika prolazi kroz tisuće redaka, pa se interni računi pročitaju jednom, umjesto poziva po retku.
create or replace function public.internal_user_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p where p.role = 'admin'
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
    join public.profiles p on p.id = u.id and p.role = 'admin'
    where u.email is not null and u.email <> ''
$$;

revoke execute on function public.internal_user_ids() from public, anon, authenticated;
revoke execute on function public.internal_email_list() from public, anon, authenticated;

create index if not exists funnel_events_memorial_idx on public.funnel_events (memorial_id) where memorial_id is not null;
create index if not exists candles_day_idx on public.candles (day);

-- ---------------------------------------------------------------------------------------------
-- 4. Brojke po danu
-- ---------------------------------------------------------------------------------------------
-- Vraća { rows: [[dan, mjera, broj], …], since: { start, steps, views: { stranica: dan } } }.
-- Dan bez retka za neku mjeru znači nulu, osim prije početka mjerenja (`since`), kad brojke nema.
--
-- Mjere: views:<stranica>; started (započeti spomeni); published (prva objava, besplatna ili plaćena);
-- trails (tragovi posjetitelja, bez cvijeta koji spomen dobije pri objavi); emails (adrese potvrđene uz
-- račun ili trag, svaka jednom); newsletter i unsubscribed; candles i candle_visitors (sažetak
-- posjetitelja vrijedi jedan dan); messages; orders, orders_free (iznos nula) i revenue za narudžbe kojima
-- novac nije vraćen, po danu plaćanja; refunds i refund_cents po danu povrata.
create or replace function public.admin_statistics_days(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := p_from::timestamp at time zone 'Europe/Zagreb';
  v_to timestamptz := (p_to + 1)::timestamp at time zone 'Europe/Zagreb';
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'invalid_range' using errcode = 'P0001';
  end if;

  with internal_users as materialized (
    select t.id from public.internal_user_ids() as t(id)
  ), internal_emails as materialized (
    select t.email from public.internal_email_list() as t(email)
  ), internal_memorials as materialized (
    -- Spomen internog računa, i spomen koji je interni račun započeo pa mu je uloga poslije oduzeta.
    select m.id from public.memorials m where m.owner_id in (select i.id from internal_users i)
    union
    select f.memorial_id from public.funnel_events f
      where f.internal and f.name = 'draft_started' and f.memorial_id is not null
  ), order_rows as (
    select o.status, o.total_cents, o.paid_at, o.refunded_at
    from public.orders o
    where o.status in ('paid', 'refunded')
      and ((o.paid_at >= v_from and o.paid_at < v_to) or (o.refunded_at >= v_from and o.refunded_at < v_to))
      and not exists (select 1 from internal_users i where i.id = o.user_id)
      and not exists (select 1 from internal_emails e where e.email = lower(btrim(o.email)))
      and not exists (select 1 from public.funnel_events f where f.order_id = o.id and f.internal)
  ), confirmed as (
    select c.email, min(c.at) as at
    from (
      select lower(btrim(u.email)) as email, u.email_confirmed_at as at from auth.users u
        where u.email_confirmed_at is not null and coalesce(u.email, '') <> '' and not coalesce(u.is_anonymous, false)
      union all
      select lower(btrim(f.email)), f.email_confirmed_at from public.meadow_flowers f
        where f.email_confirmed_at is not null and f.email is not null
    ) c
    where not exists (select 1 from internal_emails e where e.email = c.email)
    group by c.email
  ), measured as (
    select v.day, 'views:' || v.page as metric, v.views::bigint as value
    from public.page_views_daily v where v.day between p_from and p_to
    union all
    select (f.occurred_at at time zone 'Europe/Zagreb')::date, 'started', count(*)
    from public.funnel_events f
    where f.name = 'draft_started' and f.occurred_at >= v_from and f.occurred_at < v_to and not f.internal
      and not exists (select 1 from internal_memorials i where i.id = f.memorial_id)
    group by 1
    union all
    select (m.published_at at time zone 'Europe/Zagreb')::date, 'published', count(*)
    from public.memorials m
    where m.published_at >= v_from and m.published_at < v_to
      and not exists (select 1 from internal_memorials i where i.id = m.id)
    group by 1
    union all
    -- Objavljeni pa obrisani spomen: ostao je samo događaj.
    select (f.occurred_at at time zone 'Europe/Zagreb')::date, 'published', count(*)
    from public.funnel_events f
    where f.name = 'published_free' and f.memorial_id is null and not f.internal
      and f.occurred_at >= v_from and f.occurred_at < v_to
    group by 1
    union all
    select (f.created_at at time zone 'Europe/Zagreb')::date, 'trails', count(*)
    from public.meadow_flowers f
    where f.email is not null and f.created_at >= v_from and f.created_at < v_to
      and not exists (select 1 from internal_emails e where e.email = lower(btrim(f.email)))
      and not exists (select 1 from internal_memorials i where i.id = f.memorial_id)
    group by 1
    union all
    select (c.at at time zone 'Europe/Zagreb')::date, 'emails', count(*)
    from confirmed c where c.at >= v_from and c.at < v_to
    group by 1
    union all
    select (n.confirmed_at at time zone 'Europe/Zagreb')::date, 'newsletter', count(*)
    from public.newsletter_subscribers n
    where n.confirmed_at >= v_from and n.confirmed_at < v_to
      and not exists (select 1 from internal_emails e where e.email = n.email_normalized)
    group by 1
    union all
    select (n.unsubscribed_at at time zone 'Europe/Zagreb')::date, 'unsubscribed', count(*)
    from public.newsletter_subscribers n
    where n.unsubscribed_at >= v_from and n.unsubscribed_at < v_to
      and not exists (select 1 from internal_emails e where e.email = n.email_normalized)
    group by 1
    union all
    select x.day, y.metric, y.value
    from (
      select c.day, count(*) as candles, count(distinct c.visitor_hash) as visitors
      from public.candles c
      where c.day between p_from and p_to
        and not exists (select 1 from internal_memorials i where i.id = c.memorial_id)
      group by c.day
    ) x cross join lateral (values ('candles', x.candles), ('candle_visitors', x.visitors)) as y(metric, value)
    union all
    select (g.created_at at time zone 'Europe/Zagreb')::date, 'messages', count(*)
    from public.guestbook_entries g
    where g.created_at >= v_from and g.created_at < v_to and g.status <> 'removed'
      and not exists (select 1 from internal_memorials i where i.id = g.memorial_id)
    group by 1
    union all
    select x.day, y.metric, y.value
    from (
      select (o.paid_at at time zone 'Europe/Zagreb')::date as day, count(*) as orders,
             count(*) filter (where o.total_cents = 0) as orders_free, sum(o.total_cents)::bigint as revenue
      from order_rows o
      where o.status = 'paid' and o.paid_at >= v_from and o.paid_at < v_to
      group by 1
    ) x cross join lateral (values ('orders', x.orders), ('orders_free', x.orders_free), ('revenue', x.revenue)) as y(metric, value)
    union all
    select x.day, y.metric, y.value
    from (
      select (o.refunded_at at time zone 'Europe/Zagreb')::date as day, count(*) as refunds,
             sum(o.total_cents)::bigint as refund_cents
      from order_rows o
      where o.status = 'refunded' and o.refunded_at >= v_from and o.refunded_at < v_to
      group by 1
    ) x cross join lateral (values ('refunds', x.refunds), ('refund_cents', x.refund_cents)) as y(metric, value)
  ), totals as (
    select t.day, t.metric, sum(t.value)::bigint as value
    from measured t group by t.day, t.metric having sum(t.value) > 0
  )
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(t.day, t.metric, t.value) order by t.day, t.metric), '[]'::jsonb) from totals t),
    'since', jsonb_build_object(
      'start', (select (min(f.occurred_at) at time zone 'Europe/Zagreb')::date from public.funnel_events f),
      'steps', (select (min(f.occurred_at) at time zone 'Europe/Zagreb')::date from public.funnel_events f
                where f.name in ('story_saved', 'photo_added', 'email_entered')),
      'views', (select coalesce(jsonb_object_agg(s.page, s.day), '{}'::jsonb)
                from (select p.page, min(p.day) as day from public.page_views_daily p where p.views > 0 group by p.page) s)
    )
  ) into v;
  return v;
end $$;

revoke execute on function public.admin_statistics_days(date, date) from public, anon;
grant execute on function public.admin_statistics_days(date, date) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- 5. Izvori, lijevak i život na stranici za jedno razdoblje
-- ---------------------------------------------------------------------------------------------
-- `sources`: zbrojevi po oznakama izvora (iz, utm_source, utm_medium, utm_campaign). Definicije su iste kao u
-- brojkama po danu, pa je zbroj izvora jednak ukupnim brojkama. Narudžba bez vlastitog izvora uzima izvor
-- spomena koji je njome plaćen.
-- `funnel`: spomeni započeti od `funnelFrom` do kraja razdoblja i koliko ih je u istom razdoblju stiglo do
-- svakog koraka. Koraci se broje i kad je zabilježen samo neki kasniji: `photo` je broj spomena koji su
-- prošli korak s fotografijom (dodali je ili je preskočili i nastavili), a `with_photo` koliko ih ju je
-- stvarno dodalo. Bez toga bi spomen s preskočenom fotografijom izgledao kao odustajanje.
-- `funnelFrom` je prvi cijeli dan u kojem se bilježe svi koraci i otvaranja /izradi; null kad
-- takvog dana u razdoblju nema.
create or replace function public.admin_statistics_period(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := p_from::timestamp at time zone 'Europe/Zagreb';
  v_to timestamptz := (p_to + 1)::timestamp at time zone 'Europe/Zagreb';
  v_steps date;
  v_opened date;
  v_funnel date;
  v_funnel_from timestamptz;
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'invalid_range' using errcode = 'P0001';
  end if;

  select (min(f.occurred_at) at time zone 'Europe/Zagreb')::date into v_steps
    from public.funnel_events f where f.name in ('story_saved', 'photo_added', 'email_entered');
  select min(p.day) into v_opened from public.page_views_daily p where p.page = '/izradi' and p.views > 0;
  if v_steps is not null and v_opened is not null and greatest(p_from, v_steps + 1, v_opened + 1) <= p_to then
    v_funnel := greatest(p_from, v_steps + 1, v_opened + 1);
    v_funnel_from := v_funnel::timestamp at time zone 'Europe/Zagreb';
  end if;

  with internal_users as materialized (
    select t.id from public.internal_user_ids() as t(id)
  ), internal_emails as materialized (
    select t.email from public.internal_email_list() as t(email)
  ), internal_memorials as materialized (
    select m.id from public.memorials m where m.owner_id in (select i.id from internal_users i)
    union
    select f.memorial_id from public.funnel_events f
      where f.internal and f.name = 'draft_started' and f.memorial_id is not null
  ), events as materialized (
    select f.name, f.memorial_id, f.occurred_at, f.attribution
    from public.funnel_events f
    where f.occurred_at >= v_from and f.occurred_at < v_to and not f.internal
      and f.name in ('draft_started', 'photo_added', 'step_review', 'published_free', 'paid')
      and not exists (select 1 from internal_memorials i where i.id = f.memorial_id)
  ), source_rows as (
    select e.attribution, 1 as started, 0 as published, 0 as orders, 0 as revenue
    from events e where e.name = 'draft_started'
    union all
    select m.attribution, 0, 1, 0, 0
    from public.memorials m
    where m.published_at >= v_from and m.published_at < v_to
      and not exists (select 1 from internal_memorials i where i.id = m.id)
    union all
    select e.attribution, 0, 1, 0, 0
    from events e where e.name = 'published_free' and e.memorial_id is null
    union all
    select case when jsonb_typeof(o.attribution) = 'object' then o.attribution else (
             select m.attribution from public.order_lines l join public.memorials m on m.id = l.memorial_id
             where l.order_id = o.id and l.kind in ('memorial', 'upgrade') order by l.position limit 1
           ) end, 0, 0, 1, o.total_cents
    from public.orders o
    where o.status = 'paid' and o.paid_at >= v_from and o.paid_at < v_to
      and not exists (select 1 from internal_users i where i.id = o.user_id)
      and not exists (select 1 from internal_emails e where e.email = lower(btrim(o.email)))
      and not exists (select 1 from public.funnel_events f where f.order_id = o.id and f.internal)
  ), sources as (
    select r.attribution ->> 'iz' as iz, r.attribution ->> 'utm_source' as source,
           r.attribution ->> 'utm_medium' as medium, r.attribution ->> 'utm_campaign' as campaign,
           sum(r.started) as started, sum(r.published) as published, sum(r.orders) as orders, sum(r.revenue) as revenue
    from source_rows r group by 1, 2, 3, 4
  ), cohort as (
    -- Jedan redak po započetom spomenu, s koracima zabilježenima do kraja razdoblja.
    select s.attribution, 1 as started,
           (s.photo or s.review or s.done)::integer as photo,
           s.photo::integer as with_photo,
           (s.review or s.done)::integer as review,
           s.done::integer as done
    from (
      select (array_agg(e.attribution) filter (where e.name = 'draft_started'))[1] as attribution,
             bool_or(e.name = 'photo_added') as photo,
             bool_or(e.name = 'step_review') as review,
             bool_or(e.name in ('published_free', 'paid')) or exists (
               select 1 from public.memorials m
               where m.id = e.memorial_id and m.published_at is not null and m.published_at < v_to
             ) as done
      from events e
      where v_funnel_from is not null and e.memorial_id is not null and e.occurred_at >= v_funnel_from
      group by e.memorial_id
      having bool_or(e.name = 'draft_started')
    ) s
    union all
    -- Obrisani spomeni: koraci više nisu povezani, pa se zbrajaju po izvoru. Nijedan korak ne može imati više
    -- spomena nego što ih je iz tog izvora započeto (ostatak pripada spomenima započetim ranije).
    select d.attribution, d.started,
           least(greatest(d.photo, d.review, d.done), d.started), least(d.photo, d.started),
           least(greatest(d.review, d.done), d.started), least(d.done, d.started)
    from (
      select e.attribution,
             (count(*) filter (where e.name = 'draft_started'))::integer as started,
             (count(*) filter (where e.name = 'photo_added'))::integer as photo,
             (count(*) filter (where e.name = 'step_review'))::integer as review,
             (count(*) filter (where e.name = 'published_free'))::integer as done
      from events e
      where v_funnel_from is not null and e.memorial_id is null and e.occurred_at >= v_funnel_from
      group by e.attribution
    ) d
  ), funnel as (
    select c.attribution ->> 'iz' as iz, c.attribution ->> 'utm_source' as source,
           c.attribution ->> 'utm_medium' as medium, c.attribution ->> 'utm_campaign' as campaign,
           sum(c.started) as started, sum(c.photo) as photo, sum(c.with_photo) as with_photo, sum(c.review) as review, sum(c.done) as done
    from cohort c group by 1, 2, 3, 4
  ), top_articles as (
    select a.slug, a.title, sum(d.views)::bigint as views
    from public.article_views_daily d join public.articles a on a.id = d.article_id
    where d.day between p_from and p_to
    group by a.id order by 3 desc, a.title limit 10
  )
  select jsonb_build_object(
    'sources', (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from sources s),
    'funnelFrom', v_funnel,
    'funnel', (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb) from funnel f),
    'articles', (select coalesce(jsonb_agg(to_jsonb(t) order by t.views desc, t.title), '[]'::jsonb) from top_articles t),
    'life', jsonb_build_object(
      -- Spomeni koji su u razdoblju dobili barem jednu svijeću.
      'litMemorials', (select count(distinct c.memorial_id) from public.candles c
        where c.day between p_from and p_to and not exists (select 1 from internal_memorials i where i.id = c.memorial_id)),
      -- Trenutno stanje, neovisno o razdoblju.
      'publishedNow', (select count(*) from public.memorials m
        where m.status = 'published' and not exists (select 1 from internal_memorials i where i.id = m.id)),
      'everLit', (select count(*) from public.memorials m
        where m.status = 'published' and m.candle_count > 0 and not exists (select 1 from internal_memorials i where i.id = m.id)),
      'messagesPending', (select count(*) from public.guestbook_entries g join public.memorials m on m.id = g.memorial_id
        where g.status = 'pending' and m.status = 'published' and not exists (select 1 from internal_memorials i where i.id = m.id))
    )
  ) into v;
  return v;
end $$;

revoke execute on function public.admin_statistics_period(date, date) from public, anon;
grant execute on function public.admin_statistics_period(date, date) to authenticated, service_role;
