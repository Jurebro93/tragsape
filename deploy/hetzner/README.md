# Poslužitelj na Hetzneru

Jedan Hetzner Cloud poslužitelj (Ubuntu 24.04) s Caddyjem ispred Next.js aplikacije.

- **Postavljanje:** cloud-init pri stvaranju poslužitelja upiše `/etc/tragsape/env` (postavke i tajne; nikad u repozitorij), `/etc/tragsape/branch` i `/etc/tragsape/postavke-token`, klonira repozitorij i pokrene `install.sh`.
- **Deploy:** `tragsape-deploy.timer` svake dvije minute provjeri granu na GitHubu. Nova verzija se gradi u zasebnoj mapi (`/srv/tragsape/releases/<commit>`), a aplikacija se prebacuje na nju tek kad je izgradnja uspjela. Ako se nova verzija ne javi na `/api/zdravlje`, vraća se prethodna. Svaka izgradnja je čista, pa nema stare predmemorije kao na Renderu.
- **Tajne koje ima samo vlasnik** (Stripe, Resend) upisuju se jednokratnim obrascem `postavke.py` na privremenoj adresi `https://<ip-s-crticama>.sslip.io/<token>`. Ista adresa s `/stanje` pokazuje kraj dnevnika postavljanja i izgradnje.
- **Adresa posjetitelja:** Caddy šalje `X-Real-IP`, pa je `CLIENT_IP_HEADER=x-real-ip`.
- **Samoažuriranje:** nakon svakog uspješnog deploya poslužitelj preuzme nove inačice `deploy.sh`, `postavke.py` i systemd jedinica iz repozitorija (Caddyfile ne).
- **Promjena postavki:** poslužitelj se ne mijenja ručno. Novi poslužitelj se stvara s novim postavkama i dobiva istu glavnu IP adresu (Primary IP), pa DNS ostaje isti.

## Prebacivanje domene (iskustvo od 10. 12. 2026.)

Caddy pokušava dobiti certifikat za `tragsape.com` čim se pokrene. Dok domena još pokazuje na stari poslužitelj, pokušaji ne uspijevaju i Caddy ih sve rjeđe ponavlja. Nakon promjene DNS-a zato ponovno pokreni poslužitelj (Hetzner API: `POST /servers/{id}/actions/reboot`), pa Caddy certifikat dobije unutar minute. Bez toga je domena 10. 12. oko 15 minuta vraćala grešku HTTPS-a.
