-- Velika livada, 22. 12. 2026.
--
-- 1) Jedan cvijet umjesto dva. Kad vlasnik traga objavi JAVNI spomen istog ljubimca, spomen ne dobiva
--    novi cvijet: njegov postojeći cvijet (boja, broj, posveta, mjesto) dobiva vezu na spomen.
--    Veže se samo na poslužitelju i samo kad je jednoznačno:
--      - adresa traga je potvrđena (email_confirmed_at) i jednaka POTVRĐENOJ adresi vlasnika spomena,
--      - ime ljubimca je isto bez obzira na velika i mala slova,
--      - takav cvijet je točno jedan i vlasnik nema drugi javni spomen istog imena.
--    Kad spomen prestane biti javan (povučen, „samo s poveznicom”, privatan, obrisan ili preimenovan),
--    cvijet se odveže: ostaje na livadi kakav je bio, bez veze i bez adrese spomena.
--    Postojeći dvojnici se ne spajaju: veza nastaje samo u trenutku kad bi spomen inače dobio novi cvijet.
--    Posjetiteljev cvijet prepoznaje se po upisanoj adresi (email is not null); cvijet koji je stvorio
--    spomen adrese nema i ponaša se kao dosad (prati ime i vrstu spomena, skriva se kad spomen nije javan).

create or replace function public.sync_memorial_flower() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_species text;
  v_name text;
  v_public boolean;
  v_found boolean;
  v_existing public.meadow_flowers%rowtype;
  v_owner_email text;
  v_candidates uuid[];
begin
  v_species := case new.species when 'pas' then 'pas' when 'macka' then 'macka' when 'kunic' then 'kunic' when 'ptica' then 'ptica' else 'drugo' end;
  v_name := left(btrim(coalesce(new.name, '')), 30);
  v_public := new.status = 'published' and new.visibility = 'public' and char_length(v_name) > 0;
  select * into v_existing from public.meadow_flowers where memorial_id = new.id for update;
  v_found := found;

  -- Posjetiteljev cvijet vezan uz ovaj spomen: veza vrijedi samo dok je spomen javan i ime isto.
  if v_found and v_existing.email is not null then
    if v_public and lower(btrim(v_existing.name)) = lower(v_name) then
      update public.meadow_flowers set memorial_slug = new.slug
        where id = v_existing.id and memorial_slug is distinct from new.slug;
      return new;
    end if;
    update public.meadow_flowers set memorial_id = null, memorial_slug = null where id = v_existing.id;
    v_found := false;
  end if;

  if v_public then
    if not v_found then
      select u.email into v_owner_email
        from auth.users u
        where u.id = new.owner_id and u.email is not null and u.email_confirmed_at is not null
          and coalesce(u.is_anonymous, false) = false;
      if v_owner_email is not null and not exists (
        select 1 from public.memorials m
        where m.owner_id = new.owner_id and m.id <> new.id and m.status = 'published' and m.visibility = 'public'
          and lower(left(btrim(m.name), 30)) = lower(v_name)
      ) then
        select array_agg(f.id) into v_candidates
          from public.meadow_flowers f
          where f.memorial_id is null and f.status = 'visible' and f.number is not null
            and f.email is not null and f.email_confirmed_at is not null
            and lower(f.email) = lower(v_owner_email)
            and lower(btrim(f.name)) = lower(v_name);
        if coalesce(array_length(v_candidates, 1), 0) = 1 then
          update public.meadow_flowers set memorial_id = new.id, memorial_slug = new.slug where id = v_candidates[1];
          return new;
        end if;
      end if;
      insert into public.meadow_flowers (name, species, petal, memorial_id, memorial_slug, zone_index, confirmed_at)
      values (v_name, v_species, 'terakota', new.id, new.slug, public.next_meadow_zone_index(v_species), now());
    else
      update public.meadow_flowers
        set status = 'visible',
            name = v_name,
            species = v_species,
            memorial_slug = new.slug,
            zone_index = case when public.meadow_zone(v_existing.species) = public.meadow_zone(v_species) then v_existing.zone_index
                              else public.next_meadow_zone_index(v_species) end
        where id = v_existing.id;
    end if;
  elsif v_found then
    update public.meadow_flowers set status = 'hidden' where id = v_existing.id;
  end if;
  return new;
end;
$$;
revoke all on function public.sync_memorial_flower() from public, anon, authenticated;

-- Brisanje spomena (i računa) kaskadno briše cvijet koji je stvorio spomen. Posjetiteljev cvijet se
-- prije toga odveže, da ostane na livadi.
create function public.unlink_memorial_flower() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.meadow_flowers set memorial_id = null, memorial_slug = null
    where memorial_id = old.id and email is not null;
  return old;
end;
$$;
revoke all on function public.unlink_memorial_flower() from public, anon, authenticated;

