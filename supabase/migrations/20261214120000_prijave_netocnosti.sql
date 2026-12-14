-- Prijave netočnih podataka (imenik, Vodič) i zahvala kodom za popust; obavijesti u adminu.
--
-- Posjetitelj prijavi netočan podatak; prijava ide adminu. Nakon prijave može ostaviti e-mail i
-- dobiti jednokratni kod za popust (odluka vlasnika 14. 12. 2026.). Ista adresa dobiva isti kod dok
-- ga ne iskoristi, pa se kodovi ne mogu skupljati jednom adresom.

create table public.correction_reports (
  id uuid primary key default gen_random_uuid(),
  page text not null check (char_length(page) between 1 and 300 and page like '/%'),
  subject text check (subject is null or char_length(subject) <= 200),
  message text not null check (char_length(btrim(message)) between 10 and 2000),
  status text not null default 'new' check (status in ('new', 'fixed', 'rejected')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  email text check (email is null or char_length(email) between 3 and 254),
  -- Tajna kojom posjetitelj nakon prijave traži kod. Vidi je samo poslužitelj.
  claim_token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  promo_code_id uuid references public.promo_codes (id) on delete set null,
  coupon_sent_at timestamptz,
  ip_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index correction_reports_status_idx on public.correction_reports (status, created_at desc);
create index correction_reports_email_idx on public.correction_reports (lower(email)) where email is not null;

alter table public.correction_reports enable row level security;
revoke all on public.correction_reports from anon, authenticated;

-- Admin čita i mijenja stanje kroz RLS, bez servisnog ključa; tajna i IP sažetak mu nisu potrebni.
grant select (id, page, subject, message, status, admin_note, email, promo_code_id, coupon_sent_at,
              created_at, updated_at, resolved_at)
  on public.correction_reports to authenticated;
grant update (status, admin_note, updated_at, resolved_at) on public.correction_reports to authenticated;
create policy correction_reports_admin_select on public.correction_reports
  for select to authenticated using (public.is_admin());
create policy correction_reports_admin_update on public.correction_reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Kod za prijavu: jednokratan postotni popust. Poziva ga samo poslužitelj (servisni ključ).
-- Vraća postojeći neiskorišteni kod iste adrese umjesto novoga.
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

  -- Ova prijava već ima kod: isti se šalje ponovno.
  if r.promo_code_id is not null then
    select pc.code, pc.valid_to into v_code, v_valid_to from public.promo_codes pc where pc.id = r.promo_code_id;
    if v_code is not null then
      return query select v_code, v_valid_to, true;
      return;
    end if;
  end if;

  -- Ista adresa s neiskorištenim kodom dobiva taj kod.
  select pc.id, pc.code, pc.valid_to into v_id, v_code, v_valid_to
  from public.correction_reports c
  join public.promo_codes pc on pc.id = c.promo_code_id
  where lower(c.email) = lower(p_email)
    and pc.active
    and pc.redeemed_count < coalesce(pc.max_redemptions, 1)
    and (pc.valid_to is null or pc.valid_to > now())
  order by c.created_at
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

revoke execute on function public.claim_correction_coupon(text, text, text, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_correction_coupon(text, text, text, integer, timestamptz) to service_role;

-- Što čeka admina: obavijesti na svakoj stranici admina.
create or replace function public.admin_attention()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'stripeErrors', (select count(*) from public.stripe_events e where e.error is not null),
    'reports', (select count(*) from public.reports r where r.status = 'open'),
    'corrections', (select count(*) from public.correction_reports c where c.status = 'new'),
    'questions', (select count(*) from public.topic_requests q where q.status = 'new'),
    'dedicationsPending', (select count(*) from public.meadow_flowers f
                           where f.dedication_status = 'pending' and f.status = 'visible'),
    'articlesInReview', (select count(*) from public.articles a where a.status = 'in_review'),
    'newTrails', (select count(*) from public.meadow_flowers f
                  where f.status = 'visible' and coalesce(f.confirmed_at, f.created_at) >= now() - interval '3 days'),
    'newMemorials', (select count(*) from public.memorials m
                     where m.status = 'published' and m.published_at >= now() - interval '3 days')
  );
end $$;

revoke execute on function public.admin_attention() from public, anon;
grant execute on function public.admin_attention() to authenticated, service_role;
