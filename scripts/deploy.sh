#!/usr/bin/env bash
# Deploy Cachet to a Gno.land chain (default: the Onyx testnet).
#
#   scripts/deploy.sh                 # p/dkim, r/cachet, r/edufaucet on onyx-1
#   FUND_FAUCET=5000000 scripts/deploy.sh   # also donate 5 GNOT to edufaucet
#
# Packages are immutable once added, so every step first checks whether the
# path already exists and skips it. Run the Gno tests before anything is sent.
#
# Measured on a local chain (gno 1.8.1, storage price 100 ugnot/byte):
#   p/dkim        ~50M gas,  74 KB storage  ->  ~7.4 GNOT deposit
#   r/cachet     ~107M gas, 112 KB storage  -> ~11.3 GNOT deposit
#   r/edufaucet   ~12M gas,   8 KB storage  ->  ~0.8 GNOT deposit
# so the deployer needs roughly 20 GNOT plus fees and any faucet donation.
set -euo pipefail

CHAIN_ID="${CHAIN_ID:-onyx-1}"
RPC="${RPC:-https://rpc.onyx.testnets.gno.land:443}"
KEY="${KEY:-cachet-deployer}"
ADDR="${ADDR:-g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m}"
PASSWORD_FILE="${PASSWORD_FILE:-$HOME/.cachet/deployer.password}"
FUND_FAUCET="${FUND_FAUCET:-0}" # ugnot to donate to r/edufaucet after deploy
GNOKEY="${GNOKEY:-$(command -v gnokey || echo "$HOME/go/bin/gnokey")}"
GNO="${GNO:-$(command -v gno || echo "$HOME/go/bin/gno")}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DKIM="gno.land/p/$ADDR/dkim"
CACHET="gno.land/r/$ADDR/cachet"
FAUCET="gno.land/r/$ADDR/edufaucet"

query() { # path, data (raw) -> decoded response data or "ERR:<msg>"
  local data
  data="$(printf '%s' "$2" | base64 | tr -d '\n')"
  curl -fsS "$RPC" -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"abci_query\",\"params\":{\"path\":\"$1\",\"data\":\"$data\"}}" |
    python3 -c 'import sys,json,base64
r=json.load(sys.stdin)["result"]["response"]["ResponseBase"]
print("ERR:"+str(r["Error"]) if r.get("Error") else base64.b64decode(r.get("Data") or "").decode())'
}

exists() { [[ "$(query vm/qfile "$1")" != ERR:* ]]; }

balance_ugnot() {
  query "bank/balances/$ADDR" "" | python3 -c 'import sys,re;m=re.search(r"(\d+)ugnot",sys.stdin.read());print(m.group(1) if m else 0)'
}

tx() { # gas-wanted, then gnokey maketx args
  local gas="$1"; shift
  local fee=$(( gas / 1000 * 12 / 10 + 1 )) # min price is 1 ugnot / 1000 gas; 20% over
  "$GNOKEY" maketx "$@" \
    -gas-wanted "$gas" -gas-fee "${fee}ugnot" \
    -chainid "$CHAIN_ID" -remote "$RPC" -broadcast \
    -insecure-password-stdin "$KEY" <"$PASSWORD_FILE"
}

addpkg() { # dir, pkgpath, gas, max-deposit-ugnot
  if exists "$2"; then
    echo "• $2 already exists, skipping"
    return
  fi
  echo "• adding $2"
  tx "$3" addpkg -pkgdir "$1" -pkgpath "$2" -max-deposit "${4}ugnot"
}

[[ -r "$PASSWORD_FILE" ]] || { echo "missing $PASSWORD_FILE" >&2; exit 1; }

echo "Chain $CHAIN_ID via $RPC, deployer $ADDR"
bal="$(balance_ugnot)"
echo "Balance: $bal ugnot"
if (( bal < 22000000 + FUND_FAUCET )); then
  echo "Need about $(( (22000000 + FUND_FAUCET) / 1000000 )) GNOT. Fund $ADDR from the faucet, then rerun." >&2
  exit 1
fi

echo "Running Gno tests…"
(cd "$ROOT/gno" && "$GNO" test ./p/dkim ./r/cachet ./r/edufaucet)

addpkg "$ROOT/gno/p/dkim" "$DKIM" 80000000 9000000
addpkg "$ROOT/gno/r/cachet" "$CACHET" 160000000 14000000
addpkg "$ROOT/gno/r/edufaucet" "$FAUCET" 25000000 1500000

if (( FUND_FAUCET > 0 )); then
  echo "• donating ${FUND_FAUCET}ugnot to edufaucet"
  tx 20000000 call -pkgpath "$FAUCET" -func Donate -send "${FUND_FAUCET}ugnot"
fi

echo
echo "Stats: $(query vm/qeval "$CACHET.StatsJSON()")"
echo "Done. Realm: https://onyx.testnets.gno.land/r/$ADDR/cachet"
