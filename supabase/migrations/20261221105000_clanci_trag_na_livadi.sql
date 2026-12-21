-- Prodajna sekcija prema Velikoj livadi u člancima o gubitku.
--
-- Do sada nijedan članak nije vodio na Livadu, a sve sekcije stajale su na kraju teksta. Ovdje se
-- dodaje jedna sekcija i postavlja na mjesto „sredina teksta" u člancima tema nakon smrti,
-- tugovanje i prigodni datumi, i to samo ondje gdje je to mjesto prazno. Članci o zdravlju,
-- prehrani i kraju života je ne dobivaju: čita ih vlasnik živog ljubimca.
--
-- Sve ostaje uredivo u adminu (Prodajne sekcije): tekst, odredište i dodjela po članku.

insert into public.cta_blocks (key, heading, body, button_label, target, variant) values
  ('trag-na-livadi', 'Cvijet s imenom ljubimca',
   'Na Velikoj livadi svaki ljubimac ima svoj cvijet. Ostaviti ga je besplatno, i ostaje.',
   'Ostavi trag na livadi', '/livada', 'mint')
on conflict (key) do nothing;

insert into public.article_cta (article_id, slot, cta_key)
select a.id, 'middle', 'trag-na-livadi'
from public.articles a
where a.cluster in ('nakon-smrti', 'tugovanje', 'prigodni-datumi')
  and not exists (
    select 1 from public.article_cta c where c.article_id = a.id and c.slot = 'middle'
  )
on conflict (article_id, slot) do nothing;
