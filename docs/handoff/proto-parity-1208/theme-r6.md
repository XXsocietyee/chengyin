# theme · round 6 — Survival play backdrop

Task (FEEDBACK-games-r6 "Survival update" / "## theme"): make the Survival play page near-black with drifting dust, drop the slate-blue gradient and rain, and fix the card sitting about 24 px too high.

## Finding: the r6 Survival reference shots do not show mp.html's Survival look

I rendered `prototype/web/mp.html` (branch `design/prototype-web` @ `faa58433`, the latest) in headless Chromium at 390×844 with the same driver as the prototype panel: `OVR = {style:'survival', pal:'default'}; tryGame('sort')`, then waited 6.5 s.

| state | file | backdrop |
|---|---|---|
| mp.html · 一猫三主 forced to Survival / default (the r6 shot's setup) | `theme-r6/proto-mp-survival-default-sort.jpg` | `weather.js` storm sky `#1A2233 → #090D18`, cloud bank, rain streaks, lightning |
| mp.html · 爷爷的画 (a real Survival topic, palette BLUE) | `theme-r6/proto-mp-survival-yeye-sort.jpg` | `weather.js` snow sky with falling snow |

In `weather.js`, `World.prototype.d_survival` always paints the weather sky for the palette (`WEATHER_OF`: default = storm, blue = snow, red = rain, yellow = clear, white = fog). Nothing in the prototype draws a near-black page with white specks for Survival.

The r1 and r6 Survival reference shots (`shots/games-r1/proto-survival-default-*.jpg`, the left panel of `shots/games-r6/survival-default-*.heat.png`) show white specks and faint shards on near-black. That is the **stardust** World (`world.js`), drawn under a Survival-skinned card, with the 3D 一猫三主 cat. The capture most likely kept the World canvas from the topic's own look (一猫三主 is STARDUST) after the look was switched to Survival. The mini-program's slate-blue storm sky with rain already matches mp.html's real Survival look.

**Card position:** in my mp.html renders the sort card's hazard stripe is at about y 190. That is where the mini-program puts it (about y 194), not y 218. The 24 px in the r6 heat map comes from the reference capture's scroll position (`tryGame` scrolls with `rd.scrollTo(card.offsetTop - 220)`), not from the look tokens.

## What I did not change, and why

- I left the mini-program's Survival backdrop as the weather sky. Repainting it near-black with dust would move it away from mp.html, and from the Survival reading page, gate and finale, which the earlier rounds already matched.
- I did not change any look tokens for the card offset; the mini-program already sits where mp.html puts it.

## Recommendation

Recapture the 35 Survival prototype shots with the World rebuilt for the Survival look. The simplest way is to start from a real Survival topic (爷爷的画) or call `restyle('survival','default')` before `tryGame`. The re-render script is `theme-r6/render-proto-survival.js` (`node render-proto-survival.js <outdir>` with the prototype served from `prototype/web`). Expect the Survival median to drop to about the other looks' level without any mini-program change. If a gap is left after the recapture, send me the new heat maps and I'll port it.

## Player theme config still offers Survival

- 发布页 → 画面风格: 末世 is one of the four style tiles. The presets 爷爷的画 (末世 · 雪) and 雪原 apply it in one tap. The preview draws the look's palette, the 末世 cut corners and the first chapter's light (`tests/unit/theme-look-editor-presets-1208.test.js`, `tests/unit/theme-look-universal-1208.test.js`, both green on this branch).
