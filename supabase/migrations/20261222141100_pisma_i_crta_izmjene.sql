-- Pismo se nije smjelo moći premjestiti na tuđi spomen, a uklonjeni suradnik nije smio moći objaviti
-- svoje staro pismo (nalaz pregleda koda 22. 12. 2026.). Aplikacija to ne nudi; ovo zatvara izravan put.

-- `using` ostaje na autoru, a `with check` traži i pravo uređivanja spomena. Brisanje vlastitog pisma
-- ima svoju politiku, pa ga uklonjeni suradnik i dalje može obrisati.
drop policy letters_update on public.letters;
create policy letters_update on public.letters for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()) and public.can_edit_memorial(memorial_id));

-- Mijenja se samo sadržaj; spomen, autor i oznaka zapisa ostaju kakvi su upisani.
revoke update on public.letters from authenticated;
grant update (written_on, title, body, visibility) on public.letters to authenticated;

revoke update on public.timeline_events from authenticated;
grant update (event_date, date_precision, title, body, photo_id, sort_order) on public.timeline_events to authenticated;
