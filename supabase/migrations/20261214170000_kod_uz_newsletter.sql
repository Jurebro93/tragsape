-- Kod za popust uz prijavu na newsletter (odluka vlasnika 14. 12. 2026.): kad je prijava potvrđena,
-- adresa dobiva jednokratni kod od 30 % na spomen. Jedna adresa ima najviše jedan neiskorišten kod,
-- bez obzira je li ga dobila uz newsletter ili uz prijavu netočnog podatka.

create table public.email_coupons (
  id uuid primary key default gen_random_uuid(),
  email_normalized text not null check (email_normalized = lower(btrim(email_normalized)) and char_length(email_normalized) between 3 and 254),
  promo_code_id uuid not null references public.promo_codes (id) on delete cascade,
  source text not null check (source in ('newsletter')),
  created_at timestamptz not null default now()
);

create index email_coupons_email_idx on public.email_coupons (email_normalized);

alter table public.email_coupons enable row level security;
revoke all on public.email_coupons from anon, authenticated;
grant select on public.email_coupons to authenticated;
create policy email_coupons_admin_select on public.email_coupons
  for select to authenticated using (public.is_admin());

-- Izdaje kod za adresu ili vraća njezin postojeći neiskorišteni kod. Poziva ga samo poslužitelj.
create or replace function public.issue_email_coupon(
  p_email text,
  p_code text,
  p_percent integer,
  p_valid_to timestamptz,
  p_source text
)
returns table (code text, valid_to timestamptz, reused boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
  v_code text;
  v_valid_to timestamptz;
begin
  if char_length(v_email) < 3 or position('@' in v_email) = 0 then
    raise exception 'invalid_email' using errcode = 'P0001';
  end if;
  if p_percent is null or p_percent < 1 or p_percent > 100 then
    raise exception 'invalid_percent' using errcode = 'P0001';
  end if;
  -- Dva istodobna zahtjeva za istu adresu ne smiju izdati dva koda.
  perform pg_advisory_xact_lock(hashtext('email_coupon:' || v_email));

  select pc.id, pc.code, pc.valid_to into v_id, v_code, v_valid_to
  from public.promo_codes pc
  where pc.active
    and pc.redeemed_count < coalesce(pc.max_redemptions, 1)
    and (pc.valid_to is null or pc.valid_to > now())
    and (
      exists (select 1 from public.email_coupons e where e.promo_code_id = pc.id and e.email_normalized = v_email)
      or exists (select 1 from public.correction_reports c where c.promo_code_id = pc.id and lower(c.email) = v_email)
    )
  order by pc.created_at
  limit 1;

  if v_id is not null then
    return query select v_code, v_valid_to, true;
    return;
  end if;

  insert into public.promo_codes (code, kind, discount_type, discount_value, max_redemptions, valid_to)
  values (p_code, 'promo', 'percent', p_percent, 1, p_valid_to)
  returning id, promo_codes.code, promo_codes.valid_to into v_id, v_code, v_valid_to;
  insert into public.email_coupons (email_normalized, promo_code_id, source) values (v_email, v_id, p_source);
  return query select v_code, v_valid_to, false;
end $$;

revoke execute on function public.issue_email_coupon(text, text, integer, timestamptz, text) from public, anon, authenticated;
grant execute on function public.issue_email_coupon(text, text, integer, timestamptz, text) to service_role;

-- Kod za prijavu netočnog podatka: ista adresa s neiskorištenim kodom uz newsletter dobiva taj kod.
create or replace function public.claim_correction_coupon(
  p_token text,
  p_email text,
  p_code text,
  p_percent integer,
  p_valid_to timestamptz
)
returns table (code text, valid_to timestamptz, reused boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  r public.correction_reports;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
  v_code text;
  v_valid_to timestamptz;
begin
  if p_percent is null or p_percent < 1 or p_percent > 100 then
    raise exception 'invalid_percent' using errcode = 'P0001';
  end if;

  select * into r from public.correction_reports c where c.claim_token = p_token for update;
  if not found or r.created_at < now() - interval '1 day' then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if r.promo_code_id is not null then
    select pc.code, pc.valid_to into v_code, v_valid_to from public.promo_codes pc where pc.id = r.promo_code_id;
    if v_code is not null then
      return query select v_code, v_valid_to, true;
      return;
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('email_coupon:' || v_email));

  select pc.id, pc.code, pc.valid_to into v_id, v_code, v_valid_to
  from public.promo_codes pc
  where pc.active
    and pc.redeemed_count < coalesce(pc.max_redemptions, 1)
    and (pc.valid_to is null or pc.valid_to > now())
    and (
      exists (select 1 from public.correction_reports c where c.promo_code_id = pc.id and lower(c.email) = v_email)
      or exists (select 1 from public.email_coupons e where e.promo_code_id = pc.id and e.email_normalized = v_email)
    )
  order by pc.created_at
  limit 1;

  if v_id is null then
    insert into public.promo_codes (code, kind, discount_type, discount_value, max_redemptions, valid_to)
    values (p_code, 'promo', 'percent', p_percent, 1, p_valid_to)
    returning id, promo_codes.code, promo_codes.valid_to into v_id, v_code, v_valid_to;
    update public.correction_reports
      set email = p_email, promo_code_id = v_id, coupon_sent_at = now(), updated_at = now()
      where id = r.id;
    return query select v_code, v_valid_to, false;
    return;
  end if;

  update public.correction_reports
    set email = p_email, promo_code_id = v_id, coupon_sent_at = now(), updated_at = now()
    where id = r.id;
  return query select v_code, v_valid_to, true;
end $$;
