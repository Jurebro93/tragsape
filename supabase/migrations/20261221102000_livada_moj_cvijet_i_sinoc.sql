-- Velika livada, 21. 12. 2026.
--
-- 1) „Moj cvijet” u drugom pregledniku. Trag ostavljen u Facebookovom pregledniku pamti se samo ondje.
--    Poveznica iz e-maila zato nosi zaseban ključ koji služi ISKLJUČIVO prepoznavanju: poslužitelj za njega
--    vrati broj cvijeta, a preglednik ga zapamti kao svoj. Taj ključ ne potvrđuje adresu, ne odjavljuje
--    podsjetnik i ne daje nikakvo pravo; claim_token ostaje samo u poveznicama za potvrdu i odjavu.
--    Stupac nije dodijeljen ulogama anon i authenticated, pa ga javnost ne može pročitati.
alter table public.meadow_flowers
  add column view_key text not null default encode(extensions.gen_random_bytes(16), 'hex');
create unique index meadow_flowers_view_key_idx on public.meadow_flowers (view_key);

create function public.meadow_flower_by_view_key(p_key text)
returns bigint
language sql stable security definer set search_path = '' as $$
  select f.number
  from public.meadow_flowers f
  where f.view_key = p_key and f.status = 'visible' and f.number is not null
$$;
revoke all on function public.meadow_flower_by_view_key(text) from public, anon, authenticated;
grant execute on function public.meadow_flower_by_view_key(text) to service_role;

-- 2) Sažetak jedne večeri Sata svijeća: koliko je svijeća upaljeno u zadanom razdoblju i za koliko ljubimaca.
--    Samo javni objavljeni spomeni; vraća isključivo dva zbroja, bez imena i adresa.
create function public.evening_candle_summary(p_since timestamptz, p_until timestamptz)
returns table (candles bigint, pets bigint)
language sql stable security definer set search_path = '' as $$
  select count(*), count(distinct m.id)
  from public.candles c
  join public.memorials m on m.id = c.memorial_id
  where c.created_at >= p_since
    and c.created_at < p_until
    and m.status = 'published'
    and m.visibility = 'public'
$$;
revoke all on function public.evening_candle_summary(timestamptz, timestamptz) from public;
grant execute on function public.evening_candle_summary(timestamptz, timestamptz) to anon, authenticated, service_role;
