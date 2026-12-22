# r17 build lanes — shared brief (read fully before working)

Repos: XXsocietyee/chengyin (WeChat mini program chengyinhub-xcx + RuoYi Java backend; PUBLIC — never commit secrets, hosts, phone numbers, member ids or player names; write 线上玩家) and XXsocietyee/chein-app (native iOS app, SwiftUI; must stay in sync with mini program + backend). Read AGENTS.md, chengyinhub-xcx/AGENTS.md and chein-app's AGENTS/README first. Read official WeChat / Skyline / Apple docs before platform decisions and cite them.

## Source of truth
docs/delivery/game-benchmark-1221/SYNTHESIS.md on origin/review/games-1221-synth (roadmap #1–#20, decisions D1–D10) plus detailed reports on origin/review/city-1221-c1..c9 and origin/review/games-1221-g1..g5. Read your items there in full.

## Owner decisions (2026-12-21)
Implement ALL 20 items.
- D1 = C: wrong answer −15, floor 40, cost shown before answering, server-side cooldown.
- D2 = B: foreground location voice now; background/screen-locked later (not now).
- D3: fix mismatched hints now and rework the weakest routes.
- D4: do NOT change music now.
- D5: do NOT change any script/story/narration text in any route (carol included). Only puzzle/hint/reveal/fail-reply data, configuration and code.
- D6 = B: reactive rules in topic JSON `reactive{}`; no new tables.
- D7 = B: scripted messages/calls/letters outside the story text; no AI free chat.
- D8 = B: activity end_date grace ≤ 2 h (configurable) + countdown.
- D9: iPhone keeps ordinary WeChat Pay; no virtual-payment build.
- D10 = B: guard shadow logging only; no radius change, no bans.
- Sales batch 1 belongs to PR #459 — do not duplicate it.

## Branches
- chengyin: `feat/r17-<lane>` from `origin/r16-z25` (the Skyline release line; pages/play runs Skyline, WebView fallback must stay equivalent: `node chengyinhub-xcx/scripts/skyline-webview-equiv.js` → PASS).
- chein-app: `feat/r17-<lane>` from `origin/main`.
- Every player-visible change and every API/contract change lands in BOTH clients in the same lane (SwiftUI, native Apple style, same behaviour and data). Backend stays backward compatible (additive fields, defaults) so old clients keep working.

## Rules
- Minimal, tested changes. Mini program: `node --test` for touched areas + package guard `tests/unit/package-graph-shipped.test.js` (only ~3 KB headroom: put new code in subpackages or reclaim space; never raise the ratchet; lane L07 frees ~3 MB by moving assets to CDN). Backend: mvn tests for touched modules. App: build + unit tests.
- Data/content changes only as `sql/migration_*.sql` or `sql/draft_*.sql`; never touch production.
- Chinese commit messages with fix:/feat:. No deploys, no merges to master/main, no pushes to other lanes' branches.
- Keep working until every item is DONE or BLOCKED with a reason. Do not stop at a partial status.

## Deliver
Push both branches. Write `docs/delivery/r17/<lane>.md` on your chengyin branch: per item status, files, tests run, app changes, SQL drafts, open questions. Finish with a short Chinese summary.
