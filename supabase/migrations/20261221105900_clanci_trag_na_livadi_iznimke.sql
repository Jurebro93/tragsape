-- Iznimke za sekciju „Cvijet s imenom ljubimca" (dopuna migracije 20261221105000).
--
-- Sekcija je dodijeljena po temi, a u temama tugovanje i nakon smrti stoje i članci u kojima
-- ljubimac nije umro ili nije čitateljev: vlasnik koji još traži nestalog ljubimca i prolaznik
-- koji je našao tuđu životinju na cesti. Njima se poziv na cvijet na Livadi uklanja.
--
-- Isti popis je u `NO_MEMORIAL_SLUGS` (src/lib/content/useful.ts), koji tim člancima iz bloka
-- „Korisno uz ovaj članak" miče Livadu, spomen, posvetu i sućut. Dodjela ostaje urediva u adminu.

delete from public.article_cta c
using public.articles a
where a.id = c.article_id
  and c.cta_key = 'trag-na-livadi'
  and c.slot = 'middle'
  and a.slug in (
    'kad-ljubimac-nestane-i-ne-vrati-se-kako',
    'nasao-si-mrtvu-zivotinju-na-cesti-koga-zvati'
  );
