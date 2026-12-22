#!/bin/bash
# Preuzima zadnju verziju grane s GitHuba, gradi je u zasebnoj mapi i tek onda prebacuje
# aplikaciju na nju. Stara verzija radi sve dok nova nije izgrađena i nije prošla provjere:
# izgradnju, provjeru tipova (tsc), lint i na kraju odgovor na /api/zdravlje.
# Pokreće ga tragsape-deploy.timer svake dvije minute; `tragsape-deploy --force` gradi odmah.
set -euo pipefail
exec 9>/run/tragsape-deploy.lock
flock -n 9 || exit 0

BASE=/srv/tragsape
REPO=https://github.com/Jurebro93/tragsape.git
BRANCH=$(cat /etc/tragsape/branch)
FORCE=${1:-}

# Nakon uspješnog deploya poslužitelj preuzima i nove inačice vlastitih skripti i servisa iz repozitorija,
# pa promjena u deploy/hetzner/ ne traži novi poslužitelj. Caddyfile se ne dira (ima adresu i token poslužitelja).
self_update() {
  local src="$1" changed=0
  [ -d "$src" ] || return 0
  cmp -s "$src/postavke.py" /usr/local/lib/tragsape/postavke.py || { install -m 755 "$src/postavke.py" /usr/local/lib/tragsape/postavke.py; systemctl restart tragsape-postavke || true; }
  for unit in tragsape.service tragsape-deploy.service tragsape-deploy.timer tragsape-postavke.service tragsape-cron.service tragsape-cron.timer; do
    [ -f "$src/$unit" ] || continue
    cmp -s "$src/$unit" "/etc/systemd/system/$unit" || { install -m 644 "$src/$unit" "/etc/systemd/system/$unit"; changed=1; }
  done
  [ "$changed" = 1 ] && systemctl daemon-reload
  # Dnevni posao (podsjetnici, pokloni, ponude) mora biti uključen i nakon zamjene poslužitelja.
  if [ -f /etc/systemd/system/tragsape-cron.timer ] && ! systemctl is-enabled --quiet tragsape-cron.timer; then
    systemctl enable --now tragsape-cron.timer || true
  fi
  # Aplikacija (grupa app) smije pročitati token lokalnog obrasca, da admin može upisati Stripe ključ (admin → Stanje sustava).
  if [ -f /etc/tragsape/postavke-token ]; then chown root:app /etc/tragsape/postavke-token && chmod 640 /etc/tragsape/postavke-token || true; fi
  cmp -s "$src/deploy.sh" /usr/local/bin/tragsape-deploy || install -m 755 "$src/deploy.sh" /usr/local/bin/tragsape-deploy
  return 0
}

# Oznake poslužiteljskih akcija ovise o ključu koji Next inače stvara iznova pri svakoj izgradnji, pa bi svaki
# deploy poništio obrasce u već otvorenim stranicama. Zato je ključ stalan: jednom se stvori na poslužitelju i
# upiše u /etc/tragsape/env, koji čitaju i izgradnja i aplikacija pri radu. Vrijednost se nigdje ne ispisuje.
ensure_actions_key() {
  local file="$1"
  grep -qE '^NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=.+' "$file" && return 0
  local key
  key=$(openssl rand -base64 32)
  [ -n "$key" ] || return 1
  # Zadnji redak bez novog retka ne smije se spojiti s ključem.
  [ -z "$(tail -c1 "$file")" ] || echo >> "$file"
  echo "NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=$key" >> "$file"
  echo "stvoren je stalan ključ poslužiteljskih akcija"
}

