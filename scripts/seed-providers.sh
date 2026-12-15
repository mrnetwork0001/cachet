#!/usr/bin/env bash
# Seed every provider key Cachet supports, as on Onyx since 2026-12-09.
#
#   scripts/seed-providers.sh                    # onyx-1
#   NETWORK=mainnet scripts/seed-providers.sh    # gnoland-1
#
# Keys already in the registry are rejected in simulation and skipped, so a
# rerun only adds what is missing. Each key is fetched fresh from DNS.
set -euo pipefail

exec "$(dirname "$0")/seed-key.sh" \
  gmail.com 20260707 \
  gmail.com 20251104 \
  github.com pf2023 \
  outlook.com selector1 \
  outlook.com selector2 \
  hotmail.com selector1 \
  live.com selector1 \
  yahoo.com s2048 \
  proton.me protonmail \
  proton.me protonmail2 \
  protonmail.com protonmail3 \
  pm.me protonmail3
