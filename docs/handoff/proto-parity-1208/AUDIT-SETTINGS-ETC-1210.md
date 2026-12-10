# AUDIT · SETTINGS-ETC (2026-12-10)

Lane SETTINGS-ETC: everything the player touches on pages/play and pages/playkit outside the games themselves.
That means settings, the top bar and tools sheet, the bag, the clue / record / list sheets, the share card, walk mode and 边走边听, the progress counter, back and quit, resume after onHide/onShow, the chapter list, story flow, arrival, photo states and the end screens.

- Base: `origin/master` b7492893.
- Prototype: `origin/design/prototype-web:prototype/web/mp.html`. Line numbers below are mp.html lines.
- MP paths are relative to `chengyinhub-xcx/`.
- This inventory was written **before** any fix, by reading code only. The fix PR adds the "Fixed by" column in the PR body.

## Reference frames

`settings-etc/proto/<look>-<state>.jpg` holds prototype stills at 390×844 for each of the 4 looks:

- read
- tools
- settings
- bag
- record
- clues
- evidence
- rewards
- hints
- cast
- quit
- map
- walk
- share

`settings-etc/strips/<look>-<state>.jpg` is a slow-motion strip for each state: 6 frames, 80 ms apart, from 0 to 400 ms after opening.

The capture script is `settings-etc/cap-proto.js`. It runs in headless Chromium, with three r128 loaded from npm because the CDN is blocked. The `read` stills were taken during the chapter-opening cinematic, so they are not a top-bar reference.

Status legend: **MATCH**, **DIFF**, **MISSING**, **OWNER** (an owner-approved deviation, left as is) and **N/A**.



