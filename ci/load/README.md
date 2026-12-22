# ci/load — r17 player-path load test (L28)

A reproducible k6 suite for the hot player paths, run against a **loopback scratch stack** (MySQL 8 + Redis + the backend jar).
It never targets production: the k6 script refuses production hosts and non-loopback targets (a remote scratch host only when
`PERF_ALLOW_REMOTE_SCRATCH` names that exact host; `k6/guard.js`, tested by `node --test ci/load/guard.test.mjs`), and it will not start unless
`PERF_ALLOW_WRITE_LOAD=I_UNDERSTAND_THIS_IS_NOT_PRODUCTION` is set. The seed refuses anything that is not a loopback `cy_e2e_*`
schema. Thresholds come from `ci/perf/manifest.json`: read p95/p99 300/800 ms, write 800/2000 ms, business errors under 0.5%.

| File | What it does |
|---|---|
| `k6/r17_player_paths.js` | Player runs (login → route start → stations → finale) and team runs; profiles `smoke`, `peak200`, `evening`, `team` |
| `k6/guard.js` | Target guard used by `setup()`: production domains blocked, loopback only unless the exact scratch host is named, write lock |
| `seed_load.py` | Seeds synthetic players, paid self-play passes, the kit topic, the team activity and SMS codes; idempotent |
| `sample_metrics.py` | Samples the Druid pool, Redis and MySQL every 5 s; `--report` adds top statement digests and Redis commandstats |
| `run-local.sh` | Guard → seed → reset digests → sampler → k6 (docker, host network) → `resources.json` + `summary.json` |
| `application-load.properties` | Backend overlay: loopback, scratch schema, Redis db 9, Druid console on 127.0.0.1 only |

## Paths covered

| Path | Endpoints |
|---|---|
| login | `POST /api/login/phone`, the real SMS gate (seeded code; distinct `X-Real-IP` per player from loopback) |
| route session start | `GET /api/play/nodes` (creates `topic_route_session`), `content-manifest`, `route-state` |
| story / chapter fetch | `nodes` (chapters and blocks), `content-manifest`, `route-state` polling |
| arrival | `GET /api/play/action-context` then `POST /api/play/arrive` (first arrival inside the 300 m fence) |
| advanced kit start / submit | `POST /api/play/advanced/start`, `/action`: carol photo kit (author-allowed skip), branch `CHOOSE`, kit-route `FLIP_COIN`, `GET /advanced/state` |
| answer | `POST /api/play/answer`: about 30% wrong first, then right |
| help / hints | `GET /api/play/help`, `POST /api/play/help/use` (hint ladder) |
| analytics ingest (L04) | `POST /api/analytics/events/batch`: `play_start`, `play_arrive_success`, `stage_enter`, `hint_open`, `wrong_answer`, `mission_complete`, `route_finish` |
| reactive lines (L13) | `LOAD_L13_PATH=/api/...` once L13 lands (GET with `topicId`); `companionLine` meanwhile |
| finale / share grid | `GET /api/play/ending`, `/api/play/player-journey/report` (run report + rank), `route_finish` |
| team runs | `POST /api/team/create` → 3 × `/join` → `/info`, then each member plays the kit route |

L09 scoring and cooldown (the −15 wrong-answer cost and the server cooldown) flow through `play/answer` and `advanced/action`.
Once L09 lands, the wrong-first share already exercises them, and `allowMsg` treats cooldown refusals as expected outcomes.

## Run it

```bash
# 1. scratch MySQL 8 + Redis (loopback)
docker run -d --name cy-mysql -p 127.0.0.1:3316:3306 -e MYSQL_ALLOW_EMPTY_PASSWORD=yes mysql:8.0 \
  --character-set-server=utf8mb4 --max-connections=500 --slow-query-log=1 --long-query-time=0.05
redis-server --port 6379 --daemonize yes
# 2. schema + the public carol seed (applied files in sql/xmas-*), utf8mb4 client
python3 scripts/e2e/build_schema.py --schema cy_e2e_load --port 3316 --keep-going
for f in sql/xmas-seed-parts-20261210/*.sql sql/xmas-script-20261212-applied/*.sql \
         sql/xmas-routes-20261212-applied/part-[1-4]*.sql sql/xmas-routes-20261213-applied/*.sql \
         sql/xmas-narration-20261213-applied/*.sql sql/draft_20261210_xmas_list_for_sale.sql \
         sql/applied_20261213_xmas_sale_open.sql; do
  docker exec -i cy-mysql mysql --default-character-set=utf8mb4 cy_e2e_load < "$f"; done
# 3. backend jar on 127.0.0.1:8098 with per-run random secrets
mvn -q -DskipTests package
CHENGYIN_JWT_SECRET=$(openssl rand -hex 32) CHENGYIN_WITHDRAWAL_PII_KEY=$(openssl rand -base64 32) \
CHENGYIN_WXMINI_SECRET=x CHENGYIN_WXPAY_APIV3_KEY=x CHENGYIN_DRUID_PASSWORD=loadtest CHENGYIN_DB_PASSWORD= \
  java -jar chengyinhub-admin/target/chengyinhub-admin.jar \
  --spring.config.additional-location=file:ci/load/application-load.properties &
# 4. run a profile (results under ci/load/results/, git-ignored)
LOAD_PROFILE=smoke THINK_SCALE=0 bash ci/load/run-local.sh
LOAD_PROFILE=peak200 bash ci/load/run-local.sh
LOAD_PROFILE=evening bash ci/load/run-local.sh
```

Profiles:

- `peak200`: 200 players on the road at once. Ramp 2 min, hold 6 min.
- `evening`: carol-style evening arrivals, about 20× compressed. Arrivals rise from 16:00 to a dusk peak of 6 new players/s, while 6 teams/min assemble.
- `team`: 50 four-player teams.
- `THINK_SCALE`: scales walking and reading pauses (`0` = pure throughput).

Each player is used once per run. `run-local.sh` reseeds and clears the players' run facts before every run.

`build_schema.py` currently refuses r16-z25 because of one unclassified draft, `sql/draft_20261220_match_fail_reply_count_neutral.sql` (`UNMANAGED_SQL_LOCATION`). Until that file is classified, run it through a wrapper that drops only that `sql/draft_*` inventory problem. L28.md shows the wrapper.

## Known limits

- k6, MySQL and the JVM share one 4-core box, so absolute latencies are pessimistic. Use the numbers to find bottlenecks, not as a capacity claim (see the environment boundary in `ci/perf/README.md`).
- The photo AI check, WeChat content security and WeChat Pay are external channels and are not exercised. The carol photo kit runs its author-allowed skip path, and passes are seeded rows.
- `--carol-compat` removes the carol `endings[].when HAS_TAG` condition in the scratch database only, because r16-z25 `ThemeRuntimeConfig` rejects it (L28 finding F1).
