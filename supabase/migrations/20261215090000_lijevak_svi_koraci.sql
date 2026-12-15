-- Lijevak za svaki korak (odluka vlasnika 15. 12. 2026.): uz postojeće korake bilježe se spremljena
-- priča, prva fotografija, klik na Objavi/Plati i potvrda adrese; otvaranja /izradi i /livada broje
-- se po danu, bez ikakvog identifikatora posjetitelja.

alter table public.funnel_events drop constraint funnel_events_name_check;
alter table public.funnel_events add constraint funnel_events_name_check check (name in (
  'draft_started', 'story_saved', 'photo_added', 'step_review', 'email_entered', 'email_confirmed',
  'published_free', 'checkout_started', 'paid'));

create or replace function public.track_funnel(p_name text, p_memorial_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_name not in ('draft_started', 'story_saved', 'photo_added', 'step_review', 'email_entered',
                    'email_confirmed', 'published_free') then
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

create table public.page_views_daily (
  day date not null,
  page text not null check (page in ('/izradi', '/livada')),
  views integer not null default 0 check (views >= 0),
  primary key (day, page)
);

alter table public.page_views_daily enable row level security;
revoke all on public.page_views_daily from anon, authenticated;
grant select on public.page_views_daily to authenticated;
create policy page_views_daily_admin_select on public.page_views_daily
  for select to authenticated using (public.is_admin());

-- Broji otvaranje stranice za današnji dan po hrvatskom vremenu. Poziva ga samo poslužitelj.
create or replace function public.count_page_view(p_page text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.page_views_daily (day, page, views)
  values ((now() at time zone 'Europe/Zagreb')::date, p_page, 1)
  on conflict (day, page) do update set views = public.page_views_daily.views + 1;
end $$;

revoke execute on function public.count_page_view(text) from public, anon, authenticated;
grant execute on function public.count_page_view(text) to service_role;
