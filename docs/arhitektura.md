# Trag šape — arhitektura, model podataka i redoslijed izrade

**Status:** v0.3 od 25. 11. 2026. Vlasnik je odabrao smjer B („Sunčano jutro”). Izgrađene su cjeline 1–5 i 7 te veći dio cjeline 8; cjelina 6 (Portret) nije. Stanje po cjelinama, što nije provjereno i gdje se izgrađeno razlikuje od ovog plana je u [`docs/stanje.md`](stanje.md).
Vizualni smjerovi su na platnu: https://claude.ai/artifact/ST62Bbt8Uk5U9Ea7y13Zsk

**Nazivi (odluka vlasnika 25. 12. 2026.).** U sučelju se piše „cvijet”, „Livada sjećanja”, „besplatni spomen” i plaćeni „Memorijal”; livada je samo za ljubimce kojih više nema. Riječ „trag” ostaje u imenu Trag šape, sloganu, adresama (`/livada/trag/…`, `#trag`), događajima mjerenja, tablicama i kodu. „Spomen-stranica” nije ime proizvoda, nego opis za nekoga tko spomen još ne poznaje (naslov i opis za tražilice, slika za dijeljenje, poklon, pozivnica); drugdje piše „spomen”. U ovom dokumentu „memorijal” malim slovom znači spomen općenito, kao tablica `memorials`.

## 1. Stog

Preporučeni stog (Next.js + Supabase + Stripe Checkout) je dobar izbor i ne vidim razlog za drugo.

| Sloj | Izbor | Zašto |
|---|---|---|
| Aplikacija | Next.js (App Router), TypeScript, React Server Components | SSR za SEO, OG slike i kartice na poslužitelju, članci bez deploya |
| Stil | Tailwind CSS + CSS varijable (tokeni) | teme memorijala su skupovi tokena, bez dupliciranja komponenti |
| Baza, auth, pohrana | Supabase (Postgres, regija EU/Frankfurt) | RLS kao jedini sloj prava, prijava bez lozinke, privatna pohrana |
| Plaćanje | Stripe Checkout (jednokratno) + webhook | bez vlastite obrade kartica; iznose računa poslužitelj |
| E-mail | transakcijski servis (prijedlog: Resend) | prijava, nastavak nacrta, moderacija, poklon, podsjetnici |
| AI tekst | Claude preko poslužiteljske rute | pomoćnik za priču, posvetu i poruku sućuti |
| AI slike | pružatelj se bira u cjelini 6 | portret iz fotografije |
| Tekstovi | tipizirani rječnici u `src/messages/hr/` | svi tekstovi na jednom mjestu; drugi jezik je novi skup datoteka |
| Testovi | Vitest, testovi RLS-a nad lokalnim Supabaseom, Playwright | plaćanje, dozvole, privatnost |

Načela:

