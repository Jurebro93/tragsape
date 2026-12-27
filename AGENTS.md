# AGENTS.md — pravila za rad na Tragu šape

Trag šape je hrvatski servis za trajne spomen-stranice kućnih ljubimaca. Ovaj dokument skuplja pravila koja vrijede za svaku promjenu u repozitoriju. Dopunjuje se kako pravila nastaju; arhitektura je u `docs/arhitektura.md`.

## Kako radimo

- Vlasnik odobrava smjer prije izrade. Gradi se u cjelinama koje se mogu isprobati; nakon svake se kaže što radi i što nije provjereno.
- Prije svega što košta ili je vanjsko (novi projekt, račun, domena, hosting, pružatelj AI-ja, e-mail servis, izdavanje računa) pita se vlasnika.
- Ključevi i tajne nikad ne idu u repozitorij ni u razgovor. Samo u varijable okruženja.
- Primjeri spomena su izmišljeni ljubimci jasno označeni kao primjer. Ne koriste se tuđe fotografije s interneta.

## Odvojenost brenda

- Trag šape je potpuno samostalan proizvod: vlastita domena, vizuali, Supabase projekt, Stripe račun, pošiljatelj e-maila, hosting i analitika.
- U kodu, sadržaju, metapodacima i porukama commitova ne spominju se drugi servisi vlasnika. Nema zajedničkih identifikatora, poveznica ni kolačića.

## Sigurnost i podaci

