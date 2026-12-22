-- Datum odlaska poznat samo po godini ili mjesecu sprema se kao prvi dan razdoblja, pa je „rođenje
-- 10. 5. 2020., odlazak 2020.” bilo odbijeno (nalaz pregleda koda 22. 12. 2026.). Rođenje se zato
-- uspoređuje sa zadnjim danom poznatog razdoblja. Uvjet je blaži od staroga, pa svi postojeći redci prolaze.
alter table public.memorials drop constraint memorials_dates_order;
alter table public.memorials add constraint memorials_dates_order check (
  birth_date is null
  or death_date is null
  or birth_date <= case death_precision
    when 'year' then make_date(extract(year from death_date)::integer, 12, 31)
    when 'month' then
      make_date(
        extract(year from death_date)::integer + extract(month from death_date)::integer / 12,
        extract(month from death_date)::integer % 12 + 1,
        1
      ) - 1
    else death_date
  end
);
