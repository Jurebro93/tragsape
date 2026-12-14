-- Trag na Velikoj livadi vidljiv je odmah, bez klika u e-mailu (odluka vlasnika 14. 12. 2026.).
-- E-mail adresa potvrđuje se zasebno; tek tada vrijede newsletter i godišnji podsjetnik.
alter table public.meadow_flowers add column email_confirmed_at timestamptz;

-- Dosadašnji tragovi postali su vidljivi upravo potvrdom iz e-maila.
update public.meadow_flowers
  set email_confirmed_at = confirmed_at
  where status = 'visible' and email is not null and confirmed_at is not null;

create function public.confirm_meadow_email(p_token text)
returns table (email text, newsletter_opt_in boolean, newly_confirmed boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_row public.meadow_flowers%rowtype;
begin
  select * into v_row from public.meadow_flowers f where f.claim_token = p_token and f.status = 'visible' for update;
  if not found or v_row.email is null then
    return;
  end if;
  if v_row.email_confirmed_at is not null then
    return query select v_row.email, v_row.newsletter_opt_in, false;
    return;
  end if;
  update public.meadow_flowers f set email_confirmed_at = now() where f.id = v_row.id;
  return query select v_row.email, v_row.newsletter_opt_in, true;
end;
$$;
revoke all on function public.confirm_meadow_email(text) from public, anon, authenticated;
grant execute on function public.confirm_meadow_email(text) to service_role;
