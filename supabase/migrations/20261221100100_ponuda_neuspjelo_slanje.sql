-- Ponuda Memorijala: razlikuje poslanu poruku od one čije slanje nije uspjelo (analiza 21. 12. 2026.).
-- Zapis i dalje nastaje prije slanja i čuva pravilo jedne poruke po vlasniku. Nakon slanja upisuje se
-- `delivered_at` ili `failed_at`; ponavlja se samo redak s `failed_at`, najviše nekoliko puta.
-- Redak bez ijedne oznake znači da je slanje prekinuto usred posla: ne ponavlja se, jer se ne zna
-- je li poruka otišla.

alter table public.upgrade_offers
  add column delivered_at timestamptz,
  add column failed_at timestamptz,
  add column attempts integer not null default 1 check (attempts >= 1);

comment on column public.upgrade_offers.delivered_at is 'Kad je servis za e-mail prihvatio poruku.';
comment on column public.upgrade_offers.failed_at is 'Zadnje neuspjelo slanje; samo takav redak se ponavlja.';
comment on column public.upgrade_offers.attempts is 'Broj pokušaja slanja, uključujući prvi.';

-- Za dosadašnje retke ne zna se ishod slanja. Vode se kao poslani, da nitko ne dobije drugu poruku.
update public.upgrade_offers set delivered_at = sent_at where delivered_at is null;
