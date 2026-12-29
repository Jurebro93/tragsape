#!/bin/bash
# Prvo postavljanje Hetzner poslužitelja za Trag šape (Ubuntu 24.04). Pokreće ga cloud-init
# jednom, kao root, iz klona repozitorija. Prije toga cloud-init upisuje /etc/tragsape/env
# (postavke i tajne aplikacije), /etc/tragsape/branch i /etc/tragsape/postavke-token, a dok je
# repozitorij privatan i /etc/tragsape/deploy-key (vidi README, „Privatan repozitorij").
set -euxo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
NODE_VERSION=22.22.0
export DEBIAN_FRONTEND=noninteractive

# 4 GB swapa: izgradnja Next.js aplikacije zna nakratko trebati više od 4 GB RAM-a.
if [ ! -f /swapfile ]; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi

apt-get update
apt-get install -y git openssh-client curl ufw python3 debian-keyring debian-archive-keyring apt-transport-https gnupg unattended-upgrades

# Node.js, točna inačica kao na Renderu, s provjerom potpisa datoteke (SHA-256).
cd /tmp
curl -fsSLO "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-x64.tar.xz"
curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt" | grep " node-v$NODE_VERSION-linux-x64.tar.xz\$" | sha256sum -c -
rm -rf /opt/node && mkdir -p /opt/node
tar -xJf "node-v$NODE_VERSION-linux-x64.tar.xz" -C /opt/node --strip-components=1
ln -sf /opt/node/bin/node /usr/local/bin/node && ln -sf /opt/node/bin/npm /usr/local/bin/npm

# Caddy (HTTPS s automatskim Let's Encrypt certifikatima), iz službenog repozitorija.
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
apt-get update && apt-get install -y caddy

id app >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin app
mkdir -p /srv/tragsape/releases && chown -R app:app /srv/tragsape
chown root:app /etc/tragsape/env && chmod 640 /etc/tragsape/env
chown root:app /etc/tragsape/postavke-token && chmod 640 /etc/tragsape/postavke-token

install -m 755 "$HERE/deploy.sh" /usr/local/bin/tragsape-deploy
mkdir -p /usr/local/lib/tragsape && install -m 755 "$HERE/postavke.py" /usr/local/lib/tragsape/postavke.py
install -m 644 "$HERE"/tragsape.service "$HERE"/tragsape-deploy.service "$HERE"/tragsape-deploy.timer "$HERE"/tragsape-postavke.service "$HERE"/tragsape-cron.service "$HERE"/tragsape-cron.timer /etc/systemd/system/

IP=$(curl -fsS http://169.254.169.254/hetzner/v1/metadata/public-ipv4)
TEST_HOST="${IP//./-}.sslip.io"
TOKEN=$(cat /etc/tragsape/postavke-token)
sed -e "s/__TEST_HOST__/$TEST_HOST/" -e "s/__TOKEN__/$TOKEN/" "$HERE/Caddyfile.tmpl" > /etc/caddy/Caddyfile

ufw default deny incoming && ufw default allow outgoing
ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp
ufw --force enable

systemctl daemon-reload
systemctl enable --now tragsape-postavke caddy
systemctl reload caddy
tragsape-deploy --force
systemctl enable tragsape tragsape-deploy.timer tragsape-cron.timer
systemctl start tragsape-deploy.timer tragsape-cron.timer
echo "POSTAVLJANJE GOTOVO"