- Preglednik nikad ne dobiva servisni ključ. Podaci se čitaju na poslužitelju s korisnikovom sesijom, pa RLS vrijedi za svaki upit.
- Servisni ključ koriste samo: Stripe webhook, stvaranje narudžbe, zakazani poslovi, poslužiteljski endpointi za javne unose i čitanje slike nakon što je pristup provjeren kroz RLS. Svi žive u `src/server/` i označeni su `server-only`.
- Sva vremenska logika (godišnjice, „jednom dnevno", sat svijeća) računa se u zoni `Europe/Zagreb`.
- Tekstovi sučelja ne sklanjaju ime ljubimca. Hrvatski padeži bi tražili ručni unos oblika, pa rečenice pišemo tako da ime stoji u nominativu ili ga nema („Ostavi gestu", ne „Ostavi gestu za Medu").

## 2. Rute

```
/                         naslovnica; prvo pitanje izrade (ime ide na /izradi iza znaka #)
/izradi                   izrada u tri koraka (ime i vrsta → fotografija, posveta i ostalo → pregled)
/spomen/[slug]            javna stranica memorijala
/s/[kljuc]                memorijal „samo s linkom" (neizvediv ključ)
/livada                   Livada sjećanja: cvjetovi i javni spomeni, filtri ?vrsta=&pasmina=; u 21:00 sat svijeća; #trag otvara obrazac za cvijet
/obitelj/[slug]           obiteljska stranica (samo javni ljubimci računa)
/poklon, /poklon/[kod]    kupnja poklona i preuzimanje
/moji-ljubimci/...        vlasnikov prostor: uređivanje, poruke, privatnost, suradnici, pisma, QR, portret
/vodic/[slug]             članci
/pokazi-ljubimca          galerija ljubimaca: fotografije koje su poslali posjetitelji, najnovije prve
/pokazi-ljubimca/[broj]   jedna fotografija: reakcije, komentari, dijeljenje, prijava (noindex; u adresi je broj, nikad ime)
/pokazi-ljubimca/objavi   obrazac; fotografija je u galeriji odmah nakon slanja
/pokazi-ljubimca/moja     poveznica iz e-maila (?kljuc=): objava u galeriji, skrivanje komentara, povlačenje; /povuci?kljuc= je starija adresa
/pokazi-ljubimca/slika    slika fotografije (/[broj]/[veličina]), samo dok je vidljiva
/alati/...                psece-godine, macje-godine, kvaliteta-zivota, prva-24-sata, posveta, sucut, oprostaj
/donacije                 ukupno prikupljeno, isplate i dokazi
/cjenik, /uvjeti, /privatnost, /kolacici
/admin/...                prodaja, lijevak, geste, kodovi, partneri, donacije, članci, fotografije ljubimaca (na stranici i za društvene mreže), moderacija
/api/stripe/webhook       jedini ulaz za ispunjenje narudžbi
/api/pokazi-ljubimca/...  slanje fotografije, popis, reakcija, komentar i prijava u galeriji
/api/...                  knjiga sjećanja, svijeće, prijave sadržaja, kartice i OG slike, zakazani poslovi
```

## 3. Model podataka

RLS je uključen na svakoj tablici. Kratice: V = vlasnik, S = suradnik, A = admin, J = javnost (anonimno).

### Računi

- **profiles** — `id` (= auth.users), `display_name`, `role` (user | admin), `locale`. Čita i mijenja samo vlasnik profila; `role` mijenja samo A.
- **families** — `owner_id` (jedinstven), `slug`, `title`, `intro`, `is_public`. Obiteljska stranica; prikazuje samo javne memorijale.

### Memorijal

- **memorials** — `owner_id`, `slug`, `share_key`, `status` (draft | published | hidden), `tier` (free | memorial | portrait), `visibility` (public | unlisted | private), `name`, `species`, `breed`, `sex`, `birth_date`, `death_date`, `adoption_date` (svaki s preciznošću dan/mjesec/godina), `dedication` (≤ 300), `story_md`, `nicknames[]`, `traits[]`, `favorite_toy`, `favorite_treat`, `favorite_place`, `funny_habits`, `video_url`, `theme`, `cover_photo_id`, `guestbook_mode` (premoderate | open | off), `candle_count`, `content_score`, `is_indexable`, `attribution` (članak, CTA, UTM), `published_at`.
  - Ograničenje u bazi: `tier = 'free'` ⇒ `visibility = 'public'`.
  - Ograničenja po paketu (broj fotografija, pisma, vremenska crta…) provjerava baza, ne samo sučelje.
- **memorial_members** — `memorial_id`, `user_id`, `role` (owner | editor), `invited_email`, `invite_token_hash`, `accepted_at`. Suradnik uređuje sadržaj i piše pisma; privatnost, brisanje, suradnike i kupnje mijenja samo vlasnik.
- **memorial_photos** — `memorial_id`, `storage_path`, `variants`, `width`, `height`, `caption`, `taken_on`, `sort_order`, `kind` (photo | ai_portrait), `source_photo_id`. AI portret je novi zapis; izvornik se nikad ne mijenja.
- **timeline_events** — `memorial_id`, `event_date`, `title`, `body`, `photo_id`.
- **letters** — `memorial_id`, `author_id`, `written_on`, `title`, `body`, `visibility` (private | public). Privatno pismo vidi samo autor.
- **reminder_prefs**, **reminder_log** — koje podsjetnike vlasnik želi; dnevnik poslanih (jedinstveno po memorijalu, vrsti i godini) da se isti podsjetnik ne pošalje dvaput.

### Javni unosi (upis isključivo kroz poslužiteljske endpointove)

- **guestbook_entries** — `memorial_id`, `author_name`, `author_email` (neobavezno, nikad se ne prikazuje), `body`, `status` (pending | approved | hidden | removed), `ip_hash`.
- **candles** — `memorial_id`, `day`, `visitor_hash` (primarni ključ sva tri). Besplatna dnevna svijeća; samo se broji.
- **gestures** — `memorial_id`, `order_line_id`, `kind` (candle | paw | flower | treat | ball), `display_name`, `message`, `starts_at`, `expires_at`, `status` (active | hidden | refunded).
- **reports** — `target_type`, `target_id`, `reason`, `details`, `status` (open | actioned | dismissed).
- **pet_photos** — `pet_name`, `species`, `living`, `sentence`, `email`, `consent_text`, `consented_at`, `storage_path`, `withdraw_token`, `ip_hash`, `deleted_files_at`. Galerija: `gallery_no` (javni broj), `gallery_status` (none | visible | hidden), `gallery_at`, `gallery_consent_text`, `gallery_consented_at`, `gallery_invited_at`, `gallery_reviewed_at`. Društvene mreže: `social` (zasebno dopuštenje), `status` (new | approved | rejected | posted | withdrawn), `decided_at`, `post_url`, `posted_at`, `notified_at`. Čita A; javnost dobiva samo javne stupce, kroz funkcije `pet_gallery`, `pet_gallery_photo` i `pet_gallery_comments`.
- **pet_photo_comments** — `photo_id`, `author`, `body`, `status` (visible | hidden), `owner_hidden_at` (sakrio ga vlasnik fotografije), `reviewed_at`. Vidljiv odmah; A ga smije vratiti ili obrisati.
- **pet_photo_reactions** — `photo_id`, `kind` (srce | sapa | zagrljaj), `day`, `visitor_hash` (primarni ključ sva četiri). Samo se broji.
- **pet_photo_reports** — `photo_id`, `comment_id` (prazno: prijavljena je fotografija), `reason`, `visitor_hash`, `closed_at`. Tri otvorene prijave iz istog dana sakriju sadržaj dok A ne odluči.
- **rate_limits** — brojači po ključu i vremenskom prozoru.

`ip_hash` i `visitor_hash` su HMAC s dnevno rotiranom soli; IP adrese se ne spremaju.

### Prodaja

- **products** — `key` (memorial, memorial_portrait, upgrade_portrait, gesture_7d, gesture_30d, gesture_365d), `unit_amount_cents`, `active`. Cijene žive ovdje i mijenjaju se u adminu.
- **settings** — `repeat_discount_pct` (30), `donation_per_memorial_cents` (100), `active_shelter_id`.
- **orders** — `user_id` (može biti prazno za kupca geste), `email`, `status` (pending | paid | failed | expired | refunded), `subtotal_cents`, `discount_cents`, `total_cents`, `promo_code_id`, `stripe_checkout_session_id` (jedinstven), `stripe_payment_intent_id`, `withdrawal_waiver_at`, `attribution`, `paid_at`.
- **order_lines** — `order_id`, `kind` (memorial | upgrade | gift | gesture), `product_key`, `memorial_id`, `unit_amount_cents`, `discount_cents`, `total_cents`, `discount_reason`.
- **entitlements** — `order_line_id`, `tier`, `owner_id`, `memorial_id`, `status` (available | applied | revoked). Plaćeni paket je pravo koje se primjenjuje na memorijal; tako isto radi i kupnja, i nadogradnja, i poklon.
- **gifts** — `order_line_id`, `entitlement_id`, `buyer_name`, `recipient_email`, `message`, `code_hash`, `send_at`, `sent_at`, `redeemed_by`, `redeemed_at`.
- **stripe_events** — `event_id` (primarni ključ), `type`, `processed_at`, `order_id`, `error` (plaćeno, a nije primijenjeno kako je naručeno), `resolved_at`, `resolved_by`, `resolution_note`. Isti događaj se obrađuje najviše jednom. Admin kroz RLS mijenja samo oznaku „riješeno”.
- **service_notices** — `key` (primarni ključ, npr. `potvrda:<narudžba>`), `attempts`, `claimed_at`, `sent_at`, `failed_at`. Potvrda kupcu i dojave na info@tragsape.com šalju se jednom; ponavlja se samo izričito neuspjelo slanje. Bez adresa i sadržaja poruke; čita i piše samo servisna uloga.
- **job_runs** — `job` (primarni ključ), `started_at`, `finished_at`, `ok`, `last_ok_at`, `summary`, `failed_parts`. Zadnje pokretanje dnevnog posla; čita A.
- **promo_codes** — `code`, `kind` (promo | partner), `partner_id`, `discount_type`, `discount_value`, `applies_to[]`, `max_redemptions`, `valid_from`, `valid_to`.
- **partners** — `name`, `type` (vet | crematorium | other), `commission_type`, `commission_value`.
- **partner_commissions** — `partner_id`, `order_id`, `base_cents`, `commission_cents`, `status` (accrued | paid | void).
- **shelters** — prazno dok vlasnik ne unese azil.
- **donation_entries** — `order_line_id` (jedinstven), `amount_cents`, `shelter_id`, `status` (accrued | reversed).
- **donation_payouts** — `shelter_id`, `amount_cents`, `paid_on`, `proof_path`, `published`.

### AI

- **ai_story_sessions** — `memorial_id`, `answers`, `draft_md`, `model`, potrošnja. Ograničen broj nacrta po memorijalu.
- **ai_portrait_jobs** — `memorial_id`, `source_photo_id`, `style`, `status`, `result_photo_id`, `provider`.

### Sadržaj

- **articles** — `slug`, `locale`, `cluster`, `title`, `excerpt`, `body_md`, `status` (draft | in_review | approved | published | archived), `needs_vet_review`, `vet_reviewed_by`, `vet_reviewed_at`, `owner_approved_at`, SEO polja.
  - Ograničenje u bazi: članak ne može biti `published` bez `owner_approved_at`, a članak s `needs_vet_review` ni bez `vet_reviewed_at`.
- **article_sources** — `article_id`, `claim`, `title`, `url`, `publisher`, `accessed_on`. Svaka cijena i pravna tvrdnja ima zapis; ispod članka se prikazuju izvori s datumom pristupa.
- **cta_blocks**, **article_cta** — prodajne sekcije koje se uređuju u adminu i vežu na mjesta u članku.
- **funnel_events** — koraci lijevka vezani uz nacrt ili narudžbu (započet nacrt, korak, pregled, naplata, plaćeno). Bez identifikatora posjetitelja.
- **audit_log** — tko je od admina što promijenio.

## 4. Prava i privatnost

| Podatak | J (anonimno) | Prijavljen, nije član | S | V | A |
|---|---|---|---|---|---|
| Javni objavljeni memorijal | čita | čita | čita, uređuje sadržaj | sve | čita, skriva |
| „Samo s linkom" | samo uz ispravan ključ | samo uz ključ | čita, uređuje | sve | čita, skriva |
| Privatni | ništa | ništa | čita, uređuje | sve | čita, skriva |
| Nacrt | ništa | ništa | ništa | sve | ništa |
| Poruke na čekanju | ništa | ništa | čita | odobrava, skriva | čita, uklanja |
| Privatna pisma | ništa | ništa | samo svoja | samo svoja | ništa |
| Narudžbe | ništa | samo svoje | samo svoje | samo svoje | čita |

- **Jedna funkcija za pristup.** Sve stranice memorijal dohvaćaju kroz isti poslužiteljski modul, koji vraća ili podatke za prikaz ili „ne postoji". Nema drugog puta do memorijala.
- **Javni unosi.** Poruke, svijeće, geste i prijave idu kroz poslužiteljske endpointove: validacija, zaštita od spama, zatim upis. Primatelj obavijesti izvodi se iz `memorials.owner_id`, nikad iz zahtjeva. Anonimna uloga nema pravo upisa ni u jednu od tih tablica.
- **Fotografije.** Jedna privatna pohrana. Slike se poslužuju kroz rutu koja provjerava pristup: za javne memorijale s predmemorijom, za privatne bez nje i samo uz sesiju. Pri učitavanju se briše EXIF (uključujući GPS lokaciju) i generiraju manje inačice. Prima se samo datoteka koja po prvim bajtovima jest fotografija; SVG se odbija prije čitanja, jer njegovo crtanje može zauzeti poslužitelj.
- **Galerija ljubimaca.** Slike poslane na `/pokazi-ljubimca/objavi` su u zasebnom privatnom spremniku `pet-photos`: upisuje i briše ih samo poslužitelj servisnim ključem, javnosti ih daje ruta `/pokazi-ljubimca/slika` samo dok je fotografija vidljiva, a admin ih gleda kroz RLS, preko potpisanih adresa koje vrijede sat vremena. Fotografija je vidljiva odmah; preko 100 novih u danu, i kad raniju fotografiju treba pogledati, čeka admina. Javno se čita samo kroz funkcije `security definer`, jer uloga `authenticated` zbog admina ima pravo na stupac `email`. Predmemorija nosi oznaku `galerija`.
- **Dopuštenja uz fotografiju.** Dopuštenje za stranicu i ono za Facebook, Instagram i oglas su odvojena; baza odbija prikaz bez prvog i odobravanje za mreže bez drugog. Fotografije poslane prije galerije imaju samo drugo: u galeriju idu tek kad ih njihov vlasnik ondje objavi sa stranice `/moja`, a poziv mu ide jednom. Za mreže i dalje vrijedi: admin fotografiju odobri, objavi je ručno i upiše adresu objave, a pošiljatelju tada jednom ide e-mail.
- **Brisanje fotografija ljubimaca.** Povučena se briše odmah, s komentarima, reakcijama i prijavama. Ona koja nikad nije prikazana u galeriji ni objavljena na mrežama, pa i kad čeka admina, briše se 30 dana nakon odbijanja, a najkasnije 6 mjeseci nakon slanja (`purgePetPhotos` u dnevnom poslu). Jednom prikazana, i kad je poslije sakrivena, ostaje dok je netko ne povuče. Zapis o dopuštenju ostaje samo uz povučenu fotografiju koja je bila objavljena na mrežama. Kad se povuče odobrena ili objavljena, na info@ stiže dojava, jer je možda već u planu objava ili na Facebooku.
- **Indeksiranje.** `is_indexable` vrijedi samo za javni objavljeni memorijal s fotografijom i dovoljno teksta (prijedlog: posveta od barem 80 znakova ili priča od barem 100 riječi). Ostali javni dobivaju `noindex`. „Samo s linkom" i privatni nikad nisu u sitemapu, na Livadi, na obiteljskoj stranici ni u OG slici sa sadržajem.
- **Besplatni spomen i fotografije.** Besplatni spomen javno prikazuje obje svoje fotografije. Što je vlasnik spremio iznad besplatnog paketa (priča, osobine, video) vidi se tek uz Memorijal; dotad to na spomenu vidi samo vlasnik, u kartici koju može trajno sakriti.
- **Vidljivost uz Memorijal.** Kupac je bira pri plaćanju (javno, samo s poveznicom, privatno) i odabir putuje s narudžbom, pa plaćeni nejavni spomen ni u jednom trenutku nije na Livadi, u sitemapu ni u slikama za dijeljenje. Besplatna objava je uvijek javna.
- **Nacrt prije prijave.** Posjetitelj počinje bez računa kao anonimni korisnik Supabasea, pa nacrt i fotografije od prve sekunde štiti isti RLS. Upisom e-maila taj korisnik postaje trajan; link ili kod iz e-maila nastavlja nacrt na bilo kojem uređaju.
- **Prijava bez lozinke** linkom i šesteroznamenkastim kodom. Kod je nužan jer se linkovi iz e-maila u preglednicima unutar Instagrama i Facebooka otvaraju u drugom pregledniku.
- **Spam.** Zamka (honeypot), minimalno vrijeme ispunjavanja, ograničenje učestalosti i provjera Turnstile na javnim obrascima i na anonimnoj prijavi.

## 5. Plaćanje

1. Poslužitelj izračuna košaricu iz `products`, pravila popusta i koda. Klijent šalje samo što kupuje, nikad iznos.
2. Narudžba se upiše kao `pending` sa snimkom cijena, pa se otvara Stripe Checkout s tim iznosima.
3. Ispunjenje radi isključivo webhook nakon provjere potpisa: u jednoj transakciji označi narudžbu plaćenom, stvori prava (`entitlements`), geste ili poklon, upiše donaciju i proviziju partnera.
4. `stripe_events` jamči da ponovljeni događaj ne ispuni narudžbu dvaput. Povrat novca opoziva prava i stornira donaciju i proviziju.
5. Stranica nakon plaćanja ne ispunjava ništa; samo čeka da webhook završi.

Pravila koja treba potvrditi su u odjeljku 11.

Prije plaćanja kupac izričito pristaje da isporuka digitalnog sadržaja počne odmah i potvrđuje da time gubi pravo na jednostrani raskid; vrijeme pristanka sprema se uz narudžbu. Točan članak Zakona o zaštiti potrošača navest ću s izvorom kad budem pisao uvjete, a tekst uvjeta treba pregledati pravnik.

## 6. AI

- **Pomoćnik za priču.** Osam pitanja, zatim nacrt koji vlasnik uređuje. Piše u trećem licu ili iz perspektive vlasnika; nikad u ime ljubimca i nikad ga ne oponaša. To je pravilo u sistemskoj uputi i u testovima.
- **Portret.** Asinkroni posao, rezultat je nova slika s trajnom oznakom „AI portret" na stranici i u metapodacima. Tri portreta po paketu uz ograničen broj ponovnih pokušaja.
- **Privatnost.** Fotografija i odgovori šalju se pružatelju AI-ja samo kad vlasnik pokrene funkciju, uz jasnu napomenu prije slanja.

## 7. Sadržaj i atribucija

- Članci su u bazi (Markdown s malim skupom oznaka za prodajne sekcije i alate). Objava i izmjena iz admina osvježava stranicu bez deploya.
- Alati su komponente u kodu; tekstovi su im u središnjim porukama.
- Upitnik kvalitete života radim prema objavljenim veterinarskim ljestvicama, s navedenim izvorima i napomenom da ne zamjenjuje veterinara. Izvore provjeravam prije izrade, ne iz sjećanja.
- **Atribucija bez kolačića za praćenje.** Poveznica iz članka ili alata nosi oznaku izvora, koja se sprema na nacrt i zatim na narudžbu. Admin tako vidi koji je članak doveo do kupnje, a posjetitelja se ne prati.
- **Ime ljubimca nikad u upitu adrese.** `/livada` i `/izradi` su praćene stranice, a mjerenje čita cijelu adresu. Ime i vrsta se zato prenose iza znaka `#` (npr. `/izradi#ime=…&vrsta=…`) ili skrivenim poljem obrasca. `src/components/consent/private-hash.ts` dio iza `#` miče iz adrese prije svakog slanja mjerenju i pamti ga samo u memoriji, za obrazac.
- **Brojač stranica i lijevak.** `/api/brojac` broji otvaranja stranica s popisa `COUNTED_PAGES` (`src/lib/counted-pages.ts`; isti popis čuva i baza), a Vodič, imenik i javne spomene (`COUNTED_SECTIONS`) kao tri skupna zbroja. Za spomen se nikad ne šalje koji je, a privatni i „samo s poveznicom" se ne broje; članci imaju i vlastiti zbroj po danu (`article_views_daily`). Lijevak u adminu ne broji interne račune (admin i adrese s `admin_emails`); događaj oznaku `internal` dobiva pri upisu, pa ostaje isključen i kad se spomen ili narudžba kasnije obrišu.
- **Statistika.** `/admin/statistika` čita dvije funkcije u bazi: `admin_statistics_days` (zbroj po zagrebačkom danu i mjeri) i `admin_statistics_period` (izvori, lijevak, stanje). Razdoblje su cijeli dani do jučer, a danas se prikazuje zasebno. Korak s fotografijom u lijevku broji i spomene koji su je preskočili i nastavili, da preskakanje ne izgleda kao odustajanje. Usporedba, početak mjerenja, izvori i sažetak su čista logika u `src/lib/statistics.ts`; nova skupina stranica koje se broje traži i novi red u `PAGE_WAVES`, inače bi zbroj otvorenja „porastao” samo zato što se broji više toga.
- **Predmemorija livade.** Popisi javnih spomena nose oznaku `livada`, a cvjetovi zasebnu oznaku `livada-tragovi` (`MEADOW_TAG` u `src/server/meadow.ts`); novi cvijet osvježava samo drugu.

## 8. GDPR i kolačići

- Bez pristanka se koriste samo nužni kolačići (sesija, nacrt). Analitika bez kolačića ili tek uz privolu. Ugrađeni video učitava se tek na klik.
- Izvoz i brisanje podataka iz korisničkog računa. Popis izvršitelja obrade u pravilima privatnosti.
- Pravne tekstove (uvjeti, privatnost, kolačići, odustanak, reklamacije) pripremam kao nacrt; prije lansiranja ih treba pregledati pravnik.

## 9. Odvojenost brenda

Zaseban repozitorij, Supabase projekt, Stripe račun, domena, pošiljatelj e-maila, hosting projekt i analitika. Nema zajedničkih identifikatora, poveznica ni kolačića s drugim servisima vlasnika. U kodu, sadržaju i metapodacima ne spominju se drugi servisi.

Jedino što se ne može odvojiti: ako oba servisa vodi ista pravna osoba, njezin naziv mora stajati u uvjetima, na računu i u impresumu.

## 10. Redoslijed izrade

Svaka cjelina završava nečim što se može isprobati, uz popis onoga što radi i onoga što nije provjereno.

| # | Cjelina | Što možeš isprobati | Treba prije početka |
|---|---|---|---|
| 1 | Temelj i besplatni spomen | izrada u tri koraka na mobitelu, nacrt i nastavak e-mailom, jedna fotografija, objava, javna stranica, knjiga sjećanja s moderacijom i prijavom, dnevna svijeća, kartica i OG slika | vizualni smjer, Supabase, hosting, e-mail |
| 2 | Plaćanje i Memorijal | kupnja i nadogradnja u Stripe testnom načinu, popust 30 %, kodovi, donacija u evidenciji, galerija do 50 fotografija, privatnost, video, osobine, vremenska crta, teme | Stripe testni ključevi |
| 3 | Sadržajni sustav i prvi alati | uređivanje članaka i prodajnih sekcija u adminu, kalkulatori godina, prvi članci bez zdravstvenih tema | — |
| 4 | Geste, Livada, obitelj | kupnja više gesta odjednom, Livada s filtrima, sat svijeća, obiteljska stranica | — |
| 5 | Pisma, suradnici, QR, podsjetnici, AI priča, poklon | cijeli tok poklona, pozivanje suradnika, podsjetnici | AI ključ za tekst |
| 6 | Portret | tri AI portreta, spomen-list u PDF-u | pružatelj AI slika |
| 7 | Admin i ostatak sadržaja | prodaja, lijevak, atribucija, partneri, donacije s dokazima, svih 12 članaka i svi alati | pregled veterinara za zdravstvene članke |
| 8 | Lansiranje | pravni tekstovi, izvoz i brisanje podataka, pristupačnost, brzina, produkcijski ključevi | domena, računi, pravnik |

Sadržaj ide rano (cjelina 3) jer mu treba najviše vremena izvan koda: pregled veterinara, tvoje odobrenje i indeksiranje. Članke istražujem usporedno s cjelinama 4–6.

## 11. Pretpostavke o proizvodu koje treba potvrditi

1. Nadogradnja s Memorijala na Memorijal + Portret naplaćuje razliku (10 €).
2. Popust od 30 % i promo ili partnerski kod se ne zbrajaju; primjenjuje se povoljniji. Popust ne vrijedi za poklone.
3. Poruke u knjizi sjećanja objavljuju se nakon vlasnikova odobrenja; vlasnik može uključiti automatsku objavu.
4. Geste se mogu kupiti i na besplatnom spomenu. Nakon isteka ostaju u tihoj arhivi; ne šaljemo e-mailove o isteku ni pozive na obnovu.
5. Sat svijeća: od 21:00 do 22:00 Livada prikazuje svijeće upaljene tog dana od 18:00.
6. Besplatni spomen objavljuje se tek nakon potvrde e-maila; najviše 10 besplatnih po računu radi zaštite od zlouporabe.
7. Donacija od 1 € bilježi se i za poklonjene memorijale, a stornira se pri povratu novca.

## 12. Poznati rizici

- **Sadržaj koji učitavaju korisnici.** Besplatni spomen je uvijek javan, pa netko može učitati neprimjerenu sliku. U MVP-u to pokrivaju potvrđen e-mail, ograničenja, prijava sadržaja i adminovo skrivanje. Automatska provjera slika nije u MVP-u.
- **Izdavanje računa.** Porezna uprava navodi da se od 1. 1. 2026. fiskalizacija računa u krajnjoj potrošnji odnosi na sve načine plaćanja ([izvor](https://porezna-uprava.gov.hr/hr/racuni-u-krajnjoj-potrosnji-azurirano-30-1-2026/8034), pristupljeno 25. 11. 2026.). Kako to riješiti za kartična plaćanja preko Stripea treba potvrditi s knjigovođom prije cjeline 8, a bolje ranije.
- **Trajnost.** Servis obećava trajnu stranicu. Uvjeti moraju reći što se događa ako servis prestane raditi; prijedlog je jamstvo izvoza (PDF i arhiva fotografija).