create trigger memorials_meadow_unlink
  before delete on public.memorials
  for each row execute function public.unlink_memorial_flower();

-- 2) Kartica cvijeta sa spomenom: naslovna fotografija, godine i broj svijeća. Samo za vidljiv cvijet
--    čiji je spomen objavljen i javan; za sve ostalo ne vraća ništa. Čita se tek kad se kartica otvori.
create function public.meadow_flower_card(p_number bigint)
returns table (slug text, cover_photo_id uuid, birth_date date, birth_precision text, death_date date, death_precision text, candle_count integer)
language sql stable security definer set search_path = '' as $$
  select m.slug, m.cover_photo_id, m.birth_date, m.birth_precision, m.death_date, m.death_precision, m.candle_count
  from public.meadow_flowers f
  join public.memorials m on m.id = f.memorial_id
  where f.number = p_number
    and f.status = 'visible'
    and m.status = 'published'
    and m.visibility = 'public'
$$;
revoke all on function public.meadow_flower_card(bigint) from public;
grant execute on function public.meadow_flower_card(bigint) to anon, authenticated, service_role;

-- 3) Dan kojeg se sjećaš. Nakon slanja traga posjetitelj može upisati dan i mjesec; godišnji podsjetnik
--    tada stiže taj dan, a ne na datum upisa. Stupci nisu dodijeljeni javnim ulogama.
--    day_key je zaseban ključ koji služi ISKLJUČIVO upisu tog dana, i to samo prvi dan nakon slanja traga:
--    preglednik ga dobije u odgovoru na slanje i drži samo u memoriji obrasca. Ne potvrđuje adresu,
--    ne odjavljuje podsjetnik i ne prepoznaje cvijet.
alter table public.meadow_flowers
  add column remember_month smallint,
  add column remember_day smallint,
  add column day_key text not null default encode(extensions.gen_random_bytes(16), 'hex');
alter table public.meadow_flowers
  add constraint meadow_flowers_remember_day check (
    (remember_month is null and remember_day is null)
    or (
      remember_month between 1 and 12
      and remember_day between 1 and (case when remember_month = 2 then 29 when remember_month in (4, 6, 9, 11) then 30 else 31 end)
    )
  );
create unique index meadow_flowers_day_key_idx on public.meadow_flowers (day_key);

create function public.set_meadow_remember_day(p_number bigint, p_key text, p_month integer, p_day integer, p_consent text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_month is null or p_day is null or p_month not between 1 and 12
     or p_day not between 1 and (case when p_month = 2 then 29 when p_month in (4, 6, 9, 11) then 30 else 31 end) then
    return false;
  end if;
  update public.meadow_flowers f
    set remember_month = p_month,
        remember_day = p_day,
        consent_text = case
          when coalesce(p_consent, '') = '' or position(p_consent in coalesce(f.consent_text, '')) > 0 then f.consent_text
          else left(coalesce(f.consent_text, '') || ' ' || p_consent, 1000)
        end
    where f.number = p_number
      and f.day_key = p_key
      and f.status = 'visible'
      and f.memorial_id is null
      and f.anniversary_opt_in
      and f.created_at > now() - interval '1 day'
    returning f.id into v_id;
  return v_id is not null;
end;
$$;
revoke all on function public.set_meadow_remember_day(bigint, text, integer, integer, text) from public, anon, authenticated;
grant execute on function public.set_meadow_remember_day(bigint, text, integer, integer, text) to service_role;

-- 4) Filtar pasmina na Livadi: ista pasmina pisana na više načina prikazuje se kao jedna. Aplikacija
--    spoji zapise pri prikazu i ovdje pošalje sve zapise jedne skupine; podaci spomena se ne mijenjaju.
--    Kao i ostali javni popisi: samo objavljeni javni spomeni.
create function public.livada_by_breeds(p_breeds text[], p_species text default null, p_offset integer default 0, p_limit integer default 25)
returns table (
  id uuid, slug text, name text, species text, breed text, cover_photo_id uuid,
  birth_date date, birth_precision text, death_date date, death_precision text, candle_count integer
)
language sql stable security definer set search_path = '' as $$
  select m.id, m.slug, m.name, m.species, m.breed, m.cover_photo_id,
         m.birth_date, m.birth_precision, m.death_date, m.death_precision, m.candle_count
  from public.memorials m
  where m.status = 'published'
    and m.visibility = 'public'
    and m.breed is not null
    and lower(btrim(m.breed)) = any (p_breeds)
    and (p_species is null or m.species = p_species)
  order by m.published_at desc nulls last, m.id
  offset greatest(coalesce(p_offset, 0), 0)
  limit least(greatest(coalesce(p_limit, 25), 1), 50)
$$;
revoke all on function public.livada_by_breeds(text[], text, integer, integer) from public;
grant execute on function public.livada_by_breeds(text[], text, integer, integer) to anon, authenticated, service_role;
