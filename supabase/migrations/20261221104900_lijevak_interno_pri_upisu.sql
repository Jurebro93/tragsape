-- Lijevak: internost događaja pamti se pri upisu (dopuna migracije 20261221104000).
--
-- Dosad se interni račun prepoznavao samo preko živog retka spomena ili narudžbe. Kad se interni
-- spomen obriše, `funnel_events.memorial_id` postane null (ON DELETE SET NULL), a kad se obriše
-- interni korisnik, `orders.user_id` postane null: događaj ostane bez vlasnika i opet se broji kao
-- vanjski. Zato događaj nosi vlastitu oznaku `internal`, postavljenu u trenutku upisa.

alter table public.funnel_events add column internal boolean not null default false;

-- Jednokratno: postojeći događaji čiji spomen ili narudžba još postoje i pripadaju internom računu.
update public.funnel_events f
set internal = true
where exists (
    select 1 from public.memorials m
    where m.id = f.memorial_id and public.is_internal_user(m.owner_id)
  )
  or exists (
    select 1 from public.orders o
    where o.id = f.order_id and (public.is_internal_user(o.user_id) or public.is_internal_email(o.email))
  );

-- Oznaku postavlja okidač, pa vrijedi za svaki upis: `track_funnel`, `track_checkout_started` i
-- `orders_funnel`. Interan je događaj koji bilježi interni račun, ili čiji spomen ili narudžba
-- pripadaju internom računu.
create or replace function public.funnel_events_mark_internal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.internal := coalesce(new.internal, false)
    or public.is_internal_user(auth.uid())
    or exists (
      select 1 from public.memorials m
      where m.id = new.memorial_id and public.is_internal_user(m.owner_id)
    )
    or exists (
      select 1 from public.orders o
      where o.id = new.order_id and (public.is_internal_user(o.user_id) or public.is_internal_email(o.email))
    );
  return new;
end $$;

revoke execute on function public.funnel_events_mark_internal() from public, anon, authenticated;

create trigger funnel_events_mark_internal before insert on public.funnel_events
  for each row execute function public.funnel_events_mark_internal();

-- Izvještaji: uz spremljenu oznaku ostaje i provjera živih redaka, za račun koji je postao interan
-- tek nakon što je događaj zabilježen.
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
    and not f.internal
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
      and not f.internal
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
