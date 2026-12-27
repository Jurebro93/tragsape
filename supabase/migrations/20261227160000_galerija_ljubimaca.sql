-- Galerija ljubimaca na /pokazi-ljubimca (odluka vlasnika 27. 12. 2026., docs/plan/galerija-ljubimaca.md).
--
-- 1. `pet_photos`: javni broj, stanje u galeriji, zasebno dopuštenje za stranicu i za društvene mreže.
-- 2. Reakcije, komentari i prijave.
-- 3. Javno čitanje: samo kroz funkcije koje vraćaju samo javne stupce.
-- 4. Upisi poslužitelja (objava, reakcija, komentar, prijava, skrivanje komentara, povlačenje).
-- 5. Odluke admina.
-- 6. Brojač otvaranja za '/pokazi-ljubimca/objavi' i `admin_attention`.
--
-- Migracija samo dodaje, pa smije na bazu prije novog koda, i smije se ponoviti. Dosadašnje fotografije imaju
-- dopuštenje samo za društvene mreže: ostaju `gallery_status = 'none'` dok ih njihov vlasnik sam ne objavi.

-- ---------------------------------------------------------------------------------------------
-- 1. Fotografije
-- ---------------------------------------------------------------------------------------------
alter table public.pet_photos
  add column if not exists gallery_no integer generated always as identity,
  add column if not exists gallery_status text not null default 'none',
  add column if not exists gallery_at timestamptz,
  add column if not exists gallery_consent_text text,
  add column if not exists gallery_consented_at timestamptz,
  add column if not exists gallery_invited_at timestamptz,
  add column if not exists gallery_reviewed_at timestamptz,
  add column if not exists social boolean not null default true;

create unique index if not exists pet_photos_gallery_no_key on public.pet_photos (gallery_no);
create index if not exists pet_photos_gallery_idx on public.pet_photos (gallery_at desc, gallery_no desc)
  where gallery_status = 'visible';

alter table public.pet_photos drop constraint if exists pet_photos_gallery;
alter table public.pet_photos add constraint pet_photos_gallery check (
  gallery_status in ('none', 'visible', 'hidden')
  and (gallery_consent_text is null) = (gallery_consented_at is null)
  and (gallery_consent_text is null or char_length(gallery_consent_text) between 1 and 1000)
  -- Bez dopuštenja za stranicu nema ni prikaza ni skrivanja, ni kad to pokuša admin.
  and (gallery_status = 'none' or gallery_consent_text is not null)
  and (gallery_status <> 'visible' or gallery_at is not null)
  and (status <> 'withdrawn' or gallery_status = 'none')
);
-- Na društvene mreže ide samo fotografija čiji je vlasnik to zasebno dopustio.
alter table public.pet_photos drop constraint if exists pet_photos_social;
alter table public.pet_photos add constraint pet_photos_social check (social or status not in ('approved', 'posted'));

comment on column public.pet_photos.gallery_no is 'Javni broj; ujedno adresa /pokazi-ljubimca/{broj}.';
comment on column public.pet_photos.gallery_status is
  'none: nije u galeriji. visible: vide je svi. hidden: sakrivena; bez gallery_reviewed_at čeka admina (prijave ili dnevna granica).';
comment on column public.pet_photos.gallery_at is 'Kad je prvi put prikazana u galeriji; po tome je i redoslijed.';
comment on column public.pet_photos.gallery_invited_at is
  'Kad je vlasniku fotografije poslane prije galerije otišao poziv da je sam objavi; šalje se jednom.';
comment on column public.pet_photos.social is
  'Dopuštenje za Facebook, Instagram i oglas. Fotografije poslane prije galerije imaju ga sve, pa je zadano true.';

grant select (gallery_no, gallery_status, gallery_at, gallery_consent_text, gallery_consented_at, gallery_invited_at,
              gallery_reviewed_at, social)
  on public.pet_photos to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Reakcije, komentari i prijave
