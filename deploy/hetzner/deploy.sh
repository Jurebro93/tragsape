#!/bin/bash
# Preuzima zadnju verziju grane s GitHuba, gradi je u zasebnoj mapi i tek onda prebacuje
# aplikaciju na nju. Stara verzija radi sve dok nova nije izgrađena i nije prošla provjeru.
# Pokreće ga tragsape-deploy.timer svake dvije minute; `tragsape-deploy --force` gradi odmah.
set -euo pipefail
exec 9>/run/tragsape-deploy.lock
flock -n 9 || exit 0

BASE=/srv/tragsape
REPO=https://github.com/Jurebro93/tragsape.git
BRANCH=$(cat /etc/tragsape/branch)
FORCE=${1:-}

NEW=$(git ls-remote "$REPO" "refs/heads/$BRANCH" | cut -f1)
[ -n "$NEW" ] || { echo "grana $BRANCH nije pronađena"; exit 1; }
CUR=$(cat "$BASE/current/.release" 2>/dev/null || true)
if [ "$FORCE" != "--force" ]; then
  [ "$NEW" = "$CUR" ] && exit 0
  [ "$NEW" = "$(cat "$BASE/failed" 2>/dev/null || true)" ] && exit 0
fi

echo "gradim $NEW"
DIR="$BASE/releases/$NEW"
rm -rf "$DIR"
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
  exit 1
fi
echo "$NEW" > "$DIR/.release"

PREV=$(readlink -f "$BASE/current" 2>/dev/null || true)
ln -sfn "$DIR" "$BASE/current.tmp" && mv -Tf "$BASE/current.tmp" "$BASE/current"
systemctl restart tragsape

for _ in $(seq 1 30); do
  if curl -fsS -m 5 http://127.0.0.1:3000/api/zdravlje > /dev/null; then
    echo "radi $NEW"
    rm -f "$BASE/failed"
    ls -1dt "$BASE"/releases/* | tail -n +4 | xargs -r rm -rf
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
exit 1
