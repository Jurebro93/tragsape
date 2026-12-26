-- Stranica „Pokaži nam svog ljubimca” (odluka vlasnika 26. 12. 2026., docs/plan/pokazi-ljubimca.md).
--
-- 1. `pet_photos`: fotografije koje su nam poslane uz izričito dopuštenje, i odluka admina o svakoj.
-- 2. Privatan spremnik `pet-photos`, putanja {id}/{full|medium|thumb}.webp. Vidi ga samo admin.
-- 3. `withdraw_pet_photo`: povlačenje ključem iz e-maila.
-- 4. Brojač otvaranja za '/pokazi-ljubimca' i broj novih fotografija u `admin_attention`.
--
-- Migracija samo dodaje, pa smije na bazu prije novog koda, i smije se ponoviti.

-- ---------------------------------------------------------------------------------------------
-- 1. Poslane fotografije
-- ---------------------------------------------------------------------------------------------
create table if not exists public.pet_photos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  pet_name text not null check (char_length(btrim(pet_name)) between 1 and 30),
  species text not null check (species in ('pas', 'macka', 'kunic', 'ptica', 'drugo')),
  living boolean not null,
  sentence text check (char_length(btrim(sentence)) between 1 and 200),
  email text check (char_length(email) between 3 and 254 and email = lower(btrim(email))),
  consent_text text not null check (char_length(consent_text) between 1 and 1000),
  consented_at timestamptz not null default now(),
  storage_path text not null unique check (char_length(storage_path) between 1 and 200),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  status text not null default 'new' check (status in ('new', 'approved', 'rejected', 'posted', 'withdrawn')),
  decided_at timestamptz,
  post_url text check (char_length(post_url) <= 500
                       and post_url ~ '^https://(www\.facebook\.com|facebook\.com|www\.instagram\.com)/\S+$'),
  posted_at timestamptz,
  notified_at timestamptz,
  withdraw_token uuid not null unique default gen_random_uuid(),
  ip_hash text,
  deleted_files_at timestamptz,
  -- Rečenica i adresa smiju nestati samo povlačenjem.
  constraint pet_photos_contact check (status = 'withdrawn' or (sentence is not null and email is not null)),
  -- O svakoj odluci ostaje vrijeme; od njega teče rok za brisanje odbijene fotografije.
  constraint pet_photos_decided check (status in ('new', 'withdrawn') or decided_at is not null),
  -- Adresa objave stoji uz objavljenu fotografiju i uz povučenu koja je bila objavljena, inače nigdje.
  constraint pet_photos_post check (
    (post_url is null) = (posted_at is null)
    and (status = 'withdrawn' or (status = 'posted') = (post_url is not null))
  )
);

comment on table public.pet_photos is
  'Fotografije poslane za objavu na Facebooku i Instagramu. Povučenoj se brišu datoteke, rečenica i e-mail; ako je bila objavljena, e-mail ostaje kao zapis o dopuštenju. Redak neobjavljene briše se najkasnije 6 mjeseci nakon slanja.';
comment on column public.pet_photos.deleted_files_at is
  'Kad su datoteke obrisane. Povučena fotografija bez ovog vremena čeka dnevni posao, koji brisanje ponavlja.';

create index if not exists pet_photos_status_idx on public.pet_photos (status, created_at desc);

alter table public.pet_photos enable row level security;
revoke all on public.pet_photos from anon, authenticated;
grant all on public.pet_photos to service_role;

-- Admin čita i odlučuje kroz RLS, bez servisnog ključa. Ključ za povlačenje mu treba kad netko povlačenje
-- zatraži na info@; sažetak IP adrese mu ne treba.
grant select (id, created_at, pet_name, species, living, sentence, email, consent_text, consented_at, storage_path,
              width, height, status, decided_at, post_url, posted_at, notified_at, withdraw_token, deleted_files_at)
  on public.pet_photos to authenticated;
grant update (status, decided_at, post_url, posted_at) on public.pet_photos to authenticated;
drop policy if exists pet_photos_admin_select on public.pet_photos;
create policy pet_photos_admin_select on public.pet_photos
  for select to authenticated using (public.is_admin());
-- Povučena se više ne može odobriti ni objaviti, a povlačenje ide samo kroz `withdraw_pet_photo`.
drop policy if exists pet_photos_admin_update on public.pet_photos;
create policy pet_photos_admin_update on public.pet_photos
  for update to authenticated
  using (public.is_admin() and status <> 'withdrawn')
  with check (public.is_admin() and status <> 'withdrawn');

-- ---------------------------------------------------------------------------------------------
-- 2. Privatan spremnik: upisuje i briše samo poslužitelj, čita samo admin
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pet-photos', 'pet-photos', false, 10485760, array['image/webp'])
on conflict (id) do nothing;

drop policy if exists pet_photos_files_admin_select on storage.objects;
create policy pet_photos_files_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'pet-photos' and public.is_admin());

-- ---------------------------------------------------------------------------------------------
-- 3. Povlačenje
-- ---------------------------------------------------------------------------------------------
-- Jedna naredba, pa se ne može dogoditi da admin fotografiju objavi usred povlačenja. Ponovljeni poziv
-- vraća isti redak i ništa ne mijenja; nepoznat ključ ne vraća ništa. Datoteke briše poslužitelj.
-- Vrijeme odluke ostaje samo uz fotografiju koja je bila odobrena ili objavljena: admin ju je možda već stavio u
-- plan objava ili objavio, pa o takvom povlačenju stiže dojava.
create or replace function public.withdraw_pet_photo(p_token uuid)
returns table (id uuid, pet_name text, storage_path text, decided_at timestamptz, post_url text, deleted_files_at timestamptz)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
begin
  update public.pet_photos as p
    set status = 'withdrawn', sentence = null, ip_hash = null,
        email = case when p.post_url is null then null else p.email end,
        decided_at = case when p.status in ('approved', 'posted') then p.decided_at end
    where p.withdraw_token = p_token and p.status <> 'withdrawn';
  return query
    select p.id, p.pet_name, p.storage_path, p.decided_at, p.post_url, p.deleted_files_at
    from public.pet_photos p where p.withdraw_token = p_token;
end $$;

revoke execute on function public.withdraw_pet_photo(uuid) from public, anon, authenticated;
grant execute on function public.withdraw_pet_photo(uuid) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 4. Brojač i obavijesti admina
-- ---------------------------------------------------------------------------------------------
alter table public.page_views_daily drop constraint if exists page_views_daily_page_check;
alter table public.page_views_daily add constraint page_views_daily_page_check
  check (page in ('/', '/izradi', '/livada', '/cjenik', '/primjer', '/poklon', '/popust', '/pokazi-ljubimca',
                  '/vodic', '/imenik', '/spomen'));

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
    'petPhotos', (select count(*) from public.pet_photos p where p.status = 'new'),
    'dedicationsPending', (select count(*) from public.meadow_flowers f
                           where f.dedication_status = 'pending' and f.status = 'visible'),
    'articlesInReview', (select count(*) from public.articles a where a.status = 'in_review'),
    'newTrails', (select count(*) from public.meadow_flowers f
                  where f.status = 'visible' and coalesce(f.confirmed_at, f.created_at) >= now() - interval '3 days'),
    'newMemorials', (select count(*) from public.memorials m
                     where m.status = 'published' and m.published_at >= now() - interval '3 days')
  );
end $$;
