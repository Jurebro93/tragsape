-- Narudžbe, kodovi, povrati i podsjetnici (nalazi pregleda koda 22. 12. 2026.).
-- Potpisi funkcija i njihova prava ostaju isti, pa migracija smije na bazu prije novog koda.
--
-- 1. Podsjetnici uključeni uz plaćanje upisuju se pri ispunjenju narudžbe (`meta.reminders`).
-- 2. Kod s ograničenim brojem upotreba ne može se iskoristiti više puta nego što smije.
-- 3. Povrat dvostruko plaćene nadogradnje ne skida nadogradnju koja je ispravno plaćena.
-- 4. Skriveni spomen kojem je vraćen novac admin vraća u nacrt, ne u javnost.
-- 5. Preuzimanje nacrta na postojeći račun prenosi i postavke podsjetnika.

-- Nije dodijeljen javnim ulogama: čitaju ga i mijenjaju samo funkcije u bazi.
alter table public.memorials add column if not exists unhide_to_draft boolean not null default false;

comment on column public.memorials.unhide_to_draft is
  'Spomenu je dok je bio skriven vraćen novac: kad ga admin prestane skrivati, vraća se u nacrt.';

CREATE OR REPLACE FUNCTION public.create_order(p_order jsonb, p_lines jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
  v_user uuid := (p_order ->> 'user_id')::uuid;
  v_promo uuid := (p_order ->> 'promo_code_id')::uuid;
  v_max integer;
  v_used integer;
begin
  -- Kod s ograničenim brojem upotreba: uz već iskorištene broje se i tuđe narudžbe koje upravo čekaju
  -- plaćanje, inače bi se isti jednokratni kod mogao platiti na dva računa. Vlastita ranija narudžba se
  -- ne broji, da kupac koji se vrati sa stranice za plaćanje ne blokira sam sebe (nju zatvara
  -- aplikacija). Stripe sesija s takvim kodom traje pola sata, pa se starije narudžbe ne broje.
  if v_promo is not null then
    select max_redemptions, redeemed_count into v_max, v_used
      from public.promo_codes where id = v_promo for update;
    if v_max is not null then
      select v_used + count(*) into v_used from public.orders o
        where o.promo_code_id = v_promo and o.status = 'pending'
          and o.created_at > now() - interval '35 minutes'
          and not coalesce(o.user_id = v_user, false)
          and not coalesce(lower(o.email) = lower(p_order ->> 'email'), false);
      if v_used >= v_max then
        raise exception 'promo_exhausted' using errcode = 'P0001';
      end if;
    end if;
  end if;

  insert into public.orders (user_id, email, subtotal_cents, discount_cents, total_cents,
                             promo_code_id, withdrawal_waiver_at, attribution)
  values (
    (p_order ->> 'user_id')::uuid,
    p_order ->> 'email',
    (p_order ->> 'subtotal_cents')::integer,
    (p_order ->> 'discount_cents')::integer,
    (p_order ->> 'total_cents')::integer,
    (p_order ->> 'promo_code_id')::uuid,
    (p_order ->> 'withdrawal_waiver_at')::timestamptz,
    p_order -> 'attribution'
  ) returning id into v_id;

  insert into public.order_lines (order_id, position, kind, product_key, memorial_id,
                                  unit_amount_cents, discount_cents, total_cents, discount_reason, meta)
  select v_id, (l.ord - 1)::integer, l.value ->> 'kind', l.value ->> 'product_key',
         (l.value ->> 'memorial_id')::uuid,
         (l.value ->> 'unit_amount_cents')::integer,
         (l.value ->> 'discount_cents')::integer,
         (l.value ->> 'total_cents')::integer,
         l.value ->> 'discount_reason',
         coalesce(l.value -> 'meta', '{}'::jsonb)
  from jsonb_array_elements(p_lines) with ordinality as l(value, ord);
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.fulfill_order(p_order_id uuid, p_payment_intent text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  o public.orders;
  l public.order_lines;
  s public.settings;
  pc public.promo_codes;
  pa public.partners;
  m public.memorials;
  v_tier text;
  v_ent uuid;
  v_code text;
  v_days integer;
  v_publish boolean;
  v_visibility text;
  v_gifts jsonb := '[]'::jsonb;
  v_memorials jsonb := '[]'::jsonb;
  -- Stavke koje su plaćene, ali nisu mogle biti primijenjene kako je naručeno. Vidi ih admin.
  v_issues jsonb := '[]'::jsonb;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;
  if o.status = 'paid' then
    return jsonb_build_object('status', 'already_paid', 'user_id', o.user_id,
                              'gifts', '[]'::jsonb, 'memorials', public.order_memorials(o.id),
                              'issues', '[]'::jsonb);
  end if;
  if o.status <> 'pending' then
    raise exception 'invalid_order_status' using errcode = 'P0001';
  end if;

  -- Narudžba od 0 € nema uplate koja bi je zaustavila, pa se granica upotreba koda provjerava ovdje, pod
  -- zaključanim retkom koda. Narudžba plaćena preko Stripea se nikad ne odbija.
  if o.promo_code_id is not null and o.total_cents = 0 then
    select * into pc from public.promo_codes where id = o.promo_code_id for update;
    if pc.max_redemptions is not null and pc.redeemed_count >= pc.max_redemptions then
      raise exception 'promo_exhausted' using errcode = 'P0001';
    end if;
  end if;

  select * into s from public.settings where id;

  update public.orders
    set status = 'paid', paid_at = now(), stripe_payment_intent_id = p_payment_intent,
        email = coalesce(nullif(p_email, ''), email)
    where id = o.id;

  for l in select * from public.order_lines where order_id = o.id order by position loop
    if l.kind = 'memorial' then
      v_tier := case l.product_key when 'memorial_portrait' then 'portrait' else 'memorial' end;
      m := null;
      if l.memorial_id is not null then
        select * into m from public.memorials
          where id = l.memorial_id and owner_id = o.user_id for update;
      end if;
      -- Pravo se veže na memorijal samo ako pripada kupcu i još je besplatan. Ako je u
      -- međuvremenu već plaćen (npr. dvije kartice u dva prozora), kupac dobiva pravo koje može
      -- primijeniti na drugi spomen, a slučaj se bilježi.
      if m.id is not null and m.tier = 'free' and not exists (
        select 1 from public.entitlements e where e.memorial_id = m.id and e.status = 'applied'
      ) then
        v_publish := coalesce((l.meta ->> 'publish')::boolean, false);
        v_visibility := l.meta ->> 'visibility';
        insert into public.entitlements (order_line_id, tier, owner_id, memorial_id, status, applied_at)
        values (l.id, v_tier, o.user_id, m.id, 'applied', now());
        update public.memorials
          set tier = v_tier,
              visibility = case when v_visibility in ('public', 'unlisted', 'private')
                                then v_visibility else visibility end
          where id = m.id;
        -- Pristanak na podsjetnike dan uz plaćanje: prije plaćenog paketa se ne može zapisati.
        if coalesce((l.meta ->> 'reminders')::boolean, false) then
          insert into public.reminder_prefs (memorial_id, user_id)
          values (m.id, o.user_id)
          on conflict (memorial_id, user_id) do nothing;
        end if;
        if v_publish and m.status = 'draft' and char_length(btrim(m.name)) > 0 then
          perform public.finalize_publish(m.id);
        end if;
        v_memorials := v_memorials || jsonb_build_object('memorial_id', m.id, 'tier', v_tier);
      else
        insert into public.entitlements (order_line_id, tier, owner_id, status)
        values (l.id, v_tier, o.user_id, 'available');
        if l.memorial_id is not null then
          v_issues := v_issues || jsonb_build_object('line_id', l.id, 'issue', 'memorial_not_free');
          v_memorials := v_memorials || jsonb_build_object('memorial_id', l.memorial_id);
        end if;
      end if;
      if s.donation_per_memorial_cents > 0 then
        insert into public.donation_entries (order_line_id, amount_cents, shelter_id)
        values (l.id, least(s.donation_per_memorial_cents, l.total_cents), s.active_shelter_id);
      end if;

    elsif l.kind = 'upgrade' then
      update public.memorials set tier = 'portrait'
        where id = l.memorial_id and owner_id = o.user_id and tier = 'memorial';
      if found then
        update public.entitlements set tier = 'portrait'
          where memorial_id = l.memorial_id and status = 'applied';
        v_memorials := v_memorials || jsonb_build_object('memorial_id', l.memorial_id, 'tier', 'portrait');
      else
        -- Nadogradnja je plaćena, a spomen više nije na Memorijalu: treba ručni povrat.
        v_issues := v_issues || jsonb_build_object('line_id', l.id, 'issue', 'upgrade_not_applied');
      end if;

    elsif l.kind = 'gift' then
      v_tier := case l.product_key when 'memorial_portrait' then 'portrait' else 'memorial' end;
      insert into public.entitlements (order_line_id, tier, status)
      values (l.id, v_tier, 'available') returning id into v_ent;
      v_code := encode(extensions.gen_random_bytes(12), 'hex');
      insert into public.gifts (order_line_id, entitlement_id, code, buyer_name, recipient_name,
                                recipient_email, message, send_at)
      values (l.id, v_ent, v_code, l.meta ->> 'buyer_name', l.meta ->> 'recipient_name',
              l.meta ->> 'recipient_email', l.meta ->> 'message',
              coalesce((l.meta ->> 'send_at')::timestamptz, now()));
      v_gifts := v_gifts || jsonb_build_object(
        'code', v_code, 'tier', v_tier,
        'recipient_email', l.meta ->> 'recipient_email',
        'recipient_name', l.meta ->> 'recipient_name',
        'buyer_name', l.meta ->> 'buyer_name',
        'message', l.meta ->> 'message');
      if s.donation_per_memorial_cents > 0 then
        insert into public.donation_entries (order_line_id, amount_cents, shelter_id)
        values (l.id, least(s.donation_per_memorial_cents, l.total_cents), s.active_shelter_id);
      end if;

    elsif l.kind = 'gesture' then
      v_days := case l.product_key when 'gesture_7d' then 7 when 'gesture_30d' then 30 else 365 end;
      if l.memorial_id is not null then
        insert into public.gestures (memorial_id, order_line_id, kind, display_name, message, expires_at)
        values (l.memorial_id, l.id, l.meta ->> 'kind',
                coalesce(nullif(btrim(l.meta ->> 'display_name'), ''), 'Netko tko pamti'),
                nullif(btrim(l.meta ->> 'message'), ''),
                now() + make_interval(days => v_days));
        v_memorials := v_memorials || jsonb_build_object('memorial_id', l.memorial_id);
      else
        v_issues := v_issues || jsonb_build_object('line_id', l.id, 'issue', 'gesture_without_memorial');
      end if;
    end if;
  end loop;

  if o.promo_code_id is not null then
    update public.promo_codes set redeemed_count = redeemed_count + 1
      where id = o.promo_code_id returning * into pc;
    if pc.partner_id is not null then
      select * into pa from public.partners where id = pc.partner_id;
      insert into public.partner_commissions (partner_id, order_id, base_cents, commission_cents)
      values (pa.id, o.id, o.total_cents,
              case pa.commission_type
                when 'percent' then round(o.total_cents * pa.commission_value / 100.0)::integer
                else least(pa.commission_value, o.total_cents) end)
      on conflict (order_id) do nothing;
    end if;
  end if;

  return jsonb_build_object('status', 'fulfilled', 'user_id', o.user_id,
                            'gifts', v_gifts, 'memorials', v_memorials, 'issues', v_issues);
end $function$;

CREATE OR REPLACE FUNCTION public.refund_order(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  o public.orders;
  v_memorials jsonb;
  r record;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;
  -- Popis se uzima prije izmjena, dok su prava još vezana uz memorijale.
  v_memorials := public.order_memorials(o.id);
  if o.status = 'refunded' then
    return jsonb_build_object('status', 'already_refunded', 'memorials', v_memorials);
  end if;
  if o.status <> 'paid' then
    raise exception 'invalid_order_status' using errcode = 'P0001';
  end if;

  update public.orders set status = 'refunded', refunded_at = now() where id = o.id;

  for r in
    select e.id, e.memorial_id, e.status from public.entitlements e
    join public.order_lines l on l.id = e.order_line_id
    where l.order_id = o.id and e.status <> 'revoked'
  loop
    update public.entitlements set status = 'revoked' where id = r.id;
    if r.memorial_id is not null and r.status = 'applied' then
      update public.memorials set status = 'draft', tier = 'free', visibility = 'public'
        where id = r.memorial_id and status <> 'hidden';
      -- Skriveni spomen ostaje skriven (inače bi ga vlasnik mogao sam objaviti), ali kad ga admin
      -- vrati, ide u nacrt kao i svaki drugi spomen kojem je vraćen novac, a ne u javnost.
      update public.memorials set tier = 'free', visibility = 'public', unhide_to_draft = true
        where id = r.memorial_id and status = 'hidden';
    end if;
  end loop;

  -- Povrat nadogradnje na Portret vraća paket na Memorijal, osim ako Portret stoji na drugoj plaćenoj
  -- narudžbi: na drugoj nadogradnji istog spomena ili na paketu koji je odmah kupljen s Portretom.
  for r in
    select l.memorial_id from public.order_lines l
    where l.order_id = o.id and l.kind = 'upgrade' and l.memorial_id is not null
      and not exists (
        select 1 from public.order_lines l2 join public.orders o2 on o2.id = l2.order_id
        where l2.memorial_id = l.memorial_id and l2.kind = 'upgrade' and o2.status = 'paid'
      )
      and not exists (
        select 1 from public.entitlements e2 join public.order_lines l3 on l3.id = e2.order_line_id
        where e2.memorial_id = l.memorial_id and e2.status = 'applied' and l3.product_key = 'memorial_portrait'
      )
  loop
    update public.memorials set tier = 'memorial' where id = r.memorial_id and tier = 'portrait';
    update public.entitlements set tier = 'memorial'
      where memorial_id = r.memorial_id and status = 'applied';
  end loop;

  update public.gestures g set status = 'refunded'
    from public.order_lines l where l.id = g.order_line_id and l.order_id = o.id;
  update public.donation_entries d set status = 'reversed'
    from public.order_lines l where l.id = d.order_line_id and l.order_id = o.id;
  update public.partner_commissions set status = 'void' where order_id = o.id and status = 'accrued';

  return jsonb_build_object('status', 'refunded', 'memorials', v_memorials);
end $function$;

CREATE OR REPLACE FUNCTION public.admin_set_memorial_hidden(p_id uuid, p_hidden boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  update public.memorials
    set status = case when p_hidden then 'hidden' when unhide_to_draft then 'draft' else 'published' end,
        unhide_to_draft = p_hidden and unhide_to_draft
    where id = p_id and status in ('published', 'hidden');
end $function$;

CREATE OR REPLACE FUNCTION public.claim_drafts(p_token text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_hash text := encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  v_anon uuid;
  v_moved integer := 0;
begin
  if v_uid is null or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) then
    raise exception 'email_required' using errcode = 'P0001';
  end if;
  select c.anon_user_id into v_anon from public.draft_claims c
    where c.token_hash = v_hash and c.created_at > now() - interval '1 day';
  if not found then
    return 0;
  end if;
  delete from public.draft_claims where token_hash = v_hash;
  -- Prenosi se samo s računa koji je i dalje anoniman, i nikad na samoga sebe.
  if v_anon = v_uid or not exists (
    select 1 from auth.users u where u.id = v_anon and u.is_anonymous
  ) then
    return 0;
  end if;
  update public.memorials set owner_id = v_uid where owner_id = v_anon;
  get diagnostics v_moved = row_count;
  -- Pristanak na podsjetnike pripada osobi, pa ide s njom. Postojeći izbor na računu ima prednost.
  insert into public.reminder_prefs (memorial_id, user_id, birthday, adoption, anniversary)
    select r.memorial_id, v_uid, r.birthday, r.adoption, r.anniversary
      from public.reminder_prefs r where r.user_id = v_anon
    on conflict (memorial_id, user_id) do nothing;
  delete from public.reminder_prefs where user_id = v_anon;
  update public.memorial_photos set created_by = v_uid where created_by = v_anon;
  return v_moved;
end $function$;