-- ---------------------------------------------------------------------------------------------
create table if not exists public.pet_photo_reactions (
  photo_id uuid not null references public.pet_photos (id) on delete cascade,
  kind text not null check (kind in ('srce', 'sapa', 'zagrljaj')),
  day date not null default (now() at time zone 'Europe/Zagreb')::date,
  visitor_hash text not null check (char_length(visitor_hash) between 1 and 100),
  primary key (photo_id, kind, day, visitor_hash)
);
comment on table public.pet_photo_reactions is
  'Reakcije na fotografije u galeriji: jedna po posjetitelju, vrsti i danu. Posjetitelj je sažetak koji vrijedi samo taj dan.';

create table if not exists public.pet_photo_comments (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.pet_photos (id) on delete cascade,
  created_at timestamptz not null default now(),
  author text not null check (char_length(btrim(author)) between 1 and 30),
  body text not null check (char_length(btrim(body)) between 1 and 500),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  owner_hidden_at timestamptz,
  reviewed_at timestamptz,
  constraint pet_photo_comments_owner check (owner_hidden_at is null or status = 'hidden')
);
comment on table public.pet_photo_comments is 'Komentari u galeriji. O posjetitelju se sprema samo ime koje je upisao.';
comment on column public.pet_photo_comments.owner_hidden_at is
  'Komentar je sakrio vlasnik fotografije; admin ga ne može vratiti, samo obrisati.';
create index if not exists pet_photo_comments_photo_idx on public.pet_photo_comments (photo_id, created_at);

create table if not exists public.pet_photo_reports (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.pet_photos (id) on delete cascade,
  comment_id uuid references public.pet_photo_comments (id) on delete cascade,
  created_at timestamptz not null default now(),
  reason text not null check (reason in ('neprimjereno', 'tudja', 'dijete', 'drugo')),
  visitor_hash text not null check (char_length(visitor_hash) between 1 and 100),
  closed_at timestamptz
);
comment on table public.pet_photo_reports is
  'Prijave fotografije (comment_id je null) ili komentara. Otvorena prijava čeka admina; njegova odluka je zatvara.';
-- Isti posjetitelj isti sadržaj prijavi najviše jednom dnevno. Sutra je njegov sažetak drugi, pa se za skrivanje broje
-- samo prijave istog dana (`report_pet_photo`); inače bi ga jedan čovjek sakrio u tri dana.
create unique index if not exists pet_photo_reports_visitor_key
  on public.pet_photo_reports (photo_id, coalesce(comment_id, photo_id), visitor_hash);
create index if not exists pet_photo_reports_comment_idx on public.pet_photo_reports (comment_id);

alter table public.pet_photo_reactions enable row level security;
alter table public.pet_photo_comments enable row level security;
alter table public.pet_photo_reports enable row level security;
revoke all on public.pet_photo_reactions, public.pet_photo_comments, public.pet_photo_reports from anon, authenticated;
grant all on public.pet_photo_reactions, public.pet_photo_comments, public.pet_photo_reports to service_role;

-- Admin čita kroz RLS i smije obrisati komentar; sažetak posjetitelja mu ne treba.
grant select (photo_id, kind, day) on public.pet_photo_reactions to authenticated;
grant select on public.pet_photo_comments to authenticated;
grant delete on public.pet_photo_comments to authenticated;
grant select (id, photo_id, comment_id, created_at, reason, closed_at) on public.pet_photo_reports to authenticated;
drop policy if exists pet_photo_reactions_admin_select on public.pet_photo_reactions;
create policy pet_photo_reactions_admin_select on public.pet_photo_reactions for select to authenticated using (public.is_admin());
drop policy if exists pet_photo_comments_admin_select on public.pet_photo_comments;
create policy pet_photo_comments_admin_select on public.pet_photo_comments for select to authenticated using (public.is_admin());
drop policy if exists pet_photo_comments_admin_delete on public.pet_photo_comments;
create policy pet_photo_comments_admin_delete on public.pet_photo_comments for delete to authenticated using (public.is_admin());
drop policy if exists pet_photo_reports_admin_select on public.pet_photo_reports;
create policy pet_photo_reports_admin_select on public.pet_photo_reports for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------------------------
-- 3. Javno čitanje
-- ---------------------------------------------------------------------------------------------
-- Nikako kroz RLS politiku na `pet_photos`: uloga `authenticated` ima zbog admina pravo na stupac `email`, pa bi
-- svaka politika čitanja otkrila adrese svakom prijavljenom, i anonimnom, korisniku.
create or replace function public.pet_gallery(p_before integer default null, p_limit integer default 24)
returns table (gallery_no integer, pet_name text, species text, living boolean, sentence text, width integer, height integer,
               gallery_at timestamptz, srce integer, sapa integer, zagrljaj integer, comments integer)