- RLS je uključen na svakoj tablici. Nova tablica bez politika ne prolazi pregled.
- Preglednik nikad ne dobiva servisni ključ. Servisni ključ koriste samo Stripe webhook, stvaranje narudžbe, zakazani poslovi, poslužiteljski endpointi za javne unose, čitanje slike nakon RLS provjere i brisanje vlastitog računa nakon provjere sesije, u modulima označenima `server-only`.
- Javni unosi (poruke, svijeće, geste, prijave) idu kroz poslužiteljske endpointove. Prava i primatelji obavijesti izvode se iz pohranjenog vlasništva, nikad iz zahtjeva.
- Memorijal se dohvaća kroz jedan poslužiteljski modul za pristup. Nema zaobilaznih upita.
- Nacrt je samo vlasnikov: ne vidi ga ni admin ni suradnik. Admin moderira objavljene i skrivene spomene.
- Što je dio plaćenog paketa (pisma, vremenska crta, podsjetnici, privatnost, broj fotografija: besplatni spomen 2, Memorijal 50) čuva i baza, ne samo aplikacija.
- Besplatni spomen javno prikazuje obje svoje fotografije (odluka vlasnika uz plan od 21. 12. 2026.); priča, osobine i ostalo spremljeno iznad besplatnog paketa vidi se tek uz Memorijal, a dotad ga na spomenu vidi samo vlasnik, u kartici koju može trajno sakriti.
- Uz Memorijal kupac vidljivost (javno, samo s poveznicom, privatno) bira pri plaćanju; odabir putuje s narudžbom, pa plaćeni nejavni spomen ni u jednom trenutku nije na Livadi, u sitemapu ni u slikama za dijeljenje. Besplatna objava je uvijek javna.
- Adresa objavljenog spomena se ne mijenja, ni nakon povlačenja i ponovne objave.
- Trag na Velikoj livadi vidljiv je odmah nakon slanja (odluka vlasnika 14. 12. 2026.). E-mail adresa potvrđuje se zasebno (`email_confirmed_at`), i tek potvrđena adresa uključuje newsletter i godišnji podsjetnik. Neprimjeren trag admin skriva u adminu.
- Memorijali „samo s linkom" i privatni nikad nisu u sitemapu, na Livadi, na obiteljskoj stranici ni u slikama za dijeljenje sa sadržajem.
- Galerija ljubimaca na `/pokazi-ljubimca` (odluka vlasnika 27. 12. 2026.; plan u `docs/plan/galerija-ljubimaca.md`): fotografija je svima vidljiva odmah nakon slanja, uz izričito dopuštenje za tragsape.com. Dopuštenje za Facebook, Instagram i oglas je zasebna neobavezna kvačica (`social`); bez nje se fotografija ondje ne objavljuje, a i uz nju tek nakon vlasnikova odobrenja. Točan tekst i vrijeme dopuštenja spremaju se uz fotografiju.
- Fotografije poslane prije te odluke imaju dopuštenje samo za društvene mreže. U galeriju idu isključivo kad njihov vlasnik to klikne na svojoj poveznici, nikad adminom, skriptom ni migracijom.
- Javnost galeriju čita samo kroz funkcije `security definer` (`pet_gallery`, `pet_gallery_photo`, `pet_gallery_comments`), nikad kroz politiku na `pet_photos`: uloga `authenticated` ima pravo na stupac `email`, pa bi politika otkrila adrese. Spremnik `pet-photos` ostaje privatan, a sliku daje ruta samo dok je fotografija vidljiva. Servisni ključ koriste samo `src/server/pet-photos.ts`, `src/server/pet-gallery.ts` i rute slika.
- Komentari i reakcije u galeriji ne traže račun; od posjetitelja ostaje samo dnevni sažetak. Tri prijave različitih posjetitelja istog dana sakriju sadržaj dok admin ne odluči. Povlačenje odmah briše fotografiju, komentare, reakcije i prijave; uz fotografiju koja je bila na društvenim mrežama ostaje zapis o dopuštenju. Fotografija koja nikad nije bila ni u galeriji ni na mrežama briše se 30 dana nakon odbijanja, a najkasnije 6 mjeseci nakon slanja.
- Slika se prima samo ako po prvim bajtovima jest fotografija (`src/server/memorials/photos.ts`); SVG se nikad ne obrađuje, jer može zagušiti poslužitelj.
- IP adrese se ne spremaju; samo sažetak s dnevno rotiranom soli. Adresa se čita kroz `clientIp()` (`src/server/public/visitor.ts`), koji uz `CLIENT_IP_HEADER` vjeruje samo zaglavlju posrednika.
- Admin se dodjeljuje samo izričitom radnjom u bazi (uloga u `profiles`, ili upis na `admin_emails` kad račun s potvrđenom adresom već postoji), nikad prijavom, potvrdom ili promjenom e-maila (sigurnosni pregled 14. 12. 2026.).
- Kolačić sesije je HttpOnly i Secure; preglednik nema Supabase klijenta. Prijava kodom i lozinkom ima vlastito ograničenje po posjetitelju i adresi (`withinRateLimit`), jer Supabase sve zahtjeve vidi s adrese poslužitelja.
- U Supabaseu mora biti uključena potvrda e-maila („Confirm email"). Objava i plaćanje (odluka vlasnika 14. 12. 2026.) idu odmah uz upisanu adresu: anonimni vlasnik je upisuje na pregledu, Supabase je drži kao promjenu koja čeka potvrdu (`auth.users.email_change`), a `publish_memorial` bez upisane adrese odbija objavu. Dok adresa nije potvrđena, korisnik ostaje anoniman i na adresu ne idu poruke iz knjige sjećanja ni podsjetnici; neprimjeren spomen admin skriva u Moderaciji. Poklon (odluka vlasnika 27. 12. 2026.) kupuje se bez prijave i bez potvrde: kupac upiše svoju adresu samo za tu narudžbu, a primatelj se prijavljuje tek kad poklon preuzima.
- Prijava: kod iz e-maila, poveznica koja traži klik na gumb (skeneri pošte je ne mogu potrošiti) ili lozinka koju korisnik sam postavi u računu (odluka vlasnika 14. 12. 2026.; najmanje 12 znakova, zaboravljena lozinka na `/prijava/nova-lozinka` kodom iz e-maila). Nacrt prije prijave pripada anonimnom korisniku Supabasea.

## Novac

- Cijene i popusti žive u bazi i na poslužitelju. Klijent nikad ne šalje iznos.
- Narudžbu ispunjava isključivo Stripe webhook nakon provjere potpisa, idempotentno.
- Bez pretplata. Bez odbrojavanja, lažne oskudice i pritiska na naplati. Bez e-mailova koji požuruju kupnju ili obnovu. Iznimka (odluka vlasnika 14. 12. 2026.): vlasnik besplatnog spomena jednom, najranije dva dana nakon objave i potvrde adrese, dobiva mirnu poruku o Memorijalu s kodom (`sendUpgradeOffers`, zapis u `upgrade_offers`), bez roka i bez ponavljanja.
- Azil i partneri se ne izmišljaju; prikazuje se samo ono što je vlasnik unio.
- Prijava netočnog podatka (gumb na imeniku i člancima) i potvrđena prijava na newsletter (odluke vlasnika 14. 12. 2026.) donose jednokratni kod od 30 % na e-mail. Kod izdaje samo poslužitelj (`claim_correction_coupon`, `issue_email_coupon`); jedna adresa ima najviše jedan neiskorišten kod, iz bilo kojeg od ta dva izvora.
- Gdje god se prikazuje cijena proizvoda, uz nju stoji bazna cijena (`products.base_amount_cents`; ZZP čl. 7.). Cjenik za strojno čitanje na `/cjenik.csv` stvara baza pri svakoj izmjeni proizvoda; ne slaže se ručno. Izvori su u README-u, korak h).

