#!/usr/bin/env bash
# L28 load run on a loopback scratch stack (MySQL 8 + Redis + backend jar). Never production.
#
#   LOAD_PROFILE=peak200 bash ci/load/run-local.sh            # backend already running on 127.0.0.1:8098
#   LOAD_PROFILE=evening THINK_SCALE=1 bash ci/load/run-local.sh
#
# Steps: guard → reseed players/codes → reset perf digests + Redis commandstats → sampler → k6 (docker, host net)
#        → resources.json + summary.json under $LOAD_RESULTS (default ci/load/results/<profile>-<ts>, git-ignored).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PROFILE="${LOAD_PROFILE:-smoke}"
APP="${PERF_BASE_URL:-http://127.0.0.1:8098}"
SCHEMA="${LOAD_DB_SCHEMA:-cy_e2e_load}"
DB_PORT="${LOAD_DB_PORT:-3316}"
PLAYERS="${LOAD_PLAYERS:-4000}"
OUT="${LOAD_RESULTS:-$ROOT/ci/load/results/$PROFILE-$(date +%Y%m%d-%H%M%S)}"
K6_IMAGE="${K6_IMAGE:-grafana/k6:latest}"

case "$APP" in http://127.0.0.1:*|http://localhost:*) ;; *) echo "LOOPBACK_ONLY: $APP" >&2; exit 2 ;; esac
[[ "$SCHEMA" =~ ^cy_e2e_[A-Za-z0-9_]+$ ]] || { echo "SCRATCH_SCHEMA_ONLY: $SCHEMA" >&2; exit 2; }
mkdir -p "$OUT"; chmod 777 "$OUT"

python3 "$ROOT/ci/load/seed_load.py" --schema "$SCHEMA" --port "$DB_PORT" --players "$PLAYERS" --carol-compat | tee "$OUT/seed.json"
python3 - "$DB_PORT" <<'EOF'
import sys, pymysql
c = pymysql.connect(host="127.0.0.1", port=int(sys.argv[1]), user="root", password="", autocommit=True)
c.cursor().execute("TRUNCATE performance_schema.events_statements_summary_by_digest")
EOF
redis-cli CONFIG RESETSTAT >/dev/null

python3 "$ROOT/ci/load/sample_metrics.py" --out "$OUT/samples.jsonl" --app "$APP" --db-port "$DB_PORT" &
SAMPLER=$!
trap 'kill $SAMPLER 2>/dev/null || true' EXIT

set +e
docker run --rm --network host -v "$ROOT/ci/load/k6:/scripts:ro" -v "$OUT:/out" \
  -e PERF_BASE_URL="$APP" -e PERF_ALLOW_WRITE_LOAD=I_UNDERSTAND_THIS_IS_NOT_PRODUCTION \
  -e LOAD_PROFILE="$PROFILE" -e LOAD_VUS="${LOAD_VUS:-200}" -e THINK_SCALE="${THINK_SCALE:-1}" -e CAROL_SHARE="${CAROL_SHARE:-0.7}" \
  -e PLAYER_OFFSET="${PLAYER_OFFSET:-1}" -e TEAM_OFFSET="${TEAM_OFFSET:-3001}" -e LOAD_L13_PATH="${LOAD_L13_PATH:-}" \
  -e LOAD_OUT=/out/summary.json "$K6_IMAGE" run --quiet /scripts/r17_player_paths.js | tee "$OUT/k6.txt"
K6_RC=${PIPESTATUS[0]}
set -e
kill $SAMPLER 2>/dev/null || true; wait $SAMPLER 2>/dev/null || true
python3 "$ROOT/ci/load/sample_metrics.py" --report --out "$OUT/samples.jsonl" --schema "$SCHEMA" --db-port "$DB_PORT" > "$OUT/resources.json"
echo "results: $OUT (k6 exit $K6_RC; 99 = thresholds crossed)"
exit $K6_RC
