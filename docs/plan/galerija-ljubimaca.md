# Galerija ljubimaca na /pokazi-ljubimca

Odluka vlasnika 27. 12. 2026. (doslovno): „Na stranicu dodaj svog ljubimca, treba objaviti ove slike koje su korisnici objavili sa nazivima i nekom zahvalom, hvala što ste podijelili, share botunima, nešto korisno da ljudi mogu ostaviti komentar, lajkat, reagirati, tako nešto. Nekakav social page da bude. Svak može objaviti svog ljubimca da je odmah tu objavljen. Da ga svak može vidjeti, komentirati … U stvari to ne treba prebacivati nigdje.”

Time prestaju vrijediti dva dijela odluke od 26. 12.: objava više ne čeka odobrenje i ne mora ići na Facebook.

## Kako radi

1. **/pokazi-ljubimca** je galerija: naslov, gumb „Objavi svog ljubimca”, zahvala onima koji su podijelili, pa fotografije od najnovije. Uz svaku: ime, vrsta, rečenica, tri reakcije, broj komentara i dijeljenje.
2. **/pokazi-ljubimca/{broj}** je stranica jedne fotografije: velika slika, reakcije, komentari i obrazac za komentar, dijeljenje, prijava. U adresi je samo broj, nikad ime. `noindex, follow`; slika za dijeljenje je sama fotografija.
3. **/pokazi-ljubimca/objavi** je obrazac. Fotografija je na galeriji odmah nakon slanja.
4. **/pokazi-ljubimca/moja?kljuc=…** je poveznica iz e-maila: vlasnik fotografije ondje je objavi u galeriji (ako još nije), sakrije komentar ili povuče sve. Ključ je postojeći `withdraw_token`. Stara adresa `/povuci?kljuc=…` i dalje radi (već je u poslanim e-mailovima).

## Dopuštenja (GDPR)

- **Fotografije poslane do ove objave imaju dopuštenje samo za Facebook, Instagram i oglas.** U galeriju smiju tek kad njihov vlasnik klikne „Objavi u galeriji” na svojoj poveznici. Nikad ih ne objavljuje admin ni skripta. Poziv im šalje dnevni posao, jednom (`gallery_invited_at`); uz e-mail „objavljeno je” ide kao dio istog e-maila.
- Novi obrazac: obavezno dopuštenje za tragsape.com, a dopuštenje za Facebook, Instagram i oglas je **zasebna neobavezna kvačica**. Točan tekst onoga što je označeno sprema se uz fotografiju.
- Admin na društvene mreže smije staviti samo fotografiju sa `social = true`.

## Zaštita, jer se sve vidi odmah

- Rečenica i komentar: bez psovki, poveznica, adresa i telefona (`isBlockedText`), uz ograničenje učestalosti, zamku i najkraće vrijeme.
- „Prijavi” uz svaku fotografiju i komentar. Tri prijave različitih posjetitelja sakriju sadržaj dok admin ne odluči. Admin odlukom „u redu je” zatvara prijave; nakon toga ga nove prijave istog dana ne sakriju same.
- Ukupno najviše 100 novih fotografija dnevno odmah vidljivo; preko toga fotografija je spremljena, a čeka admina.
- Dojava na info@ za svaku novu fotografiju i za prvu prijavu sadržaja; za komentare najviše jedna dnevno. Admin → Fotografije: sakrij, vrati, obriši komentar.
- Reakcije i komentari ne traže račun. Od posjetitelja se sprema samo dnevni sažetak (`dailyVisitorHash`/`dailyIpHash`); reakcija se broji jednom dnevno po vrsti, a preglednik lokalno pamti što je označeno.

## Baza (samo dodaje; `supabase/migrations/20261227160000_galerija_ljubimaca.sql`)

- `pet_photos`: `gallery_no` (identity, jedinstven), `gallery_status` (`none` | `visible` | `hidden`), `gallery_at`, `gallery_consent_text`, `gallery_consented_at`, `gallery_invited_at`, `gallery_reviewed_at`, `social boolean not null default true` (stari redci imaju dopuštenje za mreže). Vidljiva i sakrivena moraju imati dopuštenje za galeriju; povučena je uvijek `none`.
- `pet_photo_reactions`, `pet_photo_comments` (`visible` | `hidden`), `pet_photo_reports`. RLS na svima, bez ikakvih prava za `anon`; brišu se s fotografijom, a povlačenje ih briše odmah.
- **Javno čitanje ide samo kroz funkcije `security definer`** (`pet_gallery`, `pet_gallery_photo`, `pet_gallery_comments`) koje vraćaju samo javne stupce. Nikako kroz RLS politiku na `pet_photos`: uloga `authenticated` ima pravo na stupac `email` zbog admina, pa bi svaka politika čitanja otkrila adrese svakom prijavljenom, i anonimnom, korisniku.
- `withdraw_pet_photo` uz postojeće gasi i galeriju i briše reakcije, komentare i prijave.

## Ugovor među dijelovima

- Tipovi i pravila: `src/lib/pet-gallery.ts` (već napisano; mijenja se samo uz dogovor).
- `src/server/pet-gallery.ts`: `listGallery(before: number | null): Promise<GalleryPhoto[]>`, `getGalleryPhoto(no): Promise<GalleryPhoto | null>`, `listGalleryComments(no): Promise<GalleryComment[]>` (sve `"use cache"`, oznaka `GALLERY_TAG = "galerija"`), `getOwnPhoto(token): Promise<OwnPhoto | null>` s `OwnPhoto = { no: number; petName: string; living: boolean; status: "none" | "visible" | "hidden"; withdrawn: boolean; comments: GalleryComment[] }`, `publishToGallery(token)`, `hideOwnComment(token, commentId)`, te slanje poziva i dojava. Svaka promjena vidljivosti, reakcija i komentar zove `revalidateTag(GALLERY_TAG, { expire: 0 })` (route handler) ili `updateTag` (akcija).
- `POST /api/pokazi-ljubimca` (postoji): uz `consent=on` novo neobavezno `social=on`; odgovor `{ status: "sent", no: number | null }` (`null` kad čeka admina ili za robota).
- `GET /api/pokazi-ljubimca/popis?prije={no}` → `{ photos: GalleryPhoto[] }`.
- `POST /api/pokazi-ljubimca/reakcija` `{ no, kind, on }` → `{ reactions: ReactionCounts }`.
- `POST /api/pokazi-ljubimca/komentar` `{ no, author, text, website, elapsedMs }` → `{ comment: GalleryComment }` ili `{ error: CommentProblem | "rate" | "missing" | "failed" }`.
- `POST /api/pokazi-ljubimca/prijava` `{ no, commentId?, reason: "neprimjereno" | "tudja" | "dijete" | "drugo" }` → `{ status: "sent" }` ili `{ error }`.
- `GET /pokazi-ljubimca/slika/{no}/{full|medium|thumb}` → WebP samo dok je fotografija vidljiva; `cache-control` kratak (najviše 5 min), da povučena brzo nestane.

## Mjerenje i pretraživanje

- GA4 i Pixel samo na `/pokazi-ljubimca` i `/pokazi-ljubimca/objavi`. Stranice pojedinih fotografija i `/moja` nose ime ili ključ, pa se ondje ništa ne učitava. Događaj `petPhoto` šalje se sa stranice `/pokazi-ljubimca/objavi`.
- U sitemapu je samo `/pokazi-ljubimca`.
