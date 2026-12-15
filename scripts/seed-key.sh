#!/usr/bin/env bash
# Register a provider's DKIM key in r/cachet as "seeded" (admin only).
#
#   scripts/seed-key.sh yahoo.com s2048 [more domain selector pairs...]
#   NETWORK=mainnet scripts/seed-key.sh ...   # on gnoland-1
#
# The TXT record is fetched fresh over DNS-over-HTTPS. Each SeedKey call is
# simulated first (free; the realm rejects a malformed key there) and then
# broadcast with the measured gas + 10%.
set -euo pipefail

case "${NETWORK:-testnet}" in
  testnet) DEF_CHAIN=onyx-1 DEF_RPC=https://rpc.onyx.testnets.gno.land:443 ;;
  mainnet) DEF_CHAIN=gnoland-1 DEF_RPC=https://rpc.gno.land:443 ;;
  *) echo "NETWORK must be testnet or mainnet" >&2; exit 2 ;;
esac
CHAIN_ID="${CHAIN_ID:-$DEF_CHAIN}"
RPC="${RPC:-$DEF_RPC}"
KEY="${KEY:-cachet-deployer}"
ADDR="${ADDR:-g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m}"
PASSWORD_FILE="${PASSWORD_FILE:-$HOME/.cachet/deployer.password}"
GNOKEY="${GNOKEY:-$(command -v gnokey || echo "$HOME/go/bin/gnokey")}"
CACHET="gno.land/r/$ADDR/cachet"

(( $# >= 2 && $# % 2 == 0 )) || { echo "usage: $0 domain selector [domain selector ...]" >&2; exit 2; }

fetch_txt() { # name -> concatenated TXT strings (follows CNAMEs)
  curl -fsS "https://dns.google/resolve?name=$1&type=TXT" | python3 -c '
import json, sys
d = json.load(sys.stdin)
print("".join(a["data"].replace("\" \"", "").strip("\"") for a in d.get("Answer", []) if a.get("type") == 16))'
}

call() { # extra gnokey args...
  "$GNOKEY" maketx call -pkgpath "$CACHET" -chainid "$CHAIN_ID" -remote "$RPC" -broadcast \
    -insecure-password-stdin "$@" "$KEY" <"$PASSWORD_FILE"
}

while (( $# )); do
  domain="$1" selector="$2"; shift 2
  txt="$(fetch_txt "$selector._domainkey.$domain")"
  if [[ "$txt" != *"p="* ]]; then
    echo "✗ $domain/$selector: no key record in DNS, skipped" >&2
    continue
  fi
  out="$(call -func SeedKey -args "$domain" -args "$selector" -args "$txt" \
    -gas-wanted 200000000 -gas-fee 200000ugnot -simulate only 2>&1)" || {
    echo "✗ $domain/$selector: simulation failed: $(echo "$out" | grep -m1 -E '^Data:|panic')" >&2
    continue
  }
  used="$(echo "$out" | sed -n 's/^GAS USED: *//p')"
  gas=$(( used * 11 / 10 )); fee=$(( gas / 1000 + 1 ))
  res="$(call -func SeedKey -args "$domain" -args "$selector" -args "$txt" \
    -gas-wanted "$gas" -gas-fee "${fee}ugnot" -simulate skip 2>&1)" || {
    echo "✗ $domain/$selector: broadcast failed: $(echo "$res" | grep -m1 -E '^Data:')" >&2
    continue
  }
  echo "✓ $domain/$selector  gas $used, $(echo "$res" | sed -n 's/^STORAGE FEE: *//p') deposit, tx $(echo "$res" | sed -n 's/^TX HASH: *//p')"
  sleep 3
done