## AI

- AI pomaže vlasniku naći riječi. Nikad ne piše u ime ljubimca i ne oponaša ga.
- AI portret je uvijek označen kao AI. Izvorna fotografija ostaje netaknuta.

## Sadržaj

- Svaka cijena i pravna tvrdnja ima izvor i datum pristupa. Ništa se ne izmišlja.
- Članci o zdravlju i eutanaziji nose oznaku zdravstvene teme (`needs_vet_review`) i ne objavljuju se bez vlasnikova odobrenja; to provjerava i baza. Odlukom vlasnika od 26. 11. 2026. pišu se iz veterinarskih izvora navedenih uz tekst i objavljuju i prije pregleda veterinara; dok pregleda nema, stranica sama prikazuje napomenu da tekst nije pregledao veterinar i upućuje na najbližu veterinarsku ambulantu.
- Jedna tema i jedna namjera čitatelja, jedan članak (odluka vlasnika 15. 12. 2026.): članci koji odgovaraju na isto pitanje spajaju se, a stara adresa trajno preusmjerava (`content/clanci/preusmjerenja.json`). Provjera je u `seed-articles.mjs --check`; namjerno odvojeni parovi (npr. ista bolest kod psa i mačke) stoje s razlogom u `content/clanci/razlicite-teme.json`.
- Članci i prodajne sekcije uređuju se u adminu, bez deploya. Nacrti članaka žive u `content/clanci/` i u bazu ulaze kroz `node scripts/seed-articles.mjs`, uvijek kao „na pregledu".
- Alati su u `src/lib/tools/registry.ts`; alat o zdravlju ili propisima kreće kao `draft` (vidi ga samo admin) i objavljuje se tek nakon pregleda i vlasnikova odobrenja.
- Izvor posjeta (članak, alat, UTM) putuje u adresi i skrivenim poljima obrasca (`src/lib/attribution.ts`), bez kolačića i bez pohrane u pregledniku.
- Ime ljubimca i sadržaj spomena nikad ne idu u upit adrese (`?…`) na praćenim stranicama (`/livada`, `/izradi`): GA4 i Meta Pixel čitaju cijelu adresu. Prenose se iza znaka `#` ili skrivenim poljem obrasca, a dio iza `#` se prije svakog slanja mjerenju miče iz adrese (`src/components/consent/private-hash.ts`).
- Otvaranja stranica broji `/api/brojac`, samo za stranice s popisa `COUNTED_PAGES` (`src/lib/counted-pages.ts`); isti popis čuva i baza, pa nova stranica traži migraciju. Statistika, lijevak i Pregled u adminu ne broje interne račune (admin, adrese s `admin_emails` i računi za probe s `internal_accounts`, koji ne daje nikakva prava): događaj oznaku `internal` dobiva pri upisu.
- Meta Pixel (odluka vlasnika 30. 11. 2026.) učitava se samo nakon izričitog „Prihvaćam” i samo na javnim informativnim stranicama (`trackingAllowedPath` u `src/lib/consent.ts`); nikad na spomenima, poveznicama „samo s linkom”, nacrtima, računu, prijavi, plaćanju ni tragovima. Iznimka (odluka vlasnika 15. 12. 2026.): stranica zahvale `/naplata/uspjeh` šalje samo kupnju (`trackPurchase`: Meta `Purchase`, GA4 `purchase`, iznos i oznaka narudžbe, bez podataka o kupcu). Odlukom vlasnika od 14. 12. 2026. Meti se uz događaj šalje e-mail adresa upisana u obrazac na tim stranicama (ručno napredno povezivanje u `trackEvent`, a u Metinim postavkama uključeno automatsko napredno povezivanje samo za e-mail); Pixel je sažima u pregledniku. Imena ljubimaca i sadržaj spomena nikad se ne šalju, a automatski događaji s gumba (`autoConfig`) ostaju isključeni. Uz PageView šalju se samo događaji iz `TRACKED_EVENTS` (`src/components/consent/track-event.ts`): zasad `TragNaLivadi` kad je cvijet poslan na livadu (GA4: `trag_na_livadi`), `PocetakIzrade` kad je na `/izradi` poslan prvi korak (GA4: `pocetak_izrade`) i `OstavljenEmail` kad je e-mail ostavljen u newsletteru, pitanju ili za kod za popust (GA4: `ostavljen_email`) te `PoslanaFotografija` kad je na `/pokazi-ljubimca/objavi` poslana fotografija (GA4: `poslana_fotografija`); stranice pojedinih fotografija i `/pokazi-ljubimca/moja` se ne prate. ID je u `NEXT_PUBLIC_META_PIXEL_ID`; bez njega se ništa ne učitava.
- Google Analytics 4 (odluka vlasnika 2. 12. 2026.) vrijedi isto pravilo: samo nakon „Prihvaćam” i samo na stranicama iz `trackingAllowedPath`; na zatvorenim stranicama zastavica `ga-disable-<ID>` zaustavlja slanje. Pregled stranice šalje aplikacija, pa u GA4 u poboljšanom mjerenju mora biti isključeno „Page changes based on browser history events”. Google signali i personalizacija oglasa su isključeni. ID je u `NEXT_PUBLIC_GA_MEASUREMENT_ID`; bez njega se ništa ne učitava.

