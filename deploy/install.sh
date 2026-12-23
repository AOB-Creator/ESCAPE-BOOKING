#!/bin/sh
# One-time setup of a fresh Ubuntu 22.04/24.04 VPS: Docker, firewall, automatic security updates.
# Run as root:  sh deploy/install.sh
set -eu
apt-get update
apt-get install -y ca-certificates curl git ufw unattended-upgrades
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable
dpkg-reconfigure -f noninteractive unattended-upgrades
timedatectl set-timezone Asia/Tashkent || true
echo "Ready. Next: cd deploy && cp .env.example .env && nano .env && docker compose up -d --build"