language sql stable security definer set search_path = '' as $$
  select p.gallery_no, p.pet_name, p.species, p.living, p.sentence, p.width, p.height, p.gallery_at,
         r.srce, r.sapa, r.zagrljaj, c.comments
  from public.pet_photos p
  cross join lateral (
    select (count(*) filter (where x.kind = 'srce'))::integer as srce,
           (count(*) filter (where x.kind = 'sapa'))::integer as sapa,
           (count(*) filter (where x.kind = 'zagrljaj'))::integer as zagrljaj
    from public.pet_photo_reactions x where x.photo_id = p.id
  ) r
  cross join lateral (
    select count(*)::integer as comments
    from public.pet_photo_comments k where k.photo_id = p.id and k.status = 'visible'
  ) c
  where p.gallery_status = 'visible'
    -- Vrijeme objave ostaje i uz povučenu fotografiju, pa popis ide dalje i kad je zadnja prikazana u međuvremenu nestala.
    and (p_before is null or (p.gallery_at, p.gallery_no) <
         (select b.gallery_at, b.gallery_no from public.pet_photos b where b.gallery_no = p_before))
  order by p.gallery_at desc, p.gallery_no desc
  limit least(greatest(coalesce(p_limit, 24), 1), 60)
$$;

create or replace function public.pet_gallery_photo(p_no integer)
returns table (gallery_no integer, pet_name text, species text, living boolean, sentence text, width integer, height integer,
               gallery_at timestamptz, srce integer, sapa integer, zagrljaj integer, comments integer)
language sql stable security definer set search_path = '' as $$
  select p.gallery_no, p.pet_name, p.species, p.living, p.sentence, p.width, p.height, p.gallery_at,
         (select count(*)::integer from public.pet_photo_reactions r where r.photo_id = p.id and r.kind = 'srce'),
         (select count(*)::integer from public.pet_photo_reactions r where r.photo_id = p.id and r.kind = 'sapa'),
         (select count(*)::integer from public.pet_photo_reactions r where r.photo_id = p.id and r.kind = 'zagrljaj'),
         (select count(*)::integer from public.pet_photo_comments k where k.photo_id = p.id and k.status = 'visible')
  from public.pet_photos p
  where p.gallery_no = p_no and p.gallery_status = 'visible'
$$;