# Javlja aplikaciji koja i dalje radi da nova verzija nije objavljena, a ona pošalje e-mail na info@tragsape.com
# (jednom po commitu). Šalju se samo oznaka commita i korak koji je pao, nikad zapis izgradnje. Tajna ide kroz
# ulaz naredbe, da se ne vidi u popisu procesa. Zove se tek kad je sve ostalo gotovo i ne smije utjecati na
# deploy: ishod se zanemaruje, a pokušaj traje najviše minutu.
notify_failure() {
  timeout 60 sudo -u app -H bash -c "set -a; . /etc/tragsape/env; set +a
    [ -n \"\${CRON_SECRET:-}\" ] || exit 0
    printf 'Authorization: Bearer %s\n' \"\$CRON_SECRET\" |
      curl -fsS -m 20 --retry 5 --retry-delay 3 --retry-connrefused --retry-max-time 40 -H @- \\
        -H 'Content-Type: application/json' -d '{\"commit\":\"$NEW\",\"step\":\"$1\"}' \\
        http://127.0.0.1:3000/api/cron/deploy" > /dev/null 2>&1 < /dev/null || true
}

NEW=$(git ls-remote "$REPO" "refs/heads/$BRANCH" | cut -f1)
[ -n "$NEW" ] || { echo "grana $BRANCH nije pronađena"; exit 1; }
CUR=$(cat "$BASE/current/.release" 2>/dev/null || true)
if [ "$FORCE" != "--force" ]; then
  [ "$NEW" = "$CUR" ] && exit 0
  [ "$NEW" = "$(cat "$BASE/failed" 2>/dev/null || true)" ] && exit 0
fi

echo "gradim $NEW"
ensure_actions_key /etc/tragsape/env || echo "UPOZORENJE: ključ poslužiteljskih akcija nije upisan, otvoreni obrasci prestaju raditi nakon ovog deploya"
# Svaka izgradnja ima svoju mapu, pa `--force` na istom commitu ne dira verziju koja upravo radi.
# Koji je commit u mapi, piše u njezinoj datoteci .release.
DIR="$BASE/releases/$NEW-$(date +%s)"
if ! sudo -u app -H bash -c "set -euo pipefail
  export PATH=/opt/node/bin:\$PATH
  git clone -q --depth 1 --branch '$BRANCH' '$REPO' '$DIR'
  cd '$DIR'
  set -a; . /etc/tragsape/env; set +a
  npm ci --include=dev --no-audit --no-fund
  npm run build"; then
  echo "$NEW" > "$BASE/failed"
  rm -rf "$DIR"
  echo "izgradnja nije uspjela, ostaje $CUR"
  notify_failure izgradnja
  exit 1
fi

# Provjere prije prebacivanja: tipovi i lint. Idu nakon izgradnje, jer izgradnja stvara tipove ruta
# (.next/types) koje tsc treba. Ako ijedna padne, stara verzija ostaje, a greška je u ovom zapisu
# (journalctl -u tragsape-deploy). Testovi se ovdje NE pokreću: pišu u bazu, a baza na poslužitelju
# je produkcijska.
for check in "npx tsc --noEmit" "npm run lint"; do
  echo "provjera: $check"
  if ! sudo -u app -H bash -c "set -euo pipefail
    export PATH=/opt/node/bin:\$PATH
    cd '$DIR'
    $check"; then
    echo "$NEW" > "$BASE/failed"
    rm -rf "$DIR"
    echo "PROVJERA NIJE PROŠLA ($check), nova verzija se ne objavljuje, ostaje $CUR"
    case "$check" in *tsc*) notify_failure tipovi ;; *) notify_failure lint ;; esac
    exit 1
  fi
done
echo "$NEW" > "$DIR/.release"

PREV=$(readlink -f "$BASE/current" 2>/dev/null || true)
ln -sfn "$DIR" "$BASE/current.tmp" && mv -Tf "$BASE/current.tmp" "$BASE/current"
systemctl restart tragsape

for _ in $(seq 1 30); do
  if curl -fsS -m 5 http://127.0.0.1:3000/api/zdravlje > /dev/null; then
    echo "radi $NEW"
    rm -f "$BASE/failed"
    # Ostaju tri zadnje mape; ona koja radi i ona prije nje ne brišu se ni ako su starije.
    ls -1dt "$BASE"/releases/* | tail -n +4 | { grep -vxF -e "$DIR" -e "${PREV:-$DIR}" || true; } | xargs -r rm -rf
    self_update "$DIR/deploy/hetzner"
    exit 0
  fi
  sleep 2
done

echo "nova verzija se ne javlja, vraćam prethodnu"
echo "$NEW" > "$BASE/failed"
if [ -n "$PREV" ] && [ -d "$PREV" ]; then
  ln -sfn "$PREV" "$BASE/current.tmp" && mv -Tf "$BASE/current.tmp" "$BASE/current"
  systemctl restart tragsape
fi
notify_failure pokretanje
exit 1
