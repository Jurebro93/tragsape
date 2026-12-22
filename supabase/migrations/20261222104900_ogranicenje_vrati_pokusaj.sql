-- Vraćanje potrošenog pokušaja u brojaču učestalosti.
--
-- `check_rate_limit` broji pokušaj PRIJE nego što poslužitelj pozove vanjsku uslugu. Kad ta usluga
-- zahtjev odbije iz razloga na koji posjetitelj ne utječe (Supabase Auth odgovori „pričekaj" jer je
-- dosegnuta kvota slanja e-mailova), ništa nije poslano, a pokušaj je potrošen: tri takva dodira na
-- „Pošalji potvrdu ponovno" zaključala bi vlasnika na sat vremena bez ijedne poslane potvrde.
--
-- Funkcija u tekućem prozoru smanji brojač za jedan, nikad ispod nule. Zove je samo poslužitelj
-- (service_role), i samo za pokušaj koji je upravo sam potrošio.
create or replace function public.release_rate_limit(p_key text, p_window_seconds integer)
returns void
language sql security definer set search_path = '' as $$
  update public.rate_limits
  set count = count - 1
  where key = p_key
    and window_start = to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds)
    and count > 0;
$$;

revoke all on function public.release_rate_limit(text, integer) from public, anon, authenticated;
grant execute on function public.release_rate_limit(text, integer) to service_role;
