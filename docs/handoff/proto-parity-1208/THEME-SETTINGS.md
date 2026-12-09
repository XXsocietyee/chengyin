# THEME-SETTINGS: player theme look settings vs. the prototype look model

Branch `proto/theme-settings-1208`, based on `origin/master` `ec527431`.

## Prototype model (spec)

`prototype/web/mp.html` + `src/world/panel.js`, `palettes.js`, `weather.js`, `city.js`:

- 4 looks (`P_LOOKS`): 星尘 / 纸本 / 末世 / 城市.
- Each look has 5 sub-categories with their own names and order (`PAL_ORDER`). The row title changes per look: `panelPaint()` sets `.cp__palh` to 配色 / 纸 / 天气 / 时段.

| Look | Row | Order (stored value → label) |
|---|---|---|
| 星尘 STARDUST | 配色 | DEFAULT 黑 · BLUE 松绿 · RED 红 · YELLOW 黄 · WHITE 白. XMAS 圣诞 is official-only (圣诞寻树). |
| 纸本 PAPER | 纸 | WHITE 宣纸 · RED 红格信笺 · YELLOW 旧纸 · BLUE 牛皮纸 · DEFAULT 乌金笺 |
| 末世 SURVIVAL | 天气 | YELLOW 晴 · BLUE 雪 · DEFAULT 雷暴 · RED **雨** · WHITE 雾 |
| 城市 CYBER | 时段 | WHITE 白天 · BLUE 阴天 · RED 黎明 · YELLOW 黄昏 · DEFAULT 夜晚 |

Label checks against `mp.html`:

- **末世 RED.** `palettes.js` says 沙尘暴, but `weather.js` (mp.html:5476) overrides it to **雨** and draws rain. The mini-program's `theme-look.js` and `proto-world.js` `WEATHER_OF.RED = 'rain'` already follow the built page, so 雨 stays.
- **城市.** `city.js` (mp.html:5601) overrides the labels to 街道·白天 / 街道·黄昏 / 街道·夜 / 地铁·高架 / 弄堂·夜. Those match the prototype's 3D camera paths, which the mini-program does not ship. The mini-program draws the five lit `city-bg.js` frames from `palettes.js` `TIME_OF` instead, so I kept 白天 / 阴天 / 黎明 / 黄昏 / 夜晚 in `palettes.js` order, as the owner listed. **The owner should confirm this.**
- **Fonts.** The prototype has no per-player font picker. Body text (`.ln`) uses the system sans `var(--ui)` on 星尘 / 末世 / 城市 and CY WenKai (楷体) on 纸本. Titles and eyebrows per look are already ported by the looktype lane (`LOOKTYPE-r7.md`).

## Findings and fixes

