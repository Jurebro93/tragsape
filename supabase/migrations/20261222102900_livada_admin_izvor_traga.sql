-- Velika livada, admin: čiji je cvijet.
--
-- Otkad se posjetiteljev trag može vezati uz javni spomen (20261222102000), veza na spomen više ne
-- govori tko je cvijet stvorio. Moderacija mora i dalje moći sakriti SVAKI posjetiteljev trag, i vezani.
-- Posjetiteljev cvijet prepoznaje se po upisanoj adresi (email is not null); adresa sama nije dodijeljena
-- ulozi authenticated i ne izlazi iz baze: funkcija vraća samo oznake onih traženih cvjetova koji su
-- posjetiteljevi, i samo adminu.
create function public.admin_meadow_visitor_flowers(p_ids uuid[])
returns setof uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'samo admin' using errcode = '42501';
  end if;
  return query
    select f.id from public.meadow_flowers f
    where f.id = any (p_ids) and f.email is not null;
end;
$$;
revoke all on function public.admin_meadow_visitor_flowers(uuid[]) from public, anon;
grant execute on function public.admin_meadow_visitor_flowers(uuid[]) to authenticated;
