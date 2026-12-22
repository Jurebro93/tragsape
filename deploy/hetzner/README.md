# Poslužitelj na Hetzneru

Jedan Hetzner Cloud poslužitelj (Ubuntu 24.04) s Caddyjem ispred Next.js aplikacije.

- **Postavljanje:** cloud-init pri stvaranju poslužitelja upiše `/etc/tragsape/env` (postavke i tajne; nikad u repozitorij), `/etc/tragsape/branch` i `/etc/tragsape/postavke-token`, klonira repozitorij i pokrene `install.sh`.
- **Deploy:** `tragsape-deploy.timer` svake dvije minute provjeri granu na GitHubu. Nova verzija se gradi u zasebnoj mapi (`/srv/tragsape/releases/<commit>-<vrijeme>`; koji je commit unutra, piše u njezinoj datoteci `.release`), a aplikacija se prebacuje na nju tek kad je izgradnja uspjela i kad su nakon nje prošli `npx tsc --noEmit` i `npm run lint` (od 21. 12. 2026.). Ako izgradnja ili ijedna provjera padne, stara verzija ostaje, commit se upisuje u `/srv/tragsape/failed` i ne pokušava se ponovno dok ne stigne novi commit (ili `tragsape-deploy --force`); greška se vidi u `journalctl -u tragsape-deploy`, u retku „PROVJERA NIJE PROŠLA”. Testovi (`npm test`) se na poslužitelju ne pokreću, jer pišu u bazu, a ondje je baza produkcijska: pokreću se lokalno prije pusha. Ako se nova verzija ne javi na `/api/zdravlje`, vraća se prethodna. Svaka izgradnja je čista i u svojoj mapi, pa nema stare predmemorije kao na Renderu, a ponovna izgradnja iste verzije (`tragsape-deploy --force`) ne dira onu koja radi.
- **Ključ poslužiteljskih akcija:** `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` u `/etc/tragsape/env` mora ostati isti kroz sve izgradnje, inače svaki deploy poništi obrasce u već otvorenim stranicama (korisnik izgubi napisano). Ako ga nema, `deploy.sh` ga prije izgradnje sam stvori i upiše, bez ispisa vrijednosti. Ne mijenja se bez potrebe; pri seljenju na novi poslužitelj može se stvoriti novi.
- **Tajne koje ima samo vlasnik** (Stripe, Resend) upisuju se jednokratnim obrascem `postavke.py` na privremenoj adresi `https://<ip-s-crticama>.sslip.io/<token>`. Ista adresa s `/stanje` pokazuje kraj dnevnika postavljanja i izgradnje.
- **Adresa posjetitelja:** Caddy šalje `X-Real-IP`, pa je `CLIENT_IP_HEADER=x-real-ip`.
- **Samoažuriranje:** nakon svakog uspješnog deploya poslužitelj preuzme nove inačice `deploy.sh`, `postavke.py` i systemd jedinica iz repozitorija (Caddyfile ne).
- **Promjena tajni:** Stripe i Resend ključ te tajni ključ Supabasea (`SUPABASE_SECRET_KEY`, od 15. 12. 2026. novi `sb_secret_`; stari ključevi `anon` i `service_role` su isključeni) mogu se promijeniti obrascem `postavke.py`, a Stripe ključ i webhook tajnu admin upisuje i na `/admin/sustav` (aplikacija ih predaje istom obrascu na `127.0.0.1:8099`; token je zato `root:app 640`). Za ostale postavke stvara se novi poslužitelj (Hetzner API, isti cloud-init), provjeri se na `https://<ip-s-crticama>.sslip.io`, zatim se A zapis za `tragsape.com` u Cloudflareu prebaci na novu adresu, novi poslužitelj ponovno pokrene (da Caddy odmah dobije certifikat), a stari obriše. Tako je napravljeno 14. 12. 2026. (tragsape-2).

## Prebacivanje domene (iskustvo od 10. 12. 2026.)

Caddy pokušava dobiti certifikat za `tragsape.com` čim se pokrene. Dok domena još pokazuje na stari poslužitelj, pokušaji ne uspijevaju i Caddy ih sve rjeđe ponavlja. Nakon promjene DNS-a zato ponovno pokreni poslužitelj (Hetzner API: `POST /servers/{id}/actions/reboot`), pa Caddy certifikat dobije unutar minute. Bez toga je domena 10. 12. oko 15 minuta vraćala grešku HTTPS-a.

## E-mail

- Slanje: Resend, domena `tragsape.com` u regiji EU (Irska); DKIM, SPF (poddomena `send`) i DMARC su u Cloudflareu. Pošiljatelj je `Trag šape <info@tragsape.com>`.
- Prijava i potvrda e-maila: Supabase šalje preko SMTP-a Resenda (`smtp.resend.com:465`, korisnik `resend`); hrvatski predlošci iz `supabase/templates/` upisani su i u produkcijski projekt (Authentication → Email Templates).
- Primanje: Cloudflare Email Routing prosljeđuje `info@tragsape.com` vlasniku.

## Dnevni zakazani posao

`tragsape-cron.timer` svaki dan u 7:15 po hrvatskom vremenu poziva `/api/cron/podsjetnici` na samom poslužitelju, s `CRON_SECRET` iz `/etc/tragsape/env`. Taj poziv šalje godišnje podsjetnike, zakazane poklone, podsjetnike za tragove na Livadi i jednokratnu ponudu Memorijala. Poslužitelj ga sam instalira i uključuje (`self_update` u `deploy.sh`, odnosno `install.sh` na novom poslužitelju); ponovni poziv istog dana ništa ne šalje dvaput. Kad aplikacija ne odgovara (npr. usred prebacivanja na novu verziju) ili javi da nešto nije poslano, poziv se ponavlja do deset puta, svakih 30 sekundi. Zapis zadnjeg pokretanja: `journalctl -u tragsape-cron`.
