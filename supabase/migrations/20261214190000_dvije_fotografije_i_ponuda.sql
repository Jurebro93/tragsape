-- Odluke vlasnika 14. 12. 2026.:
-- 1. Besplatni spomen ima najviše 2 fotografije (dosad 5). Postojeće fotografije ostaju; ograničenje
--    vrijedi za nove.
-- 2. Vlasnik besplatnog spomena jednom dobiva e-mail o tome što donosi Memorijal, s kodom od 30 %.
--    Zapis sprječava drugu takvu poruku istom vlasniku.

create or replace function public.enforce_photo_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_tier text;
  v_count integer;
  v_limit integer;
begin
  if new.kind <> 'photo' then
    return new;
  end if;
  select m.tier into v_tier from public.memorials m where m.id = new.memorial_id for update;
  select count(*) into v_count from public.memorial_photos p
    where p.memorial_id = new.memorial_id and p.kind = 'photo';
  v_limit := case when v_tier = 'free' then 2 else 50 end;
  if v_count >= v_limit then
    raise exception 'photo_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;

alter table public.email_coupons drop constraint email_coupons_source_check;
alter table public.email_coupons add constraint email_coupons_source_check check (source in ('newsletter', 'spomen'));

create table public.upgrade_offers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  memorial_id uuid references public.memorials (id) on delete set null,
  sent_at timestamptz not null default now()
);

alter table public.upgrade_offers enable row level security;
revoke all on public.upgrade_offers from anon, authenticated;
grant select on public.upgrade_offers to authenticated;
create policy upgrade_offers_admin_select on public.upgrade_offers
  for select to authenticated using (public.is_admin());
