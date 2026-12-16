#!/usr/bin/env bash
# Deploy Cachet to a Gno.land chain (default: the Onyx testnet).
#
#   scripts/deploy.sh                 # p/dkim, r/cachet, r/edufaucet, r/vault, r/escrow on onyx-1
#   FUND_FAUCET=5000000 scripts/deploy.sh   # also donate 5 GNOT to edufaucet
#   NETWORK=mainnet scripts/deploy.sh # the same packages on gnoland-1, same key and paths
#
# Packages are immutable once added, so every step first checks whether the
# path already exists and skips it. Run the Gno tests before anything is sent.
#
# Deployed to onyx-1 on 2026-12-08 (storage price 100 ugnot/byte):
#   p/dkim       ~116M gas,  74 KB storage  ->  ~7.4 GNOT deposit
#   r/cachet      ~90M gas, 112 KB storage  -> ~11.3 GNOT deposit
#   r/edufaucet   ~10M gas,   8 KB storage  ->  ~0.8 GNOT deposit
# Deployed to onyx-1 on 2026-12-15:
#   r/vault       ~41M gas  ->  together with r/escrow about 7.2 GNOT in deposits and fees
#   r/escrow      ~59M gas
# Deposits are capped at 5 GNOT each for r/vault and r/escrow,
# so the deployer needs roughly 30 GNOT plus fees and any faucet donation.
set -euo pipefail

case "${NETWORK:-testnet}" in
  testnet) DEF_CHAIN=onyx-1 DEF_RPC=https://rpc.onyx.testnets.gno.land:443 DEF_WEB=https://onyx.testnets.gno.land ;;
  mainnet) DEF_CHAIN=gnoland-1 DEF_RPC=https://rpc.gno.land:443 DEF_WEB=https://gno.land ;;
  *) echo "NETWORK must be testnet or mainnet" >&2; exit 2 ;;
esac
CHAIN_ID="${CHAIN_ID:-$DEF_CHAIN}"
RPC="${RPC:-$DEF_RPC}"
GNOWEB="${GNOWEB:-$DEF_WEB}"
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
VAULT="gno.land/r/$ADDR/vault"
ESCROW="gno.land/r/$ADDR/escrow"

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

# Mainnet runs the "inert" code-submission policy: addpkg parks the package
# until a package approver enables it (the deposit is charged then).
parked() { query vm/qinertpaths "${1%/*}" | grep -qxF "$1"; }

balance_ugnot() {
  query "bank/balances/$ADDR" "" | python3 -c 'import sys,re;m=re.search(r"(\d+)ugnot",sys.stdin.read());print(m.group(1) if m else 0)'
}

tx() { # gnokey maketx args. Simulates first (free) and pays for measured gas + 10%.
  local out used gas fee
  out="$("$GNOKEY" maketx "$@" -gas-wanted 2000000000 -gas-fee 2000000ugnot \
    -chainid "$CHAIN_ID" -remote "$RPC" -broadcast -simulate only \
    -insecure-password-stdin "$KEY" <"$PASSWORD_FILE" 2>&1)" || { echo "$out" | grep -E "Data:|Error" | head -3 >&2; return 1; }
  used="$(echo "$out" | sed -n 's/^GAS USED: *//p')"
  [[ -n "$used" ]] || { echo "$out" >&2; return 1; }
  gas=$(( used * 11 / 10 ))
  fee=$(( gas / 1000 + 1 )) # min price is 1 ugnot per 1000 gas; the full fee is charged
  echo "  simulated ${used} gas -> wanted ${gas}, fee ${fee}ugnot"
  "$GNOKEY" maketx "$@" \
    -gas-wanted "$gas" -gas-fee "${fee}ugnot" \
    -chainid "$CHAIN_ID" -remote "$RPC" -broadcast -simulate skip \
    -insecure-password-stdin "$KEY" <"$PASSWORD_FILE"
}

addpkg() { # dir, pkgpath, max-deposit-ugnot
  if exists "$2"; then
    echo "• $2 already exists, skipping"
    return
  fi
  if parked "$2"; then
    echo "• $2 already submitted, waiting for a package approver, skipping"
    return
  fi
  echo "• adding $2"
  tx addpkg -pkgdir "$1" -pkgpath "$2" -max-deposit "${3}ugnot"
  # The public RPC balances across nodes that can lag a few blocks; a call
  # simulated against a lagging node fails with "unexpected node". Wait.
  until exists "$2" || parked "$2"; do sleep 3; done
  if ! exists "$2"; then echo "  parked: live once a package approver enables it"; return; fi
  sleep 10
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
(cd "$ROOT/gno" && "$GNO" test ./p/dkim ./r/cachet ./r/edufaucet ./r/vault ./r/escrow)

addpkg "$ROOT/gno/p/dkim" "$DKIM" 9000000
addpkg "$ROOT/gno/r/cachet" "$CACHET" 14000000
addpkg "$ROOT/gno/r/edufaucet" "$FAUCET" 1500000
addpkg "$ROOT/gno/r/vault" "$VAULT" 5000000
addpkg "$ROOT/gno/r/escrow" "$ESCROW" 5000000

if (( FUND_FAUCET > 0 )); then
  echo "• donating ${FUND_FAUCET}ugnot to edufaucet"
  tx call -pkgpath "$FAUCET" -func Donate -send "${FUND_FAUCET}ugnot"
fi

echo
echo "Stats: $(query vm/qeval "$CACHET.StatsJSON()")"
echo "Vault: $(query vm/qeval "$VAULT.StatsJSON()")"
echo "Escrow: $(query vm/qeval "$ESCROW.StatsJSON()")"
echo "Done. Realm: $GNOWEB/r/$ADDR/cachet"