| # | Finding | Where | Fix | Test |
|---|---|---|---|---|
| 1 | The sub-category row was gated on `wx:if="{{lookView.palettes.length}}"`. In this project's view layer `arr.length` renders empty and evaluates false (DevTools r7, commits beaaddfa / 8ae6f7be), so players likely never saw the row. | `look-sheet.wxml:32` | `view()` now precomputes `hasPalettes`. The sheet has no `.length` left. | `theme-settings-1208` #2, `look-palettes-xfer-20261207` #7 |
| 2 | Arrays that come through component properties or path setData can arrive as `{0:…}`. `normalizeLook` then silently dropped per-chapter `times` / `weathers` and `story.povs`. | `theme-look.js` `chapterList` / `storyOf` | Added `asArray()`, which restores numeric-key objects to arrays when reading. It is in all 3 byte-identical copies. | #7 |
| 3 | The row title was 「主题配色」 for every look. | `look-sheet.wxml`, publish-check preview, story-preview pop, summary rows | Added `paletteHead(style)`, giving 配色 / 纸 / 天气 / 时段. | #1, `theme-look` #11 |
| 4 | The row used the colour order 黑 松绿 红 黄 白 for every look. | `theme-look-editor.js` `view()`, `fabu/index.js` story preview | Added `PALETTE_ORDER` and `paletteRow(style)`, which follow the prototype order. The story-preview pop showed colour names (黑 / 松绿 …) under 纸本 / 末世 / 城市; it now shows the per-look names. | #1 |
| 5 | Duplicate controls. 纸本 had 纸张 (KRAFT / XUAN / CARD) next to 纸 (5 papers), and 末世 had 天气 (climate, 6 values incl. 沙尘暴) next to the 天气 sub-category. | 高级 → 画面 | The editor no longer offers the old per-style params. Stored `params` are still read unchanged. 末世's `climate` is kept in sync with the sub-category (the play vignette in `index.wxss` reads it), including on a style switch. | #3, `theme-look-editor-presets-1208` #3 |
| 6 | Dead controls. 浮尘 / 飘动 / 光色 (星尘) and 变化 (末世) are read only by `look-fx.js`, and the play page skips `look-fx` for every look `proto-world.handles()` draws (星尘 / 纸本 / 末世, `index.js:2189`). 纸张 has no play rule; only the editor preview tinted KRAFT / CARD, which contradicted 宣纸 etc. 印章 is read nowhere. 霓虹 / 电流 / 故障 (城市) and 纸纹 / 屏幕边缘 still have CSS / `look-fx` effects but are not in the prototype model. | 高级 → 画面 | Removed from the editor. Removed the two preview-only `look-paper--kraft/card` tints, so the preview matches play. Old stored values still render the same in play. | #3 |
| 7 | 城市 showed a theme-level 时段 row (清晨 / 正午 / 日落 / 夜晚) next to the 时段 sub-category, the same way 末世's theme-level 天气 used to sit next to its 天气 sub-category. | 高级 → 天气与时段 | Hidden for 城市, and `tod` is dropped when switching to 城市, as `weather` already was for 末世. Per-chapter weather / time overrides stay for every look. | #3, `home-look-xfer-20261207` #3 |
| 8 | 字体 「手写」 is not handwriting in play. On every configured look the reading view (`.chfull.is-proto`) renders HAND as the prototype's per-look body font (sans, or 楷体 on 纸本). | `theme-look.js` STORY_FONTS | Renamed it to **跟随风格**. The stored value stays `HAND`, so old themes are unchanged. Font chips and preset swatches now preview the resolved face via `fontCls()` (纸本 楷, others 黑). | #6 |
| 9 | On 纸本 a player's font pick never applied. `.play.look--paper .chfull.is-proto .chfull__para` forced 楷体 and beat `.story-font--song/kai/hei/bold .cy-story-hand` on specificity. | `pages/play/index.wxss:2337` | The 楷体 rule is now scoped to `.story-font--hand` (跟随风格). Size and line height still apply to every font. | #6 |
| 10 | Round trip. I checked that every look × sub-category (20) × font survives editor tap → `_lookPayload()` → reopen → selected chips → play `lookClass`, and that play has tokens, a paper sheet, a weather or a city frame for each of the 20. | — | No bug found. | #4, #10 |
| 11 | Old `look_json` rendering. The five official looks in `sql/draft_20261207_theme_fixes.sql` give byte-identical `lookClass` and `normalizeLook` before and after. | — | Normalise on read; no data migration. | #8 |
| 12 | Role gates. The client look editor has none (`look-sheet.wxml`, `theme-look-editor.js`, and the `topic-detail-sheet.wxml:79` entry are unconditional). `/api/topic/create` and `/update` are member endpoints; `ThemeLook.normalizeForCreator` rejects only XMAS unless the topic already stores it. Publishing a paid theme asks for publisher real-name, but that is not a look gate. **Ordinary players see the same settings as official accounts, except 圣诞.** | — | None needed. | #9 |
| 13 | JS / Java value domain. Stored values did not change (styles, palettes, fonts, params), so `ThemeLook.java` needs **no backend change**. The test pins the Java sets against the JS lists. | `ThemeLook.java` | No change. | #5 |

Tests are in `tests/unit/theme-settings-1208.test.js` unless another file is named.

## Harness (`scripts/_shot_states.js`)