## Tekst i ton

- Jezik je hrvatski, obraćanje s „ti". Mirno i iskreno, bez patetike i lažne utjehe.
- Nazivi u tekstovima (odluka vlasnika 25. 12. 2026.; čuva ih `tests/nazivi.test.ts`): **cvijet** (ne „trag”), **Livada sjećanja**, a kad se ponavlja „livada” (ne „Velika livada”), **besplatni spomen** (ne „osnovni”) i plaćeni **Memorijal**, uvijek s velikim M. Livada je samo za ljubimce kojih više nema. „Trag” ostaje u imenu Trag šape, sloganu, adresama, događajima mjerenja, ključevima, tablicama i kodu. Starije odluke u ovom dokumentu pisane su starim nazivima i znače isto.
- Ništa se ne obećava zauvijek.
- Svi tekstovi sučelja su u središnjim porukama (`src/messages/hr/`), ne u komponentama.
- Tekstovi sučelja ne sklanjaju ime ljubimca; rečenica se piše tako da ime stoji u nominativu ili ga nema.
- Fontovi moraju imati č, ć, ž, š i đ.

## Sučelje

- Prvo mobitel. Vizualno toplo i svijetlo; bez crno-zlatne estetike i bez kiča.
- Vremenska logika računa se u zoni `Europe/Zagreb`.

## Testovi

- Plaćanje, dozvole i privatnost memorijala imaju testove. Promjena u tim područjima bez testa nije gotova.

## Kod: struktura i konvencije