-- Najviše 500 najnovijih, poredani od najstarijeg, kako se razgovor čita.
create or replace function public.pet_gallery_comments(p_no integer)
returns table (id uuid, author text, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.author, c.body, c.created_at
  from (
    select k.id, k.author, k.body, k.created_at
    from public.pet_photo_comments k
    join public.pet_photos p on p.id = k.photo_id
    where p.gallery_no = p_no and p.gallery_status = 'visible' and k.status = 'visible'
    order by k.created_at desc, k.id desc
    limit 500
  ) c
  order by c.created_at, c.id
$$;

revoke execute on function public.pet_gallery(integer, integer) from public;
revoke execute on function public.pet_gallery_photo(integer) from public;
revoke execute on function public.pet_gallery_comments(integer) from public;
grant execute on function public.pet_gallery(integer, integer) to anon, authenticated, service_role;
grant execute on function public.pet_gallery_photo(integer) to anon, authenticated, service_role;
grant execute on function public.pet_gallery_comments(integer) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- 4. Upisi poslužitelja (samo servisni ključ)
-- ---------------------------------------------------------------------------------------------
-- Objava u galeriji ključem vlasnika fotografije: nova fotografija kad su datoteke spremljene, starija kad njezin
-- vlasnik to sam zatraži. Vidljiva je odmah, osim preko dnevne granice, uz `p_hold` (tekst koji treba pogledati) i kad
-- ju je admin već odbio; tada je sakrivena i čeka admina. Ponovljeni poziv vraća stanje i ništa ne mijenja.
create or replace function public.publish_pet_photo(p_token uuid, p_consent text, p_daily_max integer, p_hold boolean default false)
returns table (id uuid, gallery_no integer, gallery_status text)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  day_start timestamptz := date_trunc('day', now() at time zone 'Europe/Zagreb') at time zone 'Europe/Zagreb';
  has_room boolean;
begin
  -- Istodobna slanja idu jedno po jedno, da dnevna granica vrijedi točno.
  perform pg_advisory_xact_lock(hashtextextended('pet-gallery', 0));
  select count(*) < p_daily_max into has_room from public.pet_photos p where p.gallery_at >= day_start;
  update public.pet_photos p
    set gallery_consent_text = coalesce(p.gallery_consent_text, p_consent),
        gallery_consented_at = coalesce(p.gallery_consented_at, now()),
        gallery_status = case when has_room and not p_hold and p.status <> 'rejected' then 'visible' else 'hidden' end,
        gallery_at = case when has_room and not p_hold and p.status <> 'rejected' then now() end
    where p.withdraw_token = p_token and p.status <> 'withdrawn' and p.gallery_status = 'none';
  return query
    select p.id, p.gallery_no, p.gallery_status from public.pet_photos p
    where p.withdraw_token = p_token and p.status <> 'withdrawn';
end $$;

-- Reakcija današnjeg posjetitelja; vraća nove zbrojeve, ili ništa ako fotografija nije vidljiva. Redak fotografije se
-- zaključa, da upis usred povlačenja ne ostane iza njega (isto i kod komentara i prijave).
create or replace function public.set_pet_photo_reaction(p_no integer, p_kind text, p_visitor text, p_on boolean)
returns table (srce integer, sapa integer, zagrljaj integer)
language plpgsql set search_path = '' as $$
declare
  photo uuid;
begin
  select p.id into photo from public.pet_photos p where p.gallery_no = p_no and p.gallery_status = 'visible' for share;
  if photo is null then
    return;
  end if;
  if p_on then
    insert into public.pet_photo_reactions (photo_id, kind, visitor_hash) values (photo, p_kind, p_visitor) on conflict do nothing;
  else
    delete from public.pet_photo_reactions r
      where r.photo_id = photo and r.kind = p_kind and r.visitor_hash = p_visitor
        and r.day = (now() at time zone 'Europe/Zagreb')::date;
  end if;
  return query
    select (count(*) filter (where r.kind = 'srce'))::integer, (count(*) filter (where r.kind = 'sapa'))::integer,
           (count(*) filter (where r.kind = 'zagrljaj'))::integer
    from public.pet_photo_reactions r where r.photo_id = photo;
end $$;

create or replace function public.add_pet_photo_comment(p_no integer, p_author text, p_body text)
returns table (id uuid, created_at timestamptz)
language sql set search_path = '' as $$
  insert into public.pet_photo_comments (photo_id, author, body)
  select p.id, p_author, p_body from public.pet_photos p
    where p.gallery_no = p_no and p.gallery_status = 'visible' for share
  returning id, created_at
$$;

-- Prijava fotografije ili komentara. Bez retka: sadržaj nije vidljiv. `first_report` je oznaka prijave samo kad je jedina
-- otvorena, jer dojava ide za prvu. Na `p_hide_at` otvorenih prijava istog dana sadržaj se sakrije, osim onog dana kad
-- ga je admin pregledao i potvrdio.
create or replace function public.report_pet_photo(p_no integer, p_reason text, p_visitor text, p_hide_at integer, p_comment uuid default null)
returns table (first_report uuid, hidden boolean)
language plpgsql set search_path = '' as $$
declare
  photo uuid;
  reviewed timestamptz;
  report uuid;
  open_reports integer;
  todays_reports integer;
  hide boolean;
begin
  select p.id, p.gallery_reviewed_at into photo, reviewed from public.pet_photos p
    where p.gallery_no = p_no and p.gallery_status = 'visible' for update;
  if photo is null then
    return;
  end if;
  if p_comment is not null then
    select c.reviewed_at into reviewed from public.pet_photo_comments c
      where c.id = p_comment and c.photo_id = photo and c.status = 'visible' for update;
    if not found then
      return;
    end if;
  end if;
  insert into public.pet_photo_reports (photo_id, comment_id, reason, visitor_hash)
    values (photo, p_comment, p_reason, p_visitor) on conflict do nothing
    returning id into report;
  select count(*),
         count(*) filter (where (r.created_at at time zone 'Europe/Zagreb')::date = (now() at time zone 'Europe/Zagreb')::date)
    into open_reports, todays_reports from public.pet_photo_reports r
    where r.photo_id = photo and r.comment_id is not distinct from p_comment and r.closed_at is null;
  hide := todays_reports >= p_hide_at
    and (reviewed is null or (reviewed at time zone 'Europe/Zagreb')::date < (now() at time zone 'Europe/Zagreb')::date);
  if hide and p_comment is null then
    update public.pet_photos p set gallery_status = 'hidden' where p.id = photo;
  elsif hide then
    update public.pet_photo_comments c set status = 'hidden' where c.id = p_comment;
  end if;
  return query select case when open_reports = 1 then report end, hide;
end $$;

-- Vlasnik fotografije skriva komentar ispod nje. Time su riješene i prijave tog komentara.
create or replace function public.hide_own_pet_comment(p_token uuid, p_comment uuid)
returns boolean
language plpgsql set search_path = '' as $$
begin
  update public.pet_photo_comments c set status = 'hidden', owner_hidden_at = now()
    from public.pet_photos p
    where c.id = p_comment and c.owner_hidden_at is null and p.id = c.photo_id and p.withdraw_token = p_token;
  if not found then
    return false;
  end if;
  update public.pet_photo_reports r set closed_at = now() where r.comment_id = p_comment and r.closed_at is null;
  return true;
end $$;

-- Povlačenje kao i dosad (20261226100000), a uz to fotografija odmah nestaje iz galerije sa svime ispod nje.
create or replace function public.withdraw_pet_photo(p_token uuid)
returns table (id uuid, pet_name text, storage_path text, decided_at timestamptz, post_url text, deleted_files_at timestamptz)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
begin
  update public.pet_photos as p
    set status = 'withdrawn', gallery_status = 'none', sentence = null, ip_hash = null,
        email = case when p.post_url is null then null else p.email end,
        decided_at = case when p.status in ('approved', 'posted') then p.decided_at end
    where p.withdraw_token = p_token and p.status <> 'withdrawn';
  delete from public.pet_photo_reports r using public.pet_photos p where p.withdraw_token = p_token and r.photo_id = p.id;
  delete from public.pet_photo_comments c using public.pet_photos p where p.withdraw_token = p_token and c.photo_id = p.id;
  delete from public.pet_photo_reactions r using public.pet_photos p where p.withdraw_token = p_token and r.photo_id = p.id;
  return query
    select p.id, p.pet_name, p.storage_path, p.decided_at, p.post_url, p.deleted_files_at
    from public.pet_photos p where p.withdraw_token = p_token;
end $$;

revoke execute on function public.publish_pet_photo(uuid, text, integer, boolean) from public, anon, authenticated;
revoke execute on function public.set_pet_photo_reaction(integer, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.add_pet_photo_comment(integer, text, text) from public, anon, authenticated;
revoke execute on function public.report_pet_photo(integer, text, text, integer, uuid) from public, anon, authenticated;
revoke execute on function public.hide_own_pet_comment(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.withdraw_pet_photo(uuid) from public, anon, authenticated;
grant execute on function public.publish_pet_photo(uuid, text, integer, boolean) to service_role;
grant execute on function public.set_pet_photo_reaction(integer, text, text, boolean) to service_role;
grant execute on function public.add_pet_photo_comment(integer, text, text) to service_role;
grant execute on function public.report_pet_photo(integer, text, text, integer, uuid) to service_role;
grant execute on function public.hide_own_pet_comment(uuid, uuid) to service_role;
grant execute on function public.withdraw_pet_photo(uuid) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 5. Odluke admina
-- ---------------------------------------------------------------------------------------------
-- `visible` znači „u redu je” ili „vrati”, `hidden` „sakrij”. Svaka odluka zatvara prijave te fotografije. False:
-- fotografija nije u galeriji (nema dopuštenja, povučena je ili obrisana), pa se ne može ni prikazati.
create or replace function public.admin_set_pet_gallery(p_id uuid, p_status text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if p_status is null or p_status not in ('visible', 'hidden') then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  update public.pet_photos p
    set gallery_status = p_status, gallery_reviewed_at = now(),
        gallery_at = case when p_status = 'visible' then coalesce(p.gallery_at, now()) else p.gallery_at end
    where p.id = p_id and p.gallery_status <> 'none';
  if not found then
    return false;
  end if;
  update public.pet_photo_reports r set closed_at = now()
    where r.photo_id = p_id and r.comment_id is null and r.closed_at is null;
  return true;
end $$;

-- Isto za komentar. False: komentara više nema, ili ga je sakrio vlasnik fotografije.
create or replace function public.admin_set_pet_comment(p_id uuid, p_status text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if p_status is null or p_status not in ('visible', 'hidden') then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  update public.pet_photo_comments c set status = p_status, reviewed_at = now()
    where c.id = p_id and c.owner_hidden_at is null;
  if not found then
    return false;
  end if;
  update public.pet_photo_reports r set closed_at = now() where r.comment_id = p_id and r.closed_at is null;
  return true;
end $$;

revoke execute on function public.admin_set_pet_gallery(uuid, text) from public, anon;
revoke execute on function public.admin_set_pet_comment(uuid, text) from public, anon;
grant execute on function public.admin_set_pet_gallery(uuid, text) to authenticated;
grant execute on function public.admin_set_pet_comment(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Brojač i obavijesti admina
-- ---------------------------------------------------------------------------------------------
alter table public.page_views_daily drop constraint if exists page_views_daily_page_check;
alter table public.page_views_daily add constraint page_views_daily_page_check
  check (page in ('/', '/izradi', '/livada', '/cjenik', '/primjer', '/poklon', '/popust', '/pokazi-ljubimca',
                  '/pokazi-ljubimca/objavi', '/vodic', '/imenik', '/spomen'));

create or replace function public.admin_attention()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'stripeErrors', (select count(*) from public.stripe_events e where e.error is not null and e.resolved_at is null),
    'reports', (select count(*) from public.reports r where r.status = 'open'),
    'corrections', (select count(*) from public.correction_reports c where c.status = 'new'),
    'questions', (select count(*) from public.topic_requests q where q.status = 'new'),
    -- Fotografije koje čekaju admina, svaka jednom: poslane prije galerije bez odluke, sakrivene bez pregleda, i one
    -- s otvorenom prijavom fotografije ili komentara. Vidljiva bez prijave ne čeka ništa.
    'petPhotos', (select count(*) from public.pet_photos p
                  where (p.status = 'new' and p.gallery_consent_text is null)
                     or (p.gallery_status = 'hidden' and p.gallery_reviewed_at is null)
                     or exists (select 1 from public.pet_photo_reports r where r.photo_id = p.id and r.closed_at is null)),
    'dedicationsPending', (select count(*) from public.meadow_flowers f
                           where f.dedication_status = 'pending' and f.status = 'visible'),
    'articlesInReview', (select count(*) from public.articles a where a.status = 'in_review'),
    'newTrails', (select count(*) from public.meadow_flowers f
                  where f.status = 'visible' and coalesce(f.confirmed_at, f.created_at) >= now() - interval '3 days'),
    'newMemorials', (select count(*) from public.memorials m
                     where m.status = 'published' and m.published_at >= now() - interval '3 days')
  );
end $$;
