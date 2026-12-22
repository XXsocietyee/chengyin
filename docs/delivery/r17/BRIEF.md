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

## Wave 2 lanes (added 2026-12-22): L17–L24
The integrator merges feat/r17-L01 … feat/r17-L24 (not only L01–L16). Wave-2 lanes cover every P0/P1/P2 in the 9 product reports (origin/review/city-1221-c1..c9) and the 5 benchmark reports that the top-20 lanes do not already cover (local review reports are handled by local lanes, not here) — check the other lanes' scope in this file's roadmap mapping before starting, and skip anything a wave-1 lane owns:
L01 #1 #2 · L02 #14 · L03 #3 · L04 #4 · L05 #5 · L06 #6 · L07 #7 · L08 #8 · L09 #9 #10 · L10 #11 #15 · L11 #12 #13 · L12 #16 D8 D10 · L13 #17 · L14 #18 · L15 #19 · L16 #20 + extras.

## Owner rule — new pages (added 2026-12-22, binding on every lane and the integrator)
- A NEW page (new entry in chengyinhub-xcx/app.json pages/subpackages, or a new iOS screen/route) needs the owner's explicit approval. No r17 lane has that approval.
- Lanes: do not add new pages; put the content in an existing page/sheet, or leave it as a proposal in your report.
- Integrator: if a lane branch adds an app.json page route (e.g. pages/topic/routes from L17), merge the rest but keep the new route OUT (revert just that part), and list it under "Owner decisions needed" in INTEGRATION.md.

## Self-check standard (every lane, before reporting DONE) — added 2026-12-22
1. Owner decisions D1–D10 respected: no script/story text change (D5), no music change (D4), ordinary pay on iPhone (D9), no new pages, earlier owner decisions not reversed (e.g. 「开始游戏」 stays off the purchase reveal; the retired medal screen stays retired).
2. New behaviour that needs config/SQL defaults OFF until the owner runs that SQL.
3. Old clients (live mini-program build, chein-app main) keep working against the new backend (e.g. plain answers still accepted).
4. Every write endpoint checks owner/scope; idempotent; transactions correct; prices shown before anything is charged.
5. Both clients (mini program + chein-app) consume every new API field identically; iPhone purchase paths work for every new price.
6. Skyline rules: no root-portal for tappable UI, no min()/max() for sizes, no position:fixed inside scroll-view, unique wx:key, no overflow-y:auto scroll panels (use scroll-view), overlays that must cover the story proven to draw above it on Skyline, no unverified CSS-variable tricks on shared icons; scripts/skyline-webview-equiv.js --base origin/r16-z25 PASS.
7. Package ratchet A3 + main-package guard + pages/play 25 KB headroom never raised; full unit suite green except the known float test P1-7.
8. Network edge cases: a failed load never leaves a permanent "don't submit" state; offline caches are bounded.
9. Tests for every behaviour change; docs/delivery/r17/<lane>.md gets a "Self-check" section listing items 1–8 as PASS / FIXED / N/A with evidence.
