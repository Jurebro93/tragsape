-- Učitavanje više fotografija sprema samo redoslijed novih. Obrazac zna biti stariji od baze (drugi uređaj,
-- suradnik), pa bi spremanje cijelog popisa vratilo stari redoslijed onih koje su već bile na spomenu.
--
-- Uz p_at_end popisane fotografije idu na kraj, zadanim redom, a sve ostale zadržavaju svoj dosadašnji red.
-- Bez njega vrijedi isto što i dosad: popisane su prve, a ostale iza njih. Prava su ista kao prije.
drop function public.set_photo_order(uuid, uuid[]);

create function public.set_photo_order(p_memorial_id uuid, p_photo_ids uuid[], p_at_end boolean default false) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if not public.can_edit_memorial(p_memorial_id) then
    return false;
  end if;
  -- Isti redak zaključava i okidač pri upisu fotografije, pa dva istodobna spremanja ne miješaju redoslijed.
  perform 1 from public.memorials m where m.id = p_memorial_id for update;
  update public.memorial_photos p
    set sort_order = o.place
    from (
      select ph.id,
             (row_number() over (
               order by (listed.place is null) <> p_at_end, listed.place, ph.sort_order, ph.created_at, ph.id
             ) - 1)::integer as place
      from public.memorial_photos ph
      left join (
        select t.id, min(t.place) as place
        from unnest(p_photo_ids) with ordinality as t (id, place)
        group by t.id
      ) listed on listed.id = ph.id
      where ph.memorial_id = p_memorial_id
    ) o
    where p.id = o.id and p.sort_order <> o.place;
  return true;
end $$;

revoke execute on function public.set_photo_order(uuid, uuid[], boolean) from public, anon;
grant execute on function public.set_photo_order(uuid, uuid[], boolean) to authenticated, service_role;
