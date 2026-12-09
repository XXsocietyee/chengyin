# MAPSHEET r7: in-play map pop-up (导航 · 第 N 站)

Source: REVIEW-r7-states.md items 2 and 9. Prototype: `mapPopup()` in `prototype/web/src/world/core.js`, rendered with `OVR={style:null,pal:null}; startGame(GAMES[i]); openChapter(); setTimeout(mapPopup,600)`.

## Root cause
The `map-popup` component was already a port of the prototype's sheet. In play, though, the compass fell back to `openStoryMap()` (the full-screen starfield page with 回到故事 / 全程) whenever the baked flat-map image had not arrived. `openMapPopup()` then showed the map-less "前往下一站" card, because it required `L.img`. Both fallbacks are what the r7 sheets show.

## Prototype skin (measured)
The prototype's map sheet is always `.sh.neutral`: `#1C1C1E` on dark map kinds (Stardust, Survival, Cyber) and `#F2F2F7` (`.light`) on light map kinds (Paper). It has a 34px radius, the shadow `0 30px 80px rgba(0,0,0,.5)` and no rim. Only the buttons take the look's skin: square serif buttons with ink edges in Paper, 10px radius in Cyber, glass buttons in Stardust and Survival. The cream-paper or yellow-rim sheet described in the lane prompt doesn't appear in the prototype render, so the neutral card is kept and already matches. See the shots.

| state | prototype screenshot | difference | fix | still open |
|---|---|---|---|---|
| tap compass, no baked map image | shots/mapsheet-r7/proto-map-*.jpg | opened the full-screen starfield story map | `play-topbar.onNavTap` opens `openMapPopup()` instead | — |
| sheet when the baked image is missing | proto-map-stardust-yimao.jpg | map-less "前往下一站" card, no route, pin, dot or 跟随 | `openMapPopup` draws the embedded map whenever a route layout exists (route, stop pin, player dot, 跟随/全段, 米 · 分钟 · 站名); meters come from the layout's km | the background is the flat MAPKIND colour, not the prototype's procedural street blocks (the stylised street map belongs to the gates lane, review item 4) |
| full-route view | — | was reached only through the compass fallback | a 全程 pill at the map's top-left closes the sheet and opens the existing full-route map; 回到故事 still returns | — |
| no route geometry (fewer than 2 coordinates) | — | — | keeps the existing map-less card (no fake distances) | — |
| skins: Paper / Cyber / Stardust / Survival | proto-map-{paper-chidao,paper-qifeng,cyber-jiuwu,stardust-yimao,survival-yeye}.jpg | none: neutral card and per-look buttons were already ported | — | pixel diff in DevTools (lead) |

## Tests
- `node --test tests/unit/proto-mapsheet-r7.test.js`: 3/3 pass (new tests).
- `tests/unit/proto-pop-1208.test.js`: 12/12 pass. One assertion changed: the old "no `L.img` → plain card" fallback now applies only when there is no route at all, as in the prototype.
- `npm run test:unit` (first push): 19968 tests, 19965 pass, 2 fail. The 2 failures were the package-size guard (pages/play went 0.3 KB over; fixed in the second push) and "R30 切换章节只关闭视频…" in action-ledger.test.js, which fails on master too.
- eslint on the touched files: 0 errors. `ds-hardcode-gate.sh --ci` passes. Action ledger: self-test passes, and `verify-mini-artifacts` passes after `prepare-mini-artifacts`.
- Package size: after merging master (101 bytes of headroom), pages/play is 580 bytes under the 1950 KB guard. The new code was trimmed, and the unreachable WGS-84 → GCJ-02 conversion in map-popup was removed: every caller passes `gcj: true` because node coordinates are already GCJ-02, and the xmas builder converts tree coordinates at build time.
- `action-ledger.test.js` R30: the chapter-pick control id moved from ordinal 104 to 105, because `bind:full` sits above it; the test now uses the new id.
