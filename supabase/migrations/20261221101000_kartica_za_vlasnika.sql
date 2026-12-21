-- Kartica za vlasnika na njegovom besplatnom spomenu (21. 12. 2026.): činjenično kaže što je
-- spremljeno, a vidi se tek uz Memorijal. Vlasnik je može trajno sakriti; to se pamti uz spomen.
--
-- O tome tko karticu dobiva odlučuje baza: `owner_upgrade_card` vraća redak samo vlasniku
-- objavljenog besplatnog spomena koji karticu nije sakrio. Suradnik, admin i posjetitelj ne
-- dobivaju ništa, pa kartica za njih ne nastaje ni u HTML-u.

create table public.upgrade_card_dismissals (
  memorial_id uuid primary key references public.memorials (id) on delete cascade,
  hidden_at timestamptz not null default now()
);

alter table public.upgrade_card_dismissals enable row level security;
revoke all on public.upgrade_card_dismissals from anon, authenticated;
grant select on public.upgrade_card_dismissals to authenticated;

-- Čita samo vlasnik spomena. Upis ide isključivo kroz `hide_upgrade_card`.
create policy upgrade_card_dismissals_select_owner on public.upgrade_card_dismissals
  for select to authenticated
  using (
    exists (
      select 1 from public.memorials m
      where m.id = memorial_id and m.owner_id = (select auth.uid())
    )
  );

create function public.hide_upgrade_card(p_memorial_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.memorials m
    where m.id = p_memorial_id and m.owner_id = (select auth.uid())
  ) then
    return false;
  end if;
  insert into public.upgrade_card_dismissals (memorial_id) values (p_memorial_id)
    on conflict (memorial_id) do nothing;
  return true;
end $$;

create function public.owner_upgrade_card(p_memorial_id uuid)
returns table (timeline_count integer, letter_count integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::integer from public.timeline_events t where t.memorial_id = m.id),
    (select count(*)::integer from public.letters l where l.memorial_id = m.id and l.visibility = 'public')
  from public.memorials m
  where m.id = p_memorial_id
    and m.owner_id = (select auth.uid())
    and m.tier = 'free'
    and m.status = 'published'
    and not exists (select 1 from public.upgrade_card_dismissals d where d.memorial_id = m.id);
$$;

revoke execute on function public.hide_upgrade_card(uuid) from public, anon;
revoke execute on function public.owner_upgrade_card(uuid) from public, anon;
grant execute on function public.hide_upgrade_card(uuid) to authenticated, service_role;
grant execute on function public.owner_upgrade_card(uuid) to authenticated, service_role;
