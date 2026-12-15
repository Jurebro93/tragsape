-- Zauzeće prostora za datoteke (odluka vlasnika 15. 12. 2026.): admin na Stanju sustava vidi koliko je
-- prostora zauzeto, da na vrijeme prijeđe na veći plan. Vraća samo zbroj i broj datoteka, bez imena.
create or replace function public.admin_storage_usage()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'bytes', coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o), 0),
    'files', (select count(*) from storage.objects o)
  );
end
$$;

revoke execute on function public.admin_storage_usage() from public, anon;
grant execute on function public.admin_storage_usage() to authenticated, service_role;
