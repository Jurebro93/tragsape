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

- Rečenica, komentar i oba imena: bez psovki, poveznica, adresa i telefona (`isBlockedText`), i kad su skriveni nevidljivim znakovima, razmacima među slovima ili slovima pune širine, uz ograničenje učestalosti, zamku i najkraće vrijeme.
- „Prijavi” uz svaku fotografiju i komentar. Tri prijave različitih posjetitelja u istom danu sakriju sadržaj dok admin ne odluči; samo isti dan zato što se sažetak posjetitelja mijenja svaki dan, pa bi ga inače jedan čovjek sakrio u tri dana. Admin odlukom „u redu je” zatvara prijave; nakon toga ga nove prijave istog dana ne sakriju same.
- Ukupno najviše 100 novih fotografija dnevno odmah vidljivo; preko toga fotografija je spremljena, a čeka admina.
- Dojava na info@ za svaku novu fotografiju i za prvu prijavu sadržaja; za komentare najviše jedna dnevno. Admin → Fotografije: sakrij, vrati, obriši komentar.
- Reakcije i komentari ne traže račun. Od posjetitelja se sprema samo dnevni sažetak (`dailyVisitorHash`/`dailyIpHash`, uz IPv6 od mreže /64); reakcija se broji jednom dnevno po vrsti, a preglednik lokalno pamti što je označeno.

## Baza (samo dodaje; `supabase/migrations/20261227160000_galerija_ljubimaca.sql`)

- `pet_photos`: `gallery_no` (identity, jedinstven), `gallery_status` (`none` | `visible` | `hidden`), `gallery_at`, `gallery_consent_text`, `gallery_consented_at`, `gallery_invited_at`, `gallery_reviewed_at`, `social boolean not null default true` (stari redci imaju dopuštenje za mreže). Vidljiva i sakrivena moraju imati dopuštenje za galeriju; povučena je uvijek `none`.
- `pet_photo_reactions`, `pet_photo_comments` (`visible` | `hidden`), `pet_photo_reports`. RLS na svima, bez ikakvih prava za `anon`; brišu se s fotografijom, a povlačenje ih briše odmah.
- **Javno čitanje ide samo kroz funkcije `security definer`** (`pet_gallery`, `pet_gallery_photo`, `pet_gallery_comments`) koje vraćaju samo javne stupce. Nikako kroz RLS politiku na `pet_photos`: uloga `authenticated` ima pravo na stupac `email` zbog admina, pa bi svaka politika čitanja otkrila adrese svakom prijavljenom, i anonimnom, korisniku.
- `withdraw_pet_photo` uz postojeće gasi i galeriju i briše reakcije, komentare i prijave.
- Rokovi iz `purgePetPhotos` (odbijena 30 dana, neobjavljena 6 mjeseci) vrijede samo za fotografiju koja nikad nije prikazana u galeriji (`gallery_at is null`), pa i za onu koja je ostala čekati admina. Jednom prikazana, i kad je poslije sakrivena, ostaje dok je vlasnik ne povuče.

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

## Za admin

Migracija `20261227160000_galerija_ljubimaca.sql` je napisana i lokalno primijenjena. Sve ide sesijom admina (`createSessionClient()`, RLS), bez servisnog ključa.

**Čita (select):**

- `pet_photos`, uz dosadašnje stupce: `gallery_no`, `gallery_status`, `gallery_at` (prvi put prikazana), `gallery_consent_text`, `gallery_consented_at`, `gallery_invited_at`, `gallery_reviewed_at` (zadnja odluka admina), `social`.
- `pet_photo_comments`: `id`, `photo_id`, `created_at`, `author`, `body`, `status` (`visible` | `hidden`), `owner_hidden_at` (sakrio ga vlasnik fotografije), `reviewed_at`.
- `pet_photo_reports`: `id`, `photo_id`, `comment_id` (`null` = prijavljena je fotografija), `created_at`, `reason`, `closed_at` (`null` = otvorena). Stupac `visitor_hash` nije dostupan, pa se stupci navode izričito.
- `pet_photo_reactions`: `photo_id`, `kind`, `day`.

**Mijenja:**

- `rpc("admin_set_pet_gallery", { p_id, p_status })`, `p_status` je `"visible"` („u redu je” ili „vrati”) ili `"hidden"` („sakrij”). Vraća `true`, ili `false` ako fotografija nije u galeriji (`gallery_status = 'none'`: nema dopuštenja ili je povučena). Svaka odluka zatvara otvorene prijave te fotografije. Fotografija bez dopuštenja za galeriju ne može se prikazati ni sakriti.
- `rpc("admin_set_pet_comment", { p_id, p_status })`: isto za komentar. `false` ako komentara više nema ili ga je sakrio vlasnik fotografije (njega admin ne vraća, samo briše).
- `from("pet_photo_comments").delete().eq("id", id).select("id")`: briše komentar i njegove prijave.
- `status`, `decided_at`, `post_url`, `posted_at` na `pet_photos` kao i dosad. Baza odbija `approved` i `posted` kad je `social = false`.

**Nakon promjene** akcija zove `updateTag(GALLERY_TAG)`, a kad fotografiju prikaže, i `notifyPublished(id)`; oboje je u `src/server/pet-gallery.ts`. `notifyPublished` vlasniku fotografije javlja da je vidljiva, samo prvi put, pa se smije zvati nakon svakog `visible`.

**Što čeka admina:** `gallery_status = 'hidden'` bez `gallery_reviewed_at` (dnevna granica, stari tekst s poveznicom ili ranije odbijena fotografija), otvorene prijave, i fotografije poslane prije galerije (`gallery_consent_text is null`) sa `status = 'new'`. Točno njih, svaku fotografiju jednom, broji `petPhotos` u `admin_attention()`. Nova vidljiva fotografija ima `status = 'new'`, ali ne čeka ništa.
