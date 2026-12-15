-- Lijevak Velike livade za admin: broj tragova i potvrđenih adresa u razdoblju. Stupac
-- email_confirmed_at javne uloge ne smiju čitati, pa brojke daje funkcija koja provjerava admina.
create or replace function public.admin_meadow_funnel(p_since timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'trails', (select count(*) from public.meadow_flowers f where f.created_at >= p_since),
    'confirmed', (select count(*) from public.meadow_flowers f where f.email_confirmed_at >= p_since)
  );
end $$;

revoke execute on function public.admin_meadow_funnel(timestamptz) from public, anon;
grant execute on function public.admin_meadow_funnel(timestamptz) to authenticated, service_role;