Read-only. Base: local HEAD b7492893 (= origin/master here; #308 not yet in this checkout).
Proto = scratchpad/proto/prototype/web/mp.html. MP paths relative to chengyinhub-xcx/.
Reference frames already in scratchpad/frames/<look>-{tools,settings,quit,read,...}.png (390x844).

### Table

| # | Item | Prototype (mp.html) | Mini-program (file:line) | Status | Note / exact proto value |
|---|---|---|---|---|---|
| 1 | Settings sheet: kicker 设置, h2 游玩设置, 4 toggles + 好的 | 7160-7164 | pages/playkit/components/proto-sheets/build.js:113-124, index.wxml:26 | MATCH | labels/subs match; whole row taps |
| 2 | Toggle switch size | .tg 46x28, knob 24, left/top 2, +18px (1079-1081) | proto-sheets/index.wxss .ps__tg 88x54, knob 46, +35rpx | MATCH | |
| 3 | Toggle ON colour | `.tg.on{background:#34C759}` (1081) | proto-sheets/index.wxss `.ps__tg.is-on{background:var(--cy-comp-switch-on)}` = #0E9E73 (style/tokens.wxss:525) | DIFF | Tools sheet switch is #34C759 (proto-rows.wxss:11): two different greens on sibling sheets |
| 4 | Toggle knob easing | `transform .25s cubic-bezier(.3,1.4,.5,1)` (1080) | `.25s var(--cy-ease-spring)` = cubic-bezier(.2,1.4,.5,1) (tokens.wxss:413) | DIFF | small |
| 5 | 动态效果 toggle, persisted | toggles #ph.reduced, no toast | index.js:8472-8476 writeReducedMotion + cyToast | DIFF (minor) | MP adds a toast; proto has none |
| 6 | 大字号 toggle, persisted, applied at once | #ph.big, .ln 19.5px | utils/theme-backpack.js:303-307; reading-big.js; proto-rows.wxss:34-37 (37.5rpx) | MATCH | |
| 7 | 角色语音 toggle | S.voice, sub `<char> 开口说话` | build.js:121 → toggleNarration | DIFF (minor) | same pref the tools sheet calls 旁白; shown even when narrationAvailable=false (tools hides 旁白 then); sub reads `开口说话` with no name |
| 8 | 背景音乐 toggle in settings | toast '（演示）配乐已开'/'配乐已关' | index.js:4715-4723, no toast | DIFF (accept) | proto toast is a demo string |
| 9 | Tools sheet audrow (背景音乐 / 旁白) at the top | 8386-8389, .audrow 2092-2097 | index.wxml:525-535 .tsh-shelf; proto-rows.wxss:16-19 (order -9) | MATCH | 52x32 switch, #34C759, .32s cubic-bezier(.3,1.5,.4,1) all match |
| 10 | 旁白 row always present | SND.voice uses device TTS | index.wxml:530 wx:if narrationAvailable | DIFF (accept) | no TTS in MP; only author voice |
| 11 | 背景音乐 row when theme has no music | always on | index.wxml:525 `.drow.is-off` (opacity .42) but switch still toggles | DIFF (minor) | toggling writes the pref and does nothing audible |
| 12 | toolx rows: 暂停 / 切换章节 / 旅程手记 / 权益·入场码 / 足迹 / 到点提醒 / 同路的人 | 8398-8407 | index.wxml rows data-t c2..c8; proto-rows.wxss:22-29 | MATCH | order matches |
| 13 | h2 = theme name after 同路的人, then a plain .row list | 7146-7149; frame stardust-tools.png shows h2 「一猫三主」 | tools-sheet/index.wxml:4 passes no title; `title` prop unused (index.js:35) | DIFF (lead r7 decision) | proto-rows.wxss:20 says "no second section". The frame contradicts that. Lead must decide |
| 14 | List row order | 人物表, 提示, 本局线索, 证据卡, 各站奖励, 背包与任务, **我的游玩记录**, 设置, 回到主题列表 | index.wxml:410 我的游玩记录 has no data-t (order 0), so it renders first in the group, before 人物表 | DIFF | move it just before 设置 |
| 15 | Row subtitles | 提示: next stop name / '没有进行中的站'; 本局线索: 'N 条'; 各站奖励: 'done / total'; 回到主题列表: none | 提示 '到站答题时，一次一条'; 本局线索 '你已经知道的'; 各站奖励 '已完成 N 站'; leave '进度会保存在这一站' | DIFF (minor) | 证据卡 'N 张' MATCH |
| 16 | Row tap: close tools, open target after 220 ms | 7148 `v.close(); setTimeout(fn, 220)` | openPSheet uses animated _toolsClose (index.js:3313) but 27 sites set `sessionToolsOpen:false` directly (e.g. index.js:4070 clueDrawer, cast-play.js:423, evidence-cards.js:28, 8483-8487 lead rows, 3315) | DIFF | the tools sheet is removed by wx:if with no out-animation, and the next sheet appears at once |
| 17 | 设置 row opens a separate sheet | settings() via 220 ms | tools-sheet/index.js:56-59 → openPSheet('settings') | MATCH (timing see #16) | |
| 18 | leaveConfirm pop | 4796 kicker 暂停, 回到主题列表？, ghost 留在故事里 / 回到主题 | rd-back: play-look.js:346-353 + index.wxml:2085 (proto-pop); tools: tools-sheet/index.js:48-54 modal.show (kicker rendered by modal-host index.js:65) | MATCH text / DIFF path | two different exits. The tools path skips `leavePop.leaving`, which exists to stop the back-guard eating navigateBack (play-look.js:350). Unverified on device |
| 19 | Progress pill | dn/real.length, bar scaleX, 800 12px, h26, --acc bar (643-644, 4785-4786) | index.wxml:201 doneCount/total, wx:if total>0; index.wxss:2327-2328 | MATCH | MP adds a .9s transition on the bar (play-stage.wxss:145), proto has none (minor) |
| 20 | Bag badge count | clues+photos, `.cb__n:empty` hides 0 (631-632) | index.wxml:219 `{{themeBag.items.length + themeBag.clues.length}}` | DIFF (bug risk) | `.length` on nested arrays; themeBag.items is patched by path (theme-backpack.js:413). `themeBag.counts.{items,clues}` already exists for exactly this (theme-backpack.js:36-41,110) |
| 21 | Badge geometry | 17px, -3px, r9, 800 10px | theme-backpack.wxss:112 33rpx/-6rpx/17rpx/19rpx | MATCH | |
| 22 | Top-bar circle buttons | .cb 42px glass, paper/cyber variants (628-637) | index.wxss:2324,2362,2372 | MATCH | per NAV lane |
| 23 | Compass distance label | '本章走完' (no next stop) / '结局' / 'N 米' / '到了' (4783) | index.wxml compass__dist wx:if here or storyDistText; storyDistText '' when no nextNode (index.js:5721) | MISSING | label disappears when the chapter is walked or in the ending |
| 24 | Sheet z-order | .tophd z31 < .shw z70 | .rd-back z106 < proto-sheet .shw z107; ps-layer z330; proto-pop z130; toast z950 | MATCH | |
| 25 | Sheet bottom / safe area | .sh bottom 8px, max-h calc(100%-100px) | proto-pop/sheet .sh bottom 15rpx, .sh__in padding-bottom calc(58rpx + env(safe-area-inset-bottom)), --sh-max from topGap | MATCH | |
| 26 | list-sheet rows (人物表 / 本局线索 / 证据卡) | listSheet 7152 | pages/play/components/list-sheet/index.js:18 `rows: { type: Array }`; fed via `'cast.bill'` path (cast-play.js:423) and `'clueDrawer.rows'` path (index.js:4073) | DIFF (bug, same as owner screenshot b) | #298 fixed proto-pop acts with type:null; list-sheet still has type:Array, so an index-keyed object resets to [] before the observer's Object.values fallback runs, and the empty line shows |
| 27 | Settings snapshot refresh after toggle | live | proto-sheets/index.js:113-119 re-snapshots v.toggles | MATCH | |
| 28 | Prefs persisted | cy_snd {voice,music} | sound-prefs.js per account; reading-big.js; motion-preference.js | MATCH | |
| 29 | BGM fade in/out, duck under narration | bgmStart 90 ms +.05 steps; bgmStop 60 ms -.05; duck .35 (8416-8422) | bgmFade.playIn/stopOut; _duckBgm (index.js:4617-4697,4745) | MATCH (curve values unverified) | |
| 30 | chime → haptic only (owner 12-05) | 8394 vibrate(ok?10:30) | games lane | not in A scope | |
| 31 | onHide audio | n/a | index.js:1345-1371: while a run is live, audio keeps playing in background (owner D-68/D-77); otherwise audioSession.pauseAll | DIFF vs lane brief | the brief says "pause on hide"; the owner decision says keep playing. Needs lead call, do not change |
| 32 | onShow audio restore | n/a | index.js:882 audioSession.resumeAll() resumes only entries with wasPlaying (audio-session.js:63-64); toggling bgm off unregisters ctx (index.js:4651) | MATCH | bgm switched off is not revived on onShow |
| 33 | onShow BGM retry | n/a | onHide clears _cyRetryTimer (index.js:1348-1349); onShow never re-arms it, and `_themeBgm` stays set so _startThemeBgm returns early | DIFF (unverified) | bgm that errored just before hide stays silent until reload |
| 34 | onShow prefs re-read | n/a | onShow does not re-read reducedMotion (roam/index.js also writes it) | DIFF (low) | stale only if changed on another page in the stack |
| 35 | Walk mode audio switch | audioSwitch 旁白 + 音乐 icons, toast '旁白：开' 1100 ms (8272-8278) | walk-mode/index.wxml:6 single 旁白 text button, shown iff chapter.audioUrl; flow-walk.js:373 → toggleStoryAudio plays the chapter music clip | DIFF (part B lane) | MP classifies chapter.audioUrl as music (index.js:4919, hasMusic:72), so walk 「旁白」 actually toggles music and ignores narrationOn; no 音乐 switch |

### Concrete fix list

F1 (#26, highest; the same bug class as owner screenshot b)
- `pages/play/components/list-sheet/index.js:18` now `rows: { type: Array, value: [] },`
- change to `rows: { type: null, value: [] },` (the observer already flattens objects).
- Test: copy the pops-standard-1210.test.js:128-145 pattern. Stub global.Component, require list-sheet, assert `def.properties.rows.type === null`, then call `def.observers.rows` with `Object.assign({}, rows)` and assert `_has === true`, `_rows.length === n`. Contract: grep every `pages/play/components/*/index.js` whose Array prop is bound in a page wxml through `x.y.rows`-style paths (start with list-sheet). Candidates for other lanes: medal-screen items/stats, finish-medals items, play-verdict images, roadmap nodes, cy-frames sheets (unverified feeding).

F2 (#20)
- `pages/play/index.wxml:219` `wx:if="{{themeBag.items.length + themeBag.clues.length}}" ...>{{themeBag.items.length + themeBag.clues.length}}`
- → `themeBag.counts.items + themeBag.counts.clues` in both places. Also in the same line, `themeBag.items.length > 0` → `themeBag.counts.items > 0`.
- Test: read index.wxml and assert that the `.pbag-n` / `fx-story__act` lines contain no `themeBag.(items|clues).length`. Behaviour: countsOf({items:{0:a,1:b},clues:[c]}) gives items 2, clues 1.

F3 (#3, #4)
- `pages/playkit/components/proto-sheets/index.wxss` `.ps__tg.is-on { background: var(--cy-comp-switch-on); }` → `background: #34C759; } /* ds-ok 原型 .tg.on */`
- `.ps__tg::after ... transition: transform .25s var(--cy-ease-spring)` → `transform .25s cubic-bezier(.3,1.4,.5,1)` (check motion-bezier-literal-ratchet.test.js allows it; otherwise add a token).
- Test: in proto-sheets.test.js, assert the wxss contains `.ps__tg.is-on { background: #34C759` and the .3,1.4,.5,1 curve, and that it equals proto-rows.wxss `.dsw.is-on` green.

F4 (#16) tools rows close with animation, target opens after 220 ms
- Add in index.js next to `_toolsClose` (10748): `_fromTools(fn) { this._toolsClose(); clearTimeout(this._toolsNextT); this._toolsNextT = setTimeout(() => { this._toolsNextT = null; if (!this._playDisposed) fn.call(this); }, this.data.reducedMotion ? 0 : 220); }`. Add '_toolsNextT' to `_clearTransientUiTimers` (index.js:1378).
- Replace `setData({ sessionToolsOpen: false, X })` with `_fromTools(() => setData({ X }))` in openClueDrawer (4070), cast-play.js:423, evidence-cards.js:28, openGameModuleFromTools (3315), lead*FromTools (8483-8487), and the other direct sites (27 total; grep `sessionToolsOpen: false`). Also apply it to openPSheet (3313).
- Test: behaviour test with fake timers (node:test mock.timers). Call openClueDrawer on a page stub, assert toolsOut true and clueDrawer not yet shown; tick 220 and assert shown. Contract: count of `sessionToolsOpen: false` outside _toolsClose == 0.

F5 (#14)
- `index.wxml:410` 我的游玩记录 row: add `data-t="c9"`; proto-rows.wxss add `.tsh-host .drow[data-t="c9"] { order: 2; }` (just before 设置 = 3).
- Test: assert that rule exists and that the row carries data-t="c9".

F6 (#18) one exit
- `tools-sheet/index.js:48-54` onLeave: `this.triggerEvent('close', {}); if (typeof page.openLeaveConfirm === 'function') page.openLeaveConfirm();` (drop modal.show) so the leavePop.leaving guard handling is shared.
- Test: stub a page with openLeaveConfirm and goBackDetail. Call onLeave, assert openLeaveConfirm was called and goBackDetail was not.

F7 (#23)
- index.js:5721 `storyDistText = nextNode ? this._distText(nextNode) : (chapter.ending ? '结局' : '本章走完')` (exact ending flag name unverified). Test: pure helper plus an assertion on the label.

F8 (#15, cheap labels) in index.wxml tools rows:
- 各站奖励 `ds` → `{{doneCount}} / {{total}}`
- 提示 `ds` → `{{nextNode ? nextNode.name : '没有进行中的站'}}`
- tools-sheet leave row: drop the `tsh-s`
- Test: wxml string contracts.

Needs lead call, no code: #13 (h2 / second list section vs lead r7), #31 (background audio, owner D-77), #35 (walk 旁白 wiring, part B lane), #7 (角色语音 vs 旁白 naming).
Unverified: #18 on-device back-guard race, #29 fade curves, #33 retry after hide, MP top-bar geometry vs proto .hud2 (read frames were captured mid-cinematic, so no proto top-bar still).


Base: master `b7492893` (= origin/master). Prototype: `scratchpad/proto/prototype/web/mp.html`. MP paths are relative to `chengyinhub-xcx/`.
Items already fixed and documented in SHEETS-A / SHEETS-B / FINALE-r7 / POP-AUDIT-1210 are not repeated. The exception is where a fix regressed or is incomplete.
Status: MATCH / DIFF / MISSING / OWNER (an owner-approved deviation that is documented). Rows marked "unverified" are based on reading the code only, with no DevTools frame.

| # | Item | Prototype (mp.html) | Mini-program (file:line) | Status | Note / exact proto value |
|---|---|---|---|---|---|
| **Bag** (`openBag` override 8508, stamps 8805, stats 8479-8486) |
| B1 | Bag shell: kicker 背包 + close, grows from the bag button | 8509 `shTop('背包')` | playkit/components/proto-bag/index.wxml:32-34 | MATCH | anchor `.ptb-bag`; `top-gap=sheetTop` is passed |
| B2 | Tab order 物品 / 线索 / 任务, sliding selection | 8510, CSS 2101-2103, 2116, 2136-2138 | proto-bag/index.wxml:71-74, index.wxss:83-85 | MATCH | ind `.5s cubic-bezier(.45,0,.2,1)`, `translateX(i*(100%+6px))` → 12rpx |
| B3 | Content change morph + side slide | 2115-2119: height `.55s (.45,0,.2,1)`, `bagInR/L .42s (.3,0,.2,1)` ±26px | proto-bag/index.wxss:91-93; js:179-185 | MATCH | |
| B4 | Stats strip: three cells (hp / sta / luck); a line that has none shows '—' | 8483, CSS 2130-2135 | proto-bag/index.js:122-143; wxss:16-23 | MATCH | geometry matches 1:1 in px→rpx; '—' instead of a fake number is correct |
| B5 | **Tapping the stats strip opens charCard 我的状态** | 8483 `onclick: … charCard()` | proto-bag/index.wxml:36 (no bindtap) | **MISSING** | The control does nothing. charCard exists as `openCharOverlay` (utils/play-hud-overlays.js:223); proto-pop z130 sits above proto-sheet z107 |
| B6 | Bar fill colour of a stat cell | 1948-1949: `.stats__c i::after background: currentColor`, cell colour = `--ink` (from `.stats`) | proto-bag/index.wxss:16 `.pb-st{color:var(--pb-mute)}` + :23 `currentColor` | DIFF | The MP bar draws in mute grey; the prototype draws it in ink |
| B7 | **Stat change flash: `+N` / `−N` float, up / down colour, 1.18 / .86 spring** | 8479-8481, 1951-1952 `statF 1.05s ease-out`, up `#34C759` / down `#FF453A` | none (grep `stats__f` finds nothing) | **MISSING** | Visible when using an item in the bag (hp / sta / luck change) |
| B8 | Collection row: noun + `got / total unit`, horizontal list, empty sentence | 8805-8806, 2050-2053 | proto-bag/index.wxml:46-70, js:96-118 | MATCH | |
| B9 | Fly-in card: drop → mark at 520ms → to bag at 1950ms | 8786-8800 | proto-bag/index.js:262-274 (32+520+1430 ms) | MATCH | |
| B10 | **Fly-in card number / line** | 8768 `stampNo(st)`, cyber line = chapter index | proto-bag/index.js:247 + pages/play/theme-backpack.wxml:5 (`nodes="{{themeBackpackOpen ? nodes : []}}"`) | **DIFF (bug)** | A stop finishes while the bag is closed, so `nodes`=[] and the list holds only this node: paper always shows `No.01`, cyber always shows line `1`. `Array.isArray` also drops array-like nodes (toList is not used) |
| B11 | Bag button springs 1.25→1 when the stamp lands | 8792 `SPR.set(b,{x:1.25,y:1.25}); springTo(b,1,1,260,9)` | proto-bag/index.js:295 `_flyEnd` (nothing) | MISSING | |
| B12 | Items page: `已用 x / cap 格` + pips, 3-column grid, empty slots | 8513-8514, 1983-1987 | proto-bag/index.wxml:111-122 | MATCH | falls back to `N 件` without a capacity (server data) |
| B13 | **Tapping an item opens its detail** | 8514 `onclick: () => detail(i)` | proto-bag/index.js:198-199 `(this.data.bag.items).find(...)` | **DIFF (bug, unverified)** | The observer itself says nested arrays come through as `{0:…}` (js:84-91). Then `.find` is not a function, so the tap throws and nothing opens. Use `toList` |
| B14 | Pending: 待领取 header, row with 装进背包 | 8515 | proto-bag/index.wxml:123-130 | MATCH | |
| B15 | 装进背包 when the bag is full → toast `背包满了，先用掉或丢掉一件` | 8515 | pages/play/utils/theme-backpack.js:108 (`canClaim` always true outside claimOnly) → server | DIFF | The server message lands in the inline error, not the prototype sentence. Low |
| B16 | Empty: 背包还是空的 / 一次答对的站会送你一件东西… | 8516, 1990 | proto-bag/index.wxml:131 | MATCH | |
| B17 | Detail: tile, name, tip, kv 效果 / 占格 / 来自, 丢弃 + 使用/收着, 返回背包 | 8522-8524, 1995-1999 | proto-bag/index.wxml:83-106 | MATCH | equal-height `.pb-sbtn` flex:1 (no margin-top) |
| B18 | **丢弃 → toast `丢掉了 X`** | 8524 | utils/theme-backpack.js:330-358 (DISCARD success: no toast) | MISSING | |
| B19 | **使用 → `vibrate(12)` + chime** | 8491 | same (no haptic on USE) | MISSING | The owner dropped sounds elsewhere; keep only the haptic |
| B20 | Clues page: photos + clues 2-column cards (photo 4:3), empty 还没有线索 / 拍下的照片… | 8518-8519, 1991 | pages/play/theme-backpack.wxml:31 | DIFF | The empty state matches. Stop photos (`S.photos`) are not in the list; only `themeBag.clues` are |
| B21 | **Tasks page: stops of the current chapter (✓ / no.; 正在前往 / 还没到 / result)** | 8520-8521, 1992-1994 | theme-backpack.wxml:38 → `当前没有可用任务` | **MISSING** | On any route without gameplay modules (most routes) the tab is always "当前没有可用任务"; the prototype always lists the chapter's stops |
| B22 | Top-bar bag badge = items + clues + photos | 4790, 8488 | pages/play/index.wxml:219 `themeBag.items.length + themeBag.clues.length` | DIFF (unverified) | No photos. Uses `.length` in WXML (#148 rule); `themeBag.counts.items/clues` already exists |
| **Clues / record / list sheets** (7152-7159) |
| L1 | listSheet shell: kicker, h2, rows or one `.sub`, full-width 好的 | 7152-7153 | pages/play/components/list-sheet/index.wxml:3-21 | MATCH | |
| L2 | **list-sheet `rows` property type** | — | list-sheet/index.js:18 `rows: { type: Array }` | **DIFF (bug pattern of #298)** | Hosts write it through parent paths: `'cast.bill'` (utils/cast-play.js:423), `'clueDrawer.rows'` (index.js:4073), `evidence.rows`. The observer's `Object.values` fallback never sees the value once the framework resets it to [] → cast / clue / evidence sheets show no rows (the clue sheet empties after the backpack refresh) |
| L3 | cast: 人物表 / 这条线上的人 | 7154 | pages/play/cast-play.wxml:19 | MATCH | |
| L4 | cluesList rows = finished stops (no. · result · name) + clues | 7156 | pages/play/utils/evidence-cards.js:16-19 | MATCH | |
| L5 | **本局线索 entry always reachable** (tools row, `N 条`) | 7145 row `S.stops.filter(done).length + S.clues.length + ' 条'` | pages/play/index.wxml:409-410 (`themeBag.clues[0]` or `hasCasebook`) | DIFF | With finished stops but no clues the row is hidden, so the stop rows can't be reached. Subtitle is `你已经知道的`, not the count |
| L6 | evidence: 证据卡 / N 张, empty 打卡站拍的照片… | 7157 | play-help.wxml:36; index.wxml:413 (`evidenceCount > 0`) | DIFF | The empty state can't be reached (row hidden at 0; the prototype shows `0 张`). Rows instead of a photo grid: OWNER (SHEETS-A) |
| L7 | rewards: 各站奖励 / 每站完成，得一枚城印, ✓ / no., 已得 / 未到 | 7158 | playkit/components/proto-sheets/build.js:49-61 | MATCH | |
| L8 | Tools row 各站奖励 subtitle `done / total` | 7146 | index.wxml:414 `已完成 {{doneCount}} 站` | DIFF | |
| L9 | record: 时 / 站 / 答 / 照 rows, min 1 minute | 7159 | proto-sheets/build.js:35-46 | MATCH | |
| L10 | hintsList: `提示 · 站名`, 已看过的提示 / 这一站还没用提示, empty sentence; no stop → toast 没有进行中的站 | 7155 | build.js:70-81; proto-sheets/index.js:93-96 | MATCH | Tools subtitle is static `到站答题时，一次一条` (prototype: stop name) → DIFF, low |
| L11 | hintPop: each next row has 2 pay buttons (free/points + `用 1 点幸运值`) | 8662-8663 | pages/play/play-help.wxml:14 (one `.hl__btn`) | DIFF | Server has no luck payment → note only |
| L12 | hintPop score line always visible `这一站现在能拿 N 分 / 满分 100 · 答错一次 −10 · 已用提示 −X` | 8666 | play-help.wxml:21-25 (collapsed 分数明细) | DIFF | POP lane; note only |
| L13 | Sheets keep clear of the capsule | sheet top ≥ capsule + 5 (nav-safe-area SHEET_GAP) | proto-sheets/index.wxml:4,34; list-sheet/index.wxml:3 (no `top-gap`) | DIFF (unverified) | Falls back to `calc(100% - 192rpx)` ≈ 92px from the top on a 393-wide phone, about 3px above the capsule bottom (≈95). proto-bag passes `top-gap=sheetTop`; these don't. The tall recap sheet is the one at risk |
| **Share card / end screens** |
| E1 | Finale (fin2): top 通关 + take line, spin card, hint 左右拖动转一转 · 轻点翻面 | 8052-8081 | playkit/components/chapter-flip/index.wxml:116-139 | MATCH | |
| E2 | Finale buttons: 生成分享卡 · 发朋友圈 / 再走一条线 / 看这一趟的记录 | 8073, 8810 | chapter-flip/index.wxml:141-143 | MATCH | equal 96rpx, column |
| E3 | 再走一条线 → `showHome()` | 8073 | chapter-flip/index.js:346 → index.js:10782 `closeFinale` → medal screen | OWNER / DIFF | The label promises a new route; the MP opens the v13 medal screen. Flag to lead |
| E4 | 900ms `chime + vibrate([10,40,20])` | 8081 | chapter-flip/index.js:745-748 | MATCH (OWNER: no sound) | |
| E5 | **Finale card stats 站 / 公里 / 分钟 / 一次答对** | 8058 `S.g.km` always real | pages/play/utils/chapter-flip-data.js:183 `String(+v > 0 ? +v : 0)` | **DIFF (fake 0)** | Without `totalMileage` the card prints `0 公里`; a non-numeric km also becomes 0. Should print '—' |
| E6 | **Finale layout on short screens** | 844-tall frame: card 190–610, hint 626, buttons from 640 | chapter-flip/index.wxss:121 (card 365–1173rpx), :150 hint 1204rpx, :151 buttons bottom 65rpx | DIFF (unverified) | All in rpx (width units). At 375×667 the buttons start ≈471px, covering the card bottom (≈586) and the hint (602) |
| E7 | recapSheet: kicker 这一趟, h2 name, score + bar, 4 facts, 本局结局, 他们怎么看你, 成就 chips | 8811-8820 | proto-sheets/index.wxml:6-16; build.js:84-111 | MATCH | |
| E8 | **recap facts: always 4 cells (走过的站 / 公里 / 分钟 / 一次答对)** | 8816 | build.js:101 drops 公里 when km is empty; wxss `.rc__facts repeat(4,1fr)` | **DIFF (layout)** | 3 cells in a 4-column grid leave an empty column on the right. Use '—' |
| E9 | **recap collection: header `noun x / y` + the stamp row (`stampEl(st,true)`)** | 8821 | proto-sheets/index.wxml:15 (header text only) | **MISSING** | The stamp row is missing. The count uses `done`; the prototype uses issued stamps (skipped stops excluded) |
| E10 | recap chips include `找到 N 个彩蛋` | 8819 | build.js:91-97 | DIFF (low) | No egg counter in the MP |
| E11 | shareCard: light sheet, 240 cover, name + `我点亮了 N 处 · 城市`, green 保存图片 | 7689-7694, 594-598 | proto-sheets/index.wxml:34-51 (B poster) | OWNER | owner chose poster "B"; save button is ink (owner 12-09) |
| E12 | Share sheet above the finale | `.sheetw` z85 over `.fin` z60 | `.ps-layer` z330 > chapter-flip 320 | MATCH | |
| E13 | widgetPreview | 7695 (app only, `!P.mp`) | — | N/A | |
| E14 | rewardCard (mp): right 12, top 148, slides in from the right, 2.6s, then removed 500ms later | 8489, 2147-2148: `transform .6s cubic-bezier(.2,1.2,.3,1), opacity .3s` | proto-sheets/index.wxss:69-73; index.js:74-81 | DIFF (easing) | MP uses `--cy-ease-spring` = `(.2,1.4,.5,1)` (style/tokens.wxss:413), which overshoots more. The tile colour is `--lk-a` for every item; the prototype uses a per-item `I.c` |
| E15 | endCard: 本章走完 / 下一章：X, button, toast 还有一站没到 | 4919-4924 | none: index.wxml:358 | OWNER | owner 2026-11-24: tap the screen to continue, no button |
| E16 | leaveChapter dissolve: lines fade `.55s`, stagger 45ms, −18px, blur 5px, veil, `vibrate([8,30,8])` | 8040-8050 | components/chapter-dissolve + utils/chapter-dissolve.js | unverified | Gates / dissolve lane; not re-measured here |
| E17 | Medal screen / finish-medals `items.length` in WXML | — (not in the prototype) | components/medal-screen/index.wxml:8-26 | n/a (risk) | Not in the prototype; `items` is `type: Array` with `.length` in WXML. Same risk class as L2 |

### Concrete fix list

1. **L2: list-sheet rows reset (highest; same root cause as #298).**
   - Where: `pages/play/components/list-sheet/index.js:18`.
   - Now: `rows: { type: Array, value: [] },`
   - Change: `rows: { type: null, value: [] },` with a comment matching proto-pop. The `rows` observer already does `Array.isArray(v) ? v : Object.values(v || {})`, so it stays.
   - Test: in `tests/unit/proto-list-sheet.test.js` (it has the `load()` stub), add:
     - `assert.equal(def.properties.rows.type, null)`;
     - call `def.observers.rows.call(inst, {0:{a:'1',t:'x'},1:{a:'2',t:'y'}})` and expect `_rows.length===2` and `_has===true`.
   - Also add a ratchet test: in `pages/play/components/**` and `pages/playkit/components/{proto-*,chapter-flip}`, any property the host binds through a dotted path (`="{{a.b}}"`) must not be `type: Array`. Scan the host WXML for `rows="{{x.y}}"`.

2. **B13: openItem on array-like items.**
   - Where: `pages/playkit/components/proto-bag/index.js:199`.
   - Now: `const items = (this.data.bag && this.data.bag.items) || [];`
   - Change: `const items = toList(this.data.bag && this.data.bag.items);`
   - Test: stub `Component` (copy `load()` from proto-list-sheet.test.js, pointed at proto-bag). Set `inst.data.bag = {items:{0:{id:7,name:'糕'}}}` and call `openItem({currentTarget:{dataset:{id:7}}})`. It should not throw, and `data.detail.id===7`.

3. **B10: fly-in number / line.**
   - Where: `proto-bag/index.js:247`.
   - Now: `const list = Array.isArray(this.data.nodes) ? this.data.nodes.slice() : [];`
   - Change: `const page = hostPage(this); const list = toList(this.data.nodes).length ? toList(this.data.nodes).slice() : toList(page && page.data && page.data.nodes).slice();` (`hostPage` is already imported).
   - Test: stub hostPage via `getCurrentPages`. Use nodes `[{id:1,done:true},{id:2},{id:3}]`, prop nodes `[]`, and call `issueCollectible({id:3,name:'C'})`. Expect `data.fly.no==='No.03'`; for cyber expect `line` = chapter index.

4. **B5: stats strip → 我的状态.**
   - In `proto-bag/index.wxml:36`, add `bindtap="onStats" aria-role="button" aria-label="我的状态，点开看全部"` to `.pb-stats`, and add `.pb-stats` to `data-press-sel`.
   - In js, add `onStats() { this.triggerEvent('stats'); }`.
   - In `pages/play/theme-backpack.wxml:5`, add `bind:stats="openCharOverlay"`. The proto-pop (z130) opens over the bag (z107), as in the prototype. Its `打开背包` act already exists (CHAR_ACTS_BAG).
   - Test (contract): regex `/class="pb-stats"[^>]*bindtap="onStats"/` and `/bind:stats="openCharOverlay"/`.
   - Test (behaviour): `onStats()` pushes the event `stats`.

5. **E5: finale fake 0 km.**
   - Where: `pages/play/utils/chapter-flip-data.js:183`.
   - Now: `.map(([v, k]) => ({ v: String(+v > 0 ? +v : 0), k }))`
   - Change: keep 0 for 站 / 一次答对, but for 公里 use `asText(km) || '—'` (do not coerce to a number).
   - Test: `buildFinale({...,km:''}).card.stats[1].v === '—'` and `buildFinale({km:'3.5'})…v==='3.5'`. The existing finale tests require `chapter-flip-data.js` directly.

6. **E8: recap 4th cell.**
   - Where: `pages/playkit/components/proto-sheets/build.js:101`.
   - Now: `text(s.km) ? { v: text(s.km), k: '公里' } : null,`
   - Change: `{ v: text(s.km) || '—', k: '公里' },`
   - Test: in `tests/unit/proto-sheets.test.js`, `B.recapView({nodes:[], km:''}).facts.length === 4` and `facts[1].v === '—'`.

7. **E9: recap stamp row.**
   - Render the same collection row that proto-bag draws (`stampModel` is exported from proto-bag/index.js; both are in the playkit package, so no pages/play bytes).
   - In `proto-sheets/index.js _open('recap')`, add `v.stampRow = require('../proto-bag/index.js').stampModel(src.nodes, this.data.look, src.city)`.
   - In WXML, under `ps__h`, add a `scroll-view` that reuses the `.pst / .tok / .pin / .tkt` markup. Move those rules from proto-bag/index.wxss into a shared `@import` wxss in playkit, rather than duplicating them.
   - Header count: `stampRow.rows.length + ' / ' + nodes.length` (skipped stops excluded).
   - Test: `recapView` plus `stampModel` with one skipped stop → the count excludes it; the WXML contract `/wx:for="{{v.stampRow.rows}}"/`.

8. **B21: tasks tab stop list.**
   - In proto-bag, add a property `chapter` (String) and a computed `taskRows` in the `bag, nodes…` observer: stops where `n.chapterId == chapter`, `{i: done?'✓':String(idx+1), t: name, s: done ? (passText||'已完成') : isNext ? '正在前往' : '还没到', cls: done?'done':isNext?'now':''}`.
   - Render it at the top of the tasks pane, before `<slot name="tasks">`, with prototype CSS 1992-1994:
     - `i` 26px circle;
     - `done` `#34C759`;
     - `now` `--pb-acc`.
   - In the page, pass `chapter="{{chapter.id}}"` (one attribute in pages/play).
   - Hide `当前没有可用任务` (theme-backpack.wxml:38) when `taskRows` exist. Precompute `counts.tasks` in the component and use a page boolean.
   - Test: give the observer 3 nodes (one done, one next); expect the `taskRows` statuses `['✓','2','3']` / `['…','正在前往','还没到']`.

9. **B7 + B6: stat flash and bar colour.**
   - In the proto-bag observer, compare the new `stats` with the previous ones per key; on a change, set `flash:{key, d}` and clear it after 1100ms.
   - WXML: `<text wx:if="{{flash.key===item.key}}" class="pb-st__f {{flash.d>0?'up':'down'}}">{{flash.d>0?'+':''}}{{flash.d}}</text>`.
   - WXSS: `.pb-st__f{position:absolute;left:50%;top:-8rpx;transform:translate(-50%,-100%);font-size:25rpx;font-weight:800;animation:pbStatF 1.05s ease-out both}`, `.up{color:#34C759}`, `.down{color:#FF453A}`. Copy the keyframes from mp.html (`@keyframes statF`, grep it). The keyframes ratchet may need an allowance.
   - B6: `.pb-st__fill{background:var(--pb-ink)}`.
   - Tests:
     - behaviour: observer with hp 5 then 4 → `flash.d === -1`;
     - contract: regex on the wxss values.

10. **B18 / B19: discard toast and use haptic.**
    - Where: `pages/play/utils/theme-backpack.js:349` (success branch of `_themePersonalCommand`) and :622 (team branch).
    - Add `if (operation === 'DISCARD') toast('丢掉了 ' + name)` and `if (operation === 'USE') haptic({type:'light'})`. Take `name` from `view.items.find(id)` before the call.
    - Test: stub `req` to resolve 200, then assert that `toast` / `wx.vibrateShort` were called. Copy the req stubbing from an existing theme-backpack test (`grep -l "_themePersonalCommand" tests/unit`).

11. **B11: bag button spring on landing.**
    - In `proto-bag _flyEnd`, call `hostPage(this).setData({bagBump: Date.now()})` or use a `selectComponent`-free class toggle.
    - Pages/play costs bytes, so a cheaper option: the component sets `page.setData({'chrome.bagPop':1})` and, 300ms later, sets it back to 0.
    - WXSS: `.fx-story__act.is-pop{animation:…}`, a scale 1.25→1 spring of about 260ms.
    - Test: call `_flyEnd` with a page stub and assert that setData received `bagPop`.

12. **E14: rewardCard easing.**
    - Where: `proto-sheets/index.wxss:71`.
    - Change `var(--cy-ease-spring)` to the literal `cubic-bezier(.2,1.2,.3,1)`. Check that `tests/unit/motion-bezier-literal-ratchet.test.js` allows it, or add a token.
    - Test: regex on the wxss.

13. **L13: top gap.**
    - Pass `top-gap="{{sheetTop}}"` through to `<proto-sheet>` in proto-sheets and list-sheet. Add property `sheetTop` (Number).
    - Hosts:
      - play-topbar.wxml:25 — add `sheet-top="{{chrome.sheetTop}}"`;
      - play-help.wxml:34,36 and cast-play.wxml:19 — the same.
    - Test (contract): every `<proto-sheet` in these two components has `top-gap=`.

14. **L5 / L6 / L8: tools-sheet entries (shared with lane A; agree with them first).**
    - In `index.wxml:409`, show 本局线索 when `doneCount || themeBag.counts.clues`. Subtitle: `{{doneCount + themeBag.counts.clues}} 条`.
    - In :413, drop the `evidenceCount > 0` guard. Subtitle: `{{evidenceCount}} 张`.
    - In :414, subtitle: `{{doneCount}} / {{total}}`.
    - Test (contract): regex on index.wxml.

15. **E6: finale on short screens (FINALE lane file).**
    - Add `@media (max-height: 700px)` to chapter-flip/index.wxss to shrink `.cfs__wrap` (scale about .8, top 300rpx) and move `.cfs__hint` above the buttons. Alternatively, place the hint and buttons in flow (`bottom` anchored), not at fixed `top` in rpx.
    - Needs a DevTools 375×667 frame before it is claimed done.

16. **B22 (unverified): bag badge.**
    - In `index.wxml:219`, use `themeBag.counts.items + themeBag.counts.clues` (already precomputed by `countsOf`) and add the photo count.
    - Test (contract): `/pbag-n"[^>]*wx:if="{{themeBag.counts/`.

Package note: fixes 1-4, 6-9 and 12 touch only the playkit package or tiny pages/play attributes. Fixes 8, 11, 13, 14 and 16 add a few hundred bytes to pages/play, which has about 0.2-0.5KB margin, so delete dead CSS first.


This is a read-only audit. Code base: `origin/master` b7492893. Prototype: `scratchpad/proto/prototype/web/mp.html`.
MP = `chengyinhub-xcx/`. The paths below are relative to it.
Items already closed in FLOW.md / AUDIT-PLAY.md / POP-CAM.md / CAMERA-r7*.md are marked "covered" and are not re-reported.
"Verified" means I traced it in the code. Nothing here has been checked in DevTools yet.

## 1. Item table

| # | Item | Prototype (mp.html) | Mini-program (file:line) | Status | Note / exact proto value |
|---|---|---|---|---|---|
| W1 | Walk entry pill: hidden at first, slides up after 3.2 s, tucks on scroll | 8376-8381, css 1871-1875, 2308-2311 | utils/flow-walk.js:236-249 (`_walkPillArm`), flow.wxss:22-30 | MATCH, but see bug B1 (onHide) | .7s cubic-bezier(.2,.9,.25,1.1), bottom 26px |
| W2 | Pill shown even when the chapter has no next stop (walk then shows "这一章的路走完了") | 8376 (always appended) | index.wxml:2073 `wx:if … nextNode.lat` | DIFF | MP never shows the walk screen's "chapter done" state from the pill |
| W3 | Walk screen fade .45s; `.out` then removed after 450 ms | 1876-1877, 8344 | walk-mode/index.wxss:4-8, flow-walk.js:324-331 (240 ms) | DIFF (minor) | proto removes it at 450 ms; MP hides it at 240 ms while the opacity transition is still .45s, so the fade is cut off halfway |
| W4 | Top row: 看全文 · 第N章 · 边走边听 · sound switch | 8346 | walk-mode/index.wxml:3-8 | MATCH (layout) | the row sits under `chrome.contentTop`, which keeps it clear of the capsule |
| W5 | Sound switch = two 36px round buttons (旁白 / 音乐), `.on` is #f4f3ee | 1911, 1918, 2177-2178 | walk-mode/index.wxml:6 (one text pill "旁白", only when the chapter has audioUrl) | DIFF (known: AUDIT-PLAY "Still to do") | no 音乐 toggle in walk |
| W6 | Arrow 96px, rotates `--a`, .6s cubic-bezier(.3,.7,.3,1); green on arrival | 1883-1884, 1905 | walk-mode/index.wxss:24-26 | MATCH | |
| W7 | Distance: always `<b>N</b><span>米</span>`; '—' and empty unit with no stop | 8337, 8352 | walk-mode/index.wxml:12-13 | **DIFF (bug B3)** | at ≥1000 m MP puts "12.3 公里" in the 84px number, which overflows 342px |
| W8 | '—' when no GPS (not a fake 0) | 8337 | flow-walk.js:68-76, wxml:12 (`distText ''` → '—') | MATCH | |
| W9 | Turn line: "N 米后左转 · 街" / "沿这条路一直走" / "前方就是" | 8353 | wxml:16 shows `minText` "步行约 N 分钟" | DIFF (by data) | MP has no street guidance; minutes stand in for it. Acceptable |
| W10 | Caption line (`walk__cap`, 3-line clamp, walkCap .5s ease-out, translateY 6px) | 1890-1892, 8357 | — | MISSING | MP walk has no narrated-line caption |
| W11 | Controls 重听 · play/pause 76px · 下一段 (gap 22px, `.walk__s` 76×48) | 8338-8340, 1893-1899 | wxml:22-25 shows 导航 · 我已到达 (same `.walk__s` box) | DIFF | the sizes match the prototype; the controls themselves are different. Narration is recorded per chapter (AUDIT-PLAY 3.9), so play/pause could map to `toggleStoryAudio` and 重听 / 下一段 to paragraph narration. Needs a lead call |
| W12 | Sibling button heights in the `wk__ctl` row | 1894 | wxss:21 both `.wk__btn--s` height 92rpx | MATCH | no margin-top leak |
| W13 | Arrival: dist 0, arrow green, next = name, turn "你到了", vibrate [30,60,30] | 8361-8362 | wxml:12,15-16; flow-walk.js:299-314 (medium ×2, 90 ms) | MATCH | `chime` and `dirPing` are removed by owner rule (8394-8395) |
| W14 | Arrival card label "到了 · 第 N 站" | 8363 | wxml:28 "到了 · 本章 x / y 站" | **DIFF (B5)** | proto uses the route-wide stop number `st.i+1` |
| W15 | Arrival card rises: `walkArr` translateY(110%)→none .6s cubic-bezier(.2,.9,.25,1.1); none under reduced motion | 1900-1901, 1906 | wxss:35 (comment says "uses transition", but none exists; `wx:elif` mounts it in place) | **MISSING (B6)** | |
| W16 | Arrival card position: absolute bottom 18px+safe, sides 14px, r28, pad 20/18/18 | 1900 | wxss:35 in flow, bottom = `.wk` padding 54rpx(28px)+safe | DIFF (minor) | 10px higher than proto; sides match (362px) |
| W17 | "开始这一站": close quietly, scroll so the card is **160px from the top**, open the stop after 350 ms | 8365 | flow-walk.js:333-338 `scroll-into-view="chapter-game-<id>"` | **DIFF (B4)** | MP aligns the card top to scroll top 0, under `.chfull__cap` (340rpx ≈ 177px of opaque band, index.wxss:429). The card lands hidden |
| W18 | Walk re-opens 900 ms after the stop finishes, and 3.6 s after the next chapter opens, while `_walkOn` | 8365, 8382 | — | MISSING | no `_walkOn` memory in flow-walk.js |
| W19 | "看全文" close = leaves walk on purpose (`_walkOn=false`) | 8342 | flow-walk.js:322-331 | MATCH | |
| W20 | Opening walk turns 旁白 on and starts ambience | 8332 | flow-walk.js:316-321 (chapter audio only if authored) | MATCH (closest) | |
| W21 | Christmas walk: blurred chapter image behind, no arrow, no number, "下一棵树 · X", 72% progress bar `#F2CC6B` with 1 s linear, title `C_NO · 边走边听` | 10728-10735, css 3567-3574 | — | **MISSING (B7)** | flat colours only; the blur is an image, not a gradient |
| W22 | Reduced motion: no fade, no arrow transition | 1906 | wxss:8; flow-walk.js:327 | MATCH | |
| W23 | onHide → onShow with walk open: heading and location resume | — | flow-walk.js:293 (heading re-armed on the next paint), index.js:893 `watchLocation` | MATCH, but the view is not repainted on onShow (B2b) | stale until the next GPS tick |
| A1 | Story stop card `nextCard`: map strip, "下一站 · 第 N 站 · 步行约 M 分钟", name, addr, 到了，开始 + 怎么走 | 7027-7047 | index.wxml:327-330 (name only) | DIFF (FLOW D4, owner 09-24; owner 12-09 says "match exactly") | needs a lead decision; not counted as a bug here |
| A2 | Done card "第 N 站 · 已完成 ✓ result"; tap → toast | 7040-7044 | flow-walk.js:179-194, index.wxml `nxd` | MATCH (covered #240) | |
| A3 | `openStop` before arrival: 第 N 站 · 就在前方 / alt links 腾讯地图导航 · 到达时提醒我 · 扫码到达 / acts 还在路上 \| 我到了 | 7049-7063 | stop sheet index.wxml:1178-1191 (导航 + 我已到达 / 扫码到达) | DIFF (partial) | no 到达时提醒我; 还在路上 = ✕ |
| A4 | Acts row with equal sibling heights (`.acts .sbtn2{flex:1}` 50px) | 1031-1035 | index.wxml:1179-1180 `.sheet-row`: `.lk-btn--ghost` min-height **100rpx** next to `cy-btn` whose inner `.btn` is min-height **88rpx** | **DIFF (B8), likely** | the host stretches to 100rpx but the visible `.btn` stays 88rpx, top-aligned, so the two bottoms are 12rpx apart. `.sheet-go--near` ring is drawn on the host, so it is offset too |
| A5 | 300–500 m arrival band (server) / 50 m 我已到达 highlight | — | utils/arrival-radius.js:1-20, index.js:6216 | MATCH (contract) | arrival is never automatic |
| A6 | `skipStation` / `jumpTo` | 7710-7728 | dev panel only | N/A (prototype debug tools) | |
| P1 | photoView: idle box "拍一张，或从相册选" → preview → 提交 enabled; 跳过拍照 always | 7079-7096 | playkit-photocheck (index.wxml:56-87) | covered POP-CAM / CAMERA-r7 | the viewfinder is unchanged |
| P2 | Upload failed → retry | — | photocheck/index.js:138, 336 → bar shows 从相册选 + shutter again | MATCH (reachable) | |
| P3 | Submit failed ("提交失败，照片已保留") | — | index.js:138 `resubmit:true`, wxml:68-72 | DIFF (minor) | the left cell is empty: no 重拍 and no 从相册选, so the only choices are 重新提交 or ✕. Suggest showing 重拍 when `resubmit` |
| M1 | mapPopup: "导航 · 第 N 站", nav2 arrow, follow / 全段 toggle, foot, acts 导航去这里 + 好的 | 4799-4813 | components/map-popup/* | MATCH (layout and 4 looks) | |
| M2 | mapPopup numbers refresh every 300 ms while it is open | 4806-4808 | utils/play-fly.js:324-334 (computed once at open) | **DIFF (B9)** | proto fakes movement with `sim += .0006`. MP should follow real GPS while open; today it stays frozen |
| M3 | Sub-line "进入 <street>" | 4807 | map-popup/index.js:73 "前往 <name>" | DIFF (data) | layout has no street names. Acceptable |
| M4 | No next stop → toast "路线已经走完" | 4800 | play-fly.js:326 opens the full map | DIFF (minor) | |
| C1 | 切换章节 = pop--list; the chapter stays open underneath; dismiss returns to the chapter | 8405 | index.js:1626-1631 calls **`closeChapterFull()` before** showing the picker; closeChapterPick index.js:2877 does not reopen it | **BUG (B10)** | Cancel / ✕ / tapping a locked row leaves the player outside the story. proto-pop z-index is 130, above `.chfull` (106), so there is no need to close the chapter |
| C2 | Rows "第N章　name", current = primary, others ghost; acts reach the pop | 8405 | play-stage-pops.js:25-31; proto-pop/index.js:26 `type:null` | MATCH (covered #298) | |
| C3 | Re-read a finished chapter | 8405 (any chapter) | index.js:2879-2899 (`completed` → read cursor) | MATCH; locked chapters are blocked (anti-spoiler, by design) | |
| R1 | chapterRoute "本章要走 N 站 · 约 M 分钟", rows ✓ / number | 4915-4918, css 673-680 | index.wxml:257 `ch-route`, flow-walk.js:142-170 (`count`, not `.length`) | MATCH | |
| R2 | Route row badge colours: `.now i` = `--acc`, **`.done i` = `--acc2`** | 679-680 | index.wxss:2348 sets both to `--lk-a` | **DIFF (B11)** | `--lk-b` equals proto `--acc2` in every palette (look-tokens.wxss). Stardust default: done should be #9AA0AA, not #E9E2D0 |
| R3 | Route list spacing: `.cr__k` mb 10px then rows gap 6px | 674-676 | index.wxss:2344-2345 (each row `margin-top:12rpx`, first row included) | DIFF (minor) | the first row is 16px below the kicker, not 10px |
| R4 | Next group revealed + smooth scroll +240 px after a stop | 4900-4904 | flow-walk.js:361-372 | MATCH (covered #248) | |
| R5 | End card 本章走完 / 进入下一章 + "还有一站没到" | 4919-4924 | — | DIFF (owner 11-24 rule, AUDIT-PLAY 1.13) | lead decision |
| R6 | gauge / seals / lamp | 4867-4870 | — | N/A (gauge `display:none!important` at 1169) / OTHER LANE (AUDIT-PLAY 4.3) | |
| D1 | doneView "第 N 站 · 完成", okMark, 下一站 line, 继续阅读 | 7098-7104 | play-verdict | OTHER LANE (VERDICT.md) | |
| S1 | onHide during the first 3.2 s of a chapter | — | index.js:1283 `_suspendForeground` → flow-walk.js:418-424 `_stopFlow` clears `_walkPillT`; onShow (index.js:866-905) never re-arms | **BUG (B1)** | the pill stays `opacity:0; pointer-events:none` for the whole chapter. An existing test locks the clearing (audit-play-walkpill-enter.test.js "离开页面…") but nothing restores it |
| S2 | onHide within 240 ms of 看全文 | — | `_stopFlow` clears the `hide` timer in `_walkTimers` (flow-walk.js:330) | **BUG (B2, low odds)** | the walk overlay stays mounted with `out:true`: invisible, full screen, z-index 960, `catchtouchmove`. The story can no longer scroll |
| X1 | Array prop through a parent path: `list-sheet rows` is `type:Array` and is refreshed with `'clueDrawer.rows'` (index.js:4073); `cast.bill` is set by path (cast-play.js:423) | — | list-sheet/index.js:18 | **likely the same bug as #298 (outside part C: clues / cast)** | fix `rows: { type: null, value: [] }`. Hand to part A/B |

## 2. Concrete fix list (bugs that need a real code change)

**B1 · The walk pill never appears if the app goes to the background during the first 3.2 s of a chapter.**
- Where: flow-walk.js:418-424 `_stopFlow` clears `_walkPillT`, and index.js:866 `onShow` has no matching restore.
- Change: add `_resumeFlow()` to flow-walk.js:
  `if (this.data.chapterFull && !this.data.walkPill.on && !this._walkPillT) this._walkPillArm(true)`.
  Also: `if (this.data.walk.show) this._walkPaint()` (this closes **B2b**, the stale view).
  Call it from onShow next to `measureChapter()` (index.js:895).
- Test: copy `page()` from audit-play-walkpill-enter.test.js. `_walkPillArm(true)`, tick 1000, `_stopFlow()`, `_resumeFlow()`, tick 3200, then assert `walkPill.on === 1`. Add a contract test that `onShow` source matches `/_resumeFlow\(\)/`.

**B2 · A half-closed walk overlay can be left on screen.**
- Where: flow-walk.js:330 (hide timer) and 422.
- Change: in `_stopFlow`, before clearing the timers, add `if (this.data.walk && this.data.walk.out) this.setData({ 'walk.show': false, 'walk.out': false })`.
- Test: `closeWalk()` then `_stopFlow()`, then assert `walk.show === false`.

**B3 · Distances of 10 km or more overflow the walk number.**
- Where: walk-mode/index.wxml:12-13.
- Current: `meters < 1000 ? meters : distText` shows "12.3 公里" at 162rpx.
- Change: match the prototype and always show meters with 米:
  `{{view.next.arrived ? '0' : (view.next.meters !== null ? view.next.meters : '—')}}`,
  and show the unit when `arrived || meters !== null`.
- Test: a wxml contract test that `wk__m` does not reference `distText`. A behaviour test that `walkView` with a location 15 km away gives `next.meters` as an integer greater than 10000.

**B4 · "我已到达" / "开始这一站" scrolls the stop card under the top cap.**
- Where: flow-walk.js:333-338.
- Change: follow the `_flowAfterDone` pattern (flow-walk.js:367-371). Run a selector query for `#chapter-game-<id>` (boundingClientRect) and `.chfull__scroll` (node + scrollOffset), then `scrollTo({ top: scrollTop + rect.top - Math.round(160*width/390), animated: !reducedMotion })`. An alternative is to add a `chfull__kit-anchor`-style offset anchor to the `game` cue and point the anchor there.
- Test: stub `createSelectorQuery`, call `onWalkStart()`, assert `scrollTo.top === scrollTop + rectTop - 160` at width 390. Add a contract test that `onWalkStart` no longer sets `chapterGameAnchor: 'chapter-game-'`.

**B5 · The arrival label shows the in-chapter count instead of the stop number.**
- Where: walk-mode/index.wxml:28.
- Change: in `walkView`, add `num` (the 1-based index of `next` among located nodes, the same rule as `doneStopCard`). Change the label to `到了{{view.next.num ? ' · 第 ' + view.next.num + ' 站' : ''}}`.
- Test: `walkView` with 3 nodes and next = the 3rd gives `next.num === 3`. A wxml regex check for `第 {{view.next.num}} 站`.

**B6 · The arrival card does not rise.**
- Where: walk-mode/index.wxss:33-35 and index.js.
- Change (no keyframes, so the ratchet is safe):
  - Add data `up:false` and observer `'view.next.arrived'(a){ clearTimeout(this._u); if(!a) return this.setData({up:false}); this._u=setTimeout(()=>this.setData({up:true}), this.data.reducedMotion?0:30) }`.
  - Add `.wk__arr{transform:translateY(110%);transition:transform .6s cubic-bezier(.2,.9,.25,1.1)} .wk__arr.is-up{transform:none} .wk--still .wk__arr{transition:none;transform:none}`.
  - Add `is-up` to both `wk__arr` nodes, and clear `_u` in `detached`.
- Test: a wxss contract test for `.6s cubic-bezier(.2,.9,.25,1.1)` and `translateY(110%)`. A component behaviour test that `up` flips after 30 ms (use the existing component-loader helper from motion-pop-1208.test.js if it has one; otherwise call the `Component` options directly).

**B7 · The Christmas walk variant is missing.**
- Where: walk-mode/index.wxml, plus the props passed in from index.wxml:2074.
- Change: pass `xmas="{{wfxKind === 'xmas'}}"`, `bg="{{chapter cover}}"` and `next` text from `xmasTools.next`.
  - In the component, `wk--xmas`: background #0B1026 and an `<image>` layer with `filter:blur(18px) brightness(.38) saturate(.85); transform:scale(1.15)`.
  - Hide `.wk__arrow` and `.wk__d`; set `.wk__nt` to 22px (42rpx).
  - Replace the turn line with a bar: width 72%, height 8rpx, background rgba(255,255,255,.14), fill #F2CC6B, `transition:width 1s linear`. Fill = elapsed / est, where est = max(60, chars / 4.4) s.
  - Flat colours only.
- Test: a wxml/wxss contract test for these values, and no `gradient` in the `wk--xmas` rules.

**B8 · The stop-sheet buttons have unequal heights.**
- Where: index.wxml:1179-1180 and play-stage.wxss:64-67.
- Change: add `.sheet-row{align-items:stretch}`, `.sheet-row > cy-btn{display:flex}`, and set the ghost to `min-height:88rpx`. Or simpler: `.sheet-row .lk-btn--ghost{min-height:88rpx}`, plus pass `--cy-btn-h`-equivalent so both are 88rpx. Also move the `.sheet-go--near` ring onto the inner button (`cy-btn` `variant` prop or `ext-class`).
- Test: a contract test that the ghost min-height in `.sheet-row` equals cy-btn `.btn` min-height (both 88rpx). Verify in a DevTools frame before claiming done.

**B9 · The navigation pop-up goes stale while open.**
- Where: utils/play-fly.js:324-334, plus the location hook at index.js:6176.
- Change: in `_onWalkingLocation` (or `_onFlowLocation`), when `this.data.mapPopup.show && this.data.mapPopup.info && this.data.mapPopup.info.layout`, call `setData({'mapPopup.info.p': this._flatProgress(L, si)})`, throttled to 1 per 300 ms.
- Test: stub page with `mapPopup.show`, call the location hook with a new `fmPlayer`, assert `mapPopup.info.p` changed.

**B10 · Cancelling 切换章节 kicks the player out of the story.**
- Where: index.js:1626-1631.
- Current: `this.closeChapterFull();` runs before the picker opens.
- Change: delete that line. `onPickChapter` already calls `closeChapterFull()` (index.js:2896) before it reopens. Optional: on a `locked` return, keep the pop open.
- Test: a behaviour test with the page method extracted via the existing `tests/unit` page-harness (as in f-play-20261111.test.js). Use `chapterFull:true` and 2 chapterCards, call `openStackOrChapters()`, then assert `chapterFull === true` and `chapterPick.show === true`. Call `closeChapterPick()` and assert `chapterFull === true`.

**B11 · The done-stop badge in the chapter route has the wrong colour.**
- Where: index.wxss:2348.
- Change: split the rule. `.ch-route__i.is-now .ch-route__n{background:var(--lk-a);color:var(--lk-bg)}` and `.ch-route__i.is-done .ch-route__n{background:var(--lk-b, #9AA0AA);color:var(--lk-bg)}`. Keep 2365-2366 for `is-now`.
- Test: a wxss contract test that `is-done .ch-route__n` uses `--lk-b`, and a check that look-tokens `--lk-b` equals proto `--acc2` for the stardust/paper/survival/cyber defaults (#9AA0AA / #A89C80 / #8E959A / #24E0E8 per mp.html:946-966). Check that the cyber default token exists.

**Minor (optional, same PR):**
- W3: change the `closeWalk` hide delay from 240 to 450 ms.
- R3: `.ch-route__i:first-of-type{margin-top:0}`.
- P3: show 重拍 when `resubmit`.
- W16: `.wk__arr` bottom 18px.
- W2: let the pill show when the chapter has stops but none are left.

## 3. Needs a lead or owner call (not bugs)
- A1 / R5: owner rulings (09-24, 11-24) conflict with "match exactly" (12-09).
- W10 / W11: the narration caption and 重听 / ⏯ / 下一段 controls need the paragraph-narration mapping.
- W18: walk auto-reopen.
- W5: the 音乐 toggle.

## Lead findings (master DevTools sweep, 2026-12-10 20:44)

| # | Item | Prototype | Mini-program | Status | Finding / fix |
|---|---|---|---|---|---|
| LEAD-1a | 分支剧情 pop card material in 星尘 | `#ph[data-look=stardust] .gk--pop{background-color:var(--gk-pop)}` = rgba(16,18,24,.9); white .94; xmas rgba(12,20,48,.9) | `pages/playkit/style/gk-frame.wxss` `.st.gk-card` always used `--gk-card` (星尘 rgba(255,255,255,.045), the inline glass) | **DIFF (real, every player)** | Under a .38 scrim, the story behind the pop (chapter heading, paragraphs) reads through the options. Fixed: the host sets `--gk-pop-card` per 星尘 palette on `.lk-popwrap--branch .bp__b`; the card frame reads `var(--gk-pop-card, var(--gk-card))`. 纸本 and 城市 cards are opaque hex, and 末世 has a `--gk-bd` 35rpx blur, which matches the prototype, so those looks are unchanged. |
| LEAD-1b | Story chrome under the pop | `.gpopw` z40 sits above `.tophd` z31: the top bar stays visible, dimmed by the scrim | `.rd-back` was `wx:if … !playKit.show`, so it disappeared while the branch pop was open | DIFF | Now `!(playKit.show && !playKit.pop)`: the back button stays under the scrim (z106 < 900). The story guard still yields while the pop is open. |
| LEAD-1c | System back while the branch pop is open | — | No guard covered the pop: `cy-back-guard` showed only for `playKit.show && !playKit.pop`, so back left the play page | **BUG** | The guard now covers the pop, and `onGameStageBack` → `closePlayKit()` = 先不选，回到故事, the same as tapping outside the card. |
| LEAD-1d | Black page and no top bar in the lead frame | Branch pops open only from the entry card in the story | `playKitState` gives `pop` with `show:false` (no auto-open). The player can only tap the card after the chapter entrance has finished. | **Harness mount order** | `scripts/_shot_states.js` games mode mounted the kit 1000 ms after `continueGate`, mid-way through the chapter-entrance cinematic (`chEnter`). At that point the world and top bar are not shown yet and the centred chapter title is on screen. It now runs `settleRead` first. The material bug in LEAD-1a still applies in real play. |

Tests: `tests/unit/settings-etc-1210.test.js` LEAD-1 (4 tests) and `kitsB-round2-1208` (guard condition updated).

## Lead findings, sweep 2 (2026-12-10 20:55)

| # | Item | Prototype | Mini-program | Status | Finding / fix |
|---|---|---|---|---|---|
| LEAD-3 | Tools sheet 背景音乐 row dimmed while its switch is ON (all 4 looks) | walk.js audrow: both rows always shown at full strength | `index.wxml` `.drow {{musicAvailable ? '' : 'is-off'}}` (opacity .42) whenever the route has no theme music; 旁白 row `wx:if="{{narrationAvailable}}"` | **DIFF** | Both switches are global preferences (owner 11-25: exactly two, 旁白 and 背景音乐), so they are no longer dimmed or hidden per route. |
| LEAD-4 | Settings sheet said 角色语音 (`<npc> 开口说话`) and 背景音乐 (主题配乐); tools sheet said 背景音乐 and 旁白 | Owner 11-25 decision overrides prototype core.js settings() copy; prototype row order kept | `proto-sheets/build.js settingsView` | **DIFF** | Now named 旁白 「把故事读给你听」 and 背景音乐 「这条线自己的音乐和环境声」, word for word as in the tools sheet. Both sheets already bind the same state: `toggleNarration` / `toggleThemeBgm` → `narrationOn` / `themeBgmOn`, re-snapshotted after each toggle. |
| LEAD-5a | Finale card photo slot is a flat colour block (七封信 纸本, 旧物罢工 城市) | finale.js `sc__img img src = S.g.card \|\| S.g.cover`, always an image | `chapter-flip-data.js` `cover = topicCover \|\| lastChapter.cover \|\| ''`, then `cfs__img--none` | **DIFF** | `finaleCover()` falls back in this order: topic cover → last chapter cover → any chapter cover → any stop image. The host then falls back to the reading-page world image (`worldBg`, which is the prototype World's own cover). If the image fails to load (`binderror`), the card swaps to the world image; the colour block is the last resort. |
| LEAD-5b | 城市 finale card see-through | `[data-look=cyber] .sc__face{background:linear-gradient(160deg,color-mix(in srgb,var(--bg) 80%,var(--acc2)),var(--bg))}`: opaque | `.cf--v-board .cfs__face` gradient from `rgba(--lk-b,.2)` to `--lk-bg`, so the top is 80% transparent | **DIFF** | The same gradient now sits as a 20% `--lk-b` overlay on an opaque `--lk-bg` (equal to the color-mix). The 纸本 card is opaque `--lk-card`. 末世 stays the prototype's frosted `rgba(220,228,230,.2)` with a blur. |

## Package budget after merging master (#311, #315)

- After the merge, `pages/play` est was 1927.9 KB. The `play-chapter-flip-async-1209` gate allows at most 1925 KB.
- I moved `cy-walk-mode` (边走边听) to `pages/playkit/components/walk-mode`. It is an async component with a `view` placeholder, the same pattern as `cy-chapter-flip`, `proto-bag` and `proto-sheets`. `subpackagePlaykit` is already preloaded on `pages/play/index`.
- The component has no `require`s and reads only inherited tokens (`--lk-a`, `--cy-ease-walk`).
- `pages/play` est is now 1921.7 KB.