- `MODE=looks LOOK=PAPER PAL=RED STATES=read` gives `looks/paper-red-read.png`. `LOOK=PAPER/RED` means the same. `FONT=KAI` adds the font, giving `looks/paper-red-kai-read.png`. `LOOK=CYBER` alone gives its 5 sub-categories.
- `MODE=sheet [LOOK=… PAL=… FONT=…] [ADV=1]` opens `pages/publish/fabu` and presets `formData.look`. It then calls the real `openLookEditor()` and saves `sheet/<style>-<palette>.png`. The manifest records `palHead`, the selected chip and `hasPalettes`. It never saves. If the page redirects (login), the manifest records a note.
- `--plan` works for both modes. The unit test is `shot-states-harness` #18.

## Why some arrays lose `.length` in the view (not proven)

There are about 1,000 `{{….length}}` bindings, and most of them work, so the failure depends on how the data arrived. The three confirmed cases have this in common:

| Case | How the array reached the view |
|---|---|
| `proto-pop` `acts` (beaaddfa) | A component property declared `type: Array`. Callers bind it as a WXML array literal or a page field. |
| `proto-bag` stats / stamps rows / pips (beaaddfa) | Arrays nested inside `type: Object` component properties (`bag`, `stamps`). |
| chapter route `item.route.stops` (8ae6f7be) | An array nested in a `wx:for` item of `chapterParas`. The page updates that list with path-style `setData` (`'chapterParas[' + i + '].flick'`, `index.js:2140/2157/4529`). |
| `look-sheet` `lookView.palettes` (this PR) | An array inside a page object (`lookView`) that `onLookAdvanced` also patches by path (`'lookView.adv'`). |

Working hypothesis: when an object holding an array is sent across the logic → view boundary in pieces, the view layer's diff/merge can rebuild the nested array as an index-keyed object (`{0:…,1:…}`). Pieces here means a component property, or a path-style `setData` on a sibling key. `wx:for` still iterates such an object, so the list renders, but it has no `length`, so `{{x.length}}` is empty and false. That matches "the list shows but the count / `wx:if` is empty". Plain top-level arrays set whole are never path-patched, which is why most bindings work.

To confirm in DevTools (I can't from this cloud lane):

1. On the fabu page, run `p.setData({'lookView.adv': true})` after `openLookEditor()`.
2. In the WXML panel, check whether `lookView.palettes` shows as an Array or an Object.
3. Repeat with a whole-object `setData({lookView})` and compare.

If confirmed, there are two safe patterns, both used here:

- Precompute booleans and counts in JS (`hasPalettes`, `count`, `counts`).
- Normalise numeric-key objects with `asArray()` (`theme-look.js`) wherever logic code reads an array back from `this.data` or properties.

## Still open

- **`.length` in WXML elsewhere.** Per the lead's note (12-09), I did not mass-rewrite. In the theme-settings flow, the only `.length` was the sub-category row gate in `look-sheet.wxml`, and it is fixed. The sheet's components (`cy-look-preview`, `proto-sheet`, `cy-sheet`) have none.
- **迟到情书 font change.** The official look stores `storyFont: SONG` on 纸本. Until now 纸本 forced 楷体, so it showed 楷体. With fix 9 it shows 宋体, which is what the stored value says, but the prototype shows 楷体 for 迟到情书. If the owner wants 楷体 there, the official row should store `HAND` (跟随风格). That is a data change, and the owner has to run it.
- **爷爷的画.** It stores `palette: BLUE` (雪) with `climate: RAIN`, so its play vignette is the rain one under a snow sky. That is pre-existing official data, and I left its rendering unchanged per the brief.
- **城市 labels** need owner confirmation. The lead's note (12-09) says to follow the prototype exactly. The prototype has two layers for 城市:
  - `palettes.js` 白天 / 阴天 / 黎明 / 黄昏 / 夜晚. This is the owner's list, and it is what `city-bg.js` actually renders: five lit frames of the same model.
  - `city.js`'s later override 街道·白天 / 街道·黄昏 / 街道·夜 / 地铁·高架 / 弄堂·夜, in order white, yellow, default, blue, red. That override describes camera paths the mini-program does not render.

  Using the override would label an overcast street frame 「地铁·高架」, so I kept the `palettes.js` names. Switching is a one-line change to `PALETTE_LABELS.CYBER` / `PALETTE_ORDER.CYBER`, but only after new frames for those camera paths exist.
- No WeChat DevTools in this cloud lane. Screenshots of the 20 combinations and of the sheet need the lead to run `MODE=looks` / `MODE=sheet`.