- **Next.js 16 s Cache Components** (`cacheComponents: true`). Stranica se prerenderira; sve što čita kolačiće, zaglavlja, `params`, `searchParams` ili nepredmemorirane podatke mora biti u komponenti unutar `<Suspense>`. Javni podaci čitaju se kroz funkcije s `"use cache"`, `cacheLife` i `cacheTag`; nakon izmjene se zove `updateTag` (poslužiteljska akcija) ili `revalidateTag(tag, "max")` (route handler); kad se mijenja vidljivost ili naslovna fotografija, u route handleru `revalidateTag(tag, { expire: 0 })`, jer `"max"` još jednom posluži staru stranicu. Kasniji `"max"` nad istom oznakom poništava to trenutačno brisanje, zato javni spomen i njegove slike nose i oznaku `livada`, koja se nikad ne osvježava s `"max"`. Prije pisanja nove vrste rute pročitaj odgovarajući vodič u `node_modules/next/dist/docs/`.
- **Sesija je uvijek stvarni zahtjev.** `createSessionClient()` zove `connection()`, jer Supabase pri čitanju sesije uspoređuje istek tokena s trenutnim vremenom. Isto vrijedi za svaki kod koji čita `Date.now()` izvan `"use cache"`.
- **Oznake predmemorije:** `memorial:{id}` i `memorial-slug:{slug}` za memorijal, `livada` za popise javnih spomena, `livada-tragovi` za cvjetove na Livadi sjećanja (`MEADOW_TAG`), `galerija` za galeriju ljubimaca (`GALLERY_TAG`), `family:{slug}` za obiteljsku stranicu, `sitemap`, `products` za cjenik, `donations` za donacije, `articles` i `article:{slug}` za Vodič. Sve što mijenja objavu ili vidljivost spomena osvježava i `livada` i `sitemap`.
- **Stranica s tajnom u adresi** (ključ, kod, token) ide na popis `secretUrls` u `next.config.ts`, koji joj daje `Referrer-Policy: no-referrer`.
- **Servisne poruke** (potvrda kupcu, dojave na info@) šalju se jednom po ključu kroz `service_notices`; potvrda kupnje je bez ponude i jasno kaže da nije račun.
- **Mape:** `src/server/` je samo poslužitelj (svaka datoteka počinje s `import "server-only"`); `src/lib/` je čista logika bez I/O, dijeljena s klijentom; `src/components/ui/` su osnovne komponente; `src/messages/hr/*.ts` su svi tekstovi sučelja, po područjima.
- **Supabase klijenti** (`src/server/supabase/`): `createSessionClient()` za sve što radi prijavljeni ili anonimni korisnik (RLS kao on); `createAnonClient()` za javno, predmemorirano čitanje; `createAdminClient()` zaobilazi RLS i smije se koristiti samo u Stripe webhooku, stvaranju narudžbe, zakazanim poslovima, endpointima za javne unose, čitanju slike nakon RLS provjere i brisanju vlastitog računa. Admin sučelje ga ne koristi: admin radi kroz RLS politike za ulogu `admin`.
- **Stupci se navode izričito.** Javne uloge nemaju pravo na sve stupce (`share_key`, `author_email`, `ip_hash`), pa `select("*")` ne radi.
- **Stanja koja nose novac ili vidljivost** (`tier`, `status`, `visibility`) mijenjaju se samo kroz funkcije u bazi (`publish_memorial`, `set_memorial_visibility`, `fulfill_order`…), nikad izravnim `update`.
- **Shema baze** je u `supabase/migrations/`. Promjena sheme je nova migracija; postojeće se ne mijenjaju. Nakon migracije: `npx supabase gen types typescript > src/server/supabase/database.types.ts`.
- **Stil:** Tailwind s tokenima iz `src/app/globals.css` (`vanilla`, `butter`, `sun`, `terracotta`, `terracotta-deep`, `plum`, `plum-soft`, `teal`, `teal-deep`, `mint`, `line`, `danger`; `font-display`, `font-sans`). Bez proizvoljnih boja u komponentama. Dodirne površine najmanje 44 px. Ikone iz `src/components/icons.tsx`, bez emojija.
- **Teme memorijala** mijenjaju vrijednosti istih tokena unutar `[data-theme]` (vidi kraj `globals.css` i `src/lib/themes.ts`). Nova tema mora zadržati čitljiv bijeli tekst na `terracotta`, `teal` i `plum` te tamni na `butter`, `sun` i `mint`.
- **Izmjena `globals.css` ne učitava se uživo** u razvojnom poslužitelju: nakon nje ga treba ponovno pokrenuti. Nove Tailwind klase u komponentama učitavaju se normalno.
- **Obrasci s `useActionState`** uz `action` dobivaju i `onSubmit={keepValues(action)}` (`src/lib/keep-values.ts`). Bez toga React nakon greške u provjeri vrati polja na početne vrijednosti i posjetitelj izgubi upisano.
- **Identifikatori u kodu su na engleskom**, tekstovi sučelja i putanje ruta na hrvatskom (`/spomen`, `/izradi`, `/moji-ljubimci`).
- **Hosting je Hetzner** (od 10. 12. 2026.; Render je pauziran). Poslužitelj sam preuzme svaki push na radnu granu, izgradi ga čisto i prebaci se na novu verziju za nekoliko minuta; ručni deploy ne postoji. Postavljanje i pravila su u `deploy/hetzner/README.md`. Tajne su samo u `/etc/tragsape/env` na poslužitelju.
- **Deploy staje na provjerama** (od 21. 12. 2026.): nakon izgradnje moraju proći `npx tsc --noEmit` i `npm run lint`; ako ijedna padne, uživo ostaje stara verzija. Testovi se na poslužitelju ne pokreću (ondje je baza produkcijska), pa se pokreću lokalno prije pusha.
- **Nedovršen rad ide na granu s nastavkom `-wip`**, jer radna grana sama ide u produkciju. Migracije se na produkciju primjenjuju prije koda koji ih treba; kod koji očekuje novu shemu ne pusha se na radnu granu dok migracija nije primijenjena.
- **Objava članaka unesenih izravno u bazu** (skripta + SQL, mimo admina) ne osvježava predmemoriju pokrenute aplikacije: popis u Vodiču i sitemap osvježe se tek s novom izgradnjom. Zato se nakon takve objave datoteke članaka commitaju i pushaju, a nakon nekoliko minuta provjeri se broj članaka na `/vodic` i u `/sitemap.xml`.
- **Lokalni rad:** `npx supabase start`, `npm run dev`; provjere: `npx tsc --noEmit`, `npm run lint`, `npm test`. E-mailovi lokalno stižu u Mailpit na `http://127.0.0.1:54324`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
