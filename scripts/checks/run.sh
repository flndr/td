#!/bin/sh
# Runs every browser check of the game at 390 x 590, 360 x 520 and 390 x 760, one after the other, and prints one
# line per check and size (its verdict line) and a total. Builds and serves nothing: see README.md.
#
#   sh scripts/checks/run.sh <port of the QA build> <port of the published build> [address of the assembled site]
#   sh scripts/checks/run.sh 8966 8967 http://127.0.0.1:8947/td/
#
# Without the site's address site-game.cjs is skipped. Screenshots go to CHECK_SHOTS, the full output of each run
# to CHECK_LOGS (both default to folders under the system temp directory). Exit status: 0 when every check passed.
QA_PORT=${1:?usage: run.sh <qa port> <published port> [site address]}
PUB_PORT=${2:?usage: run.sh <qa port> <published port> [site address]}
SITE=${3:-}
DIR=$(cd "$(dirname "$0")" && pwd)
TMP=${TMPDIR:-/tmp}
CHECK_SHOTS=${CHECK_SHOTS:-$TMP/bfg-checks}
CHECK_LOGS=${CHECK_LOGS:-$TMP/bfg-checks-logs}
export CHECK_SHOTS
mkdir -p "$CHECK_SHOTS" "$CHECK_LOGS"

for p in "$QA_PORT" "$PUB_PORT"; do
  if ! curl -s -o /dev/null "http://localhost:$p/index.html"; then echo "nothing answers on port $p: serve the builds first (README.md)"; exit 2; fi
done

pass=0; fail=0; skip=0
for check in play drag zoom elements foes pubsmoke site-game; do
  for size in "390 590" "360 520" "390 760"; do
    tag="$check $(echo "$size" | tr ' ' x)"
    log="$CHECK_LOGS/$check-$(echo "$size" | tr ' ' x).log"
    if [ "$check" = site-game ] && [ -z "$SITE" ]; then
      printf '%-22s skipped (no site address)\n' "$tag"; skip=$((skip + 1)); continue
    fi
    PORT=$QA_PORT PUB_PORT=$PUB_PORT SITE=$SITE timeout 900 node "$DIR/$check.cjs" $size > "$log" 2>&1
    code=$?
    verdict=$(tail -n 1 "$log")
    if [ $code -eq 0 ] && [ "$verdict" = "ALL OK" ]; then pass=$((pass + 1)); else fail=$((fail + 1)); fi
    case "$verdict" in "ALL OK"|FAILED*) ;; *) verdict="no verdict (exit $code)";; esac
    printf '%-22s %s\n' "$tag" "$verdict"
  done
done
echo "total: $pass passed, $fail failed, $skip skipped (logs in $CHECK_LOGS, screenshots in $CHECK_SHOTS)"
[ $fail -eq 0 ]
