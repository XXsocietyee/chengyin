# 城瘾 HTML prototype — the spec for the mini-program (2026-12-07)

This branch holds the owner-approved HTML prototype. **The mini-program (`chengyinhub-xcx` on `master`) must match it one-to-one**: layout, sizes, colours, images, copy, interactions and animations ("UI/UX pages and the spiral/perspective animations must be exactly the same as the HTML").

## Open it
- `web/mp.html` (mini-program flavour) and `web/app.html` (app flavour) are the built pages. Serve the `web/` folder (e.g. `python3 -m http.server -d prototype/web 8080`) and open `http://127.0.0.1:8080/mp.html` in Chrome at a 390×844 phone viewport (the page shows a phone frame + a settings panel on the right: 主题 / 外观 / 配色 / 章节 / 玩法).
- Rebuild after editing sources: `python3 prototype/tools/build_world.py prototype/web/src/data/snap.json` (writes mp.html / app.html).
- Audio files are not included (licensing); audio URLs will 404 — irrelevant for visuals (the product has no UI sound anyway).

## Where things are (`web/src/world/`)
| Area | Files |
|---|---|
| Play page core, brief, route flyover, top bar, corner mini-map + `mapPopup()`, backpack, tools sheet | `core.js`, `world.css`, `v4.css`, `panel.js` |
| Looks (星尘/纸本/末世/城市/圣诞), palettes, backgrounds reacting to scroll | `palettes.*`, `paper.js`, `paperlook.css`, `world.js`, `weather.js`, `city.js`, `glass.js`, `dither.js`, `ink.js`, `prism.js`, `fx.js`, `xmas.js` |
| Chapter gates / transitions / finale | `gates.js`, `intro.js`, `finale.js` |
| Maps (flyover, flat map, leg map) | `map.js`, `map3d.js`, `vmap.js`, `flatmap.js`, `island.*` |
| Popups + finger-press springs | `popskin.*`, `spring.js`, `gameskin.*` |
| Game kits (44) | `games.js`, `moregames.*`, `stopgames.js`, `stop.js`, `kits.js`(unused), `dice3d.*`, `items3d.js`, `stamps.js`, `stats.js`, `hints.js`, `character.js`, `pet3d.js` |
| Walk mode | `walk.js` |
| Home / tickets | `home.*` |
| 圣诞寻树 | `xmasgame.js`, `xmasgame.css`, `xmas.js`, data `web/src/data/xmas/*` |
| Data | `web/src/data/snap.json` (= `docs/handoff/official-20-topics-snapshot.json` on master) |

Globals in the page: `GAMES`, `startGame(GAMES[i])` (set `OVR={style:null,pal:null}` first), `S` (state), `openTools()`, `mapPopup()`, `openWalk()`, `xmasCity('sh')`.

## Method for porting (owner decision)
1. Translate each screen from the **rendered** prototype (DOM + computed styles → WXML/WXSS, px→rpx ×750/390); hand-port only JS behaviour (WXS / `this.animate`, no new `@keyframes`).
2. Maps: baked images of the prototype's own dark map + projected overlays (no Tencent `<map>` on those screens).
3. Verify every screen by pixel diff against the prototype (≤5%) in WeChat DevTools (done locally by the PARITY lane).
