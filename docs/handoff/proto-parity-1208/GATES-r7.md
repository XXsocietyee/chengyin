# GATES r7: route fly-in never black, intro credit line

Base: origin/master 71b68d47. Branch `proto/gates-r7-1208`. Items 4 and 8 of `REVIEW-r7-states.md`. Finale (item 7) belongs to lane FINALE and is not touched here.

| state | prototype shot | difference | fix | still open |
|---|---|---|---|---|
| fly-mid / fly-end (all 5 routes) | `shots/gates-r7/jiuwu-flymid.jpg`, `jiuwu-fly-end.jpg` | In DevTools the screen is pure `#000` (sampled from `st-jiuwu-1.jpg`): the `.op2__black` curtain stays at opacity 1, and the `0/7 关` pill and the route card never appear. The baked manifest never reached the preview: the intro reads **1.46 km** (the distance computed from stop coordinates) where the prototype reads 1.77 (`maps/9914301.json`). So `img` was empty, and with no image the plane is only the background colour. | `pages/playkit/utils/fly-street.js` (new; `route-fly` loads it with `require.async`, so it doesn't count against pages/play): when no baked image exists or it fails to load (`binderror` → `onImgErr`), it draws a stylised street map on an offscreen canvas using the prototype's `VMPAL` colours. The map has three road grades with casing, buildings with a raised top, a few parks, and a street laid under the route. The result is a JPEG data URL of about 125 KB, drawn at 900 px on the long side. The curtain no longer depends only on per-frame CSS variables: a `blackOff` class sets opacity 0 once the timeline's black reaches 0. Each frame is wrapped in `_safeRender`, so an error removes the curtain and the loop keeps running. The route card's CSS variable defaults are now its final state (`--co 1`, `--cy 0`, `--cs 1`, `--cb 0`); every frame still writes the animated values. The missing `;` after `--glowa` is fixed; it had swallowed `--s`, so line widths and marker scale fell back to 1. | The exact DevTools cause is not proven. I can't run WeChat DevTools here, and the timeline works in Node: it sends black 1→0 by about 1.6 s and the card at about 9 s on all 5 fixture routes. **Harness:** `_shot_states.js` doesn't pass `MAP_BASE`, so the preview fetches `maps/<id>.json` from OSS, and DevTools didn't get it. To shoot with the real baked maps, serve `assets/xfer-20261207/maps/` and run with `MAP_BASE=http://127.0.0.1:8765/maps/`. The harness is unchanged. |
| intro (旧物罢工) | `shots/gates-r7/jiuwu-intro.jpg` | The credit line was at `bottom: 22px + safe-area` while the button group sits at `bottom: 76.9rpx` without a safe area. On a notched screen the credit landed on 先听老电表说两句. | `.st-intro__credit` now uses `bottom: 22px` (prototype `city.css:5`; the prototype's nowrap/ellipsis is left out for package size, the credit fits on one line). It sits about 4.5 px under the ghost button, as in the prototype (ghost bottom 752, credit top 756). | The same overlap on the reading page (item 11) belongs to lane read. |

Reference of the fallback map: `shots/gates-r7/fallback-street-map.jpg`. The yellow line is drawn only for this preview; in the app the route is drawn by the component's segments.

Files outside the lane:
- `pages/play/index.wxss` (one line, `.st-intro__credit`);
- `pages/playkit/utils/fly-street.js` (new, loaded asynchronously).

Package size: after merging master 0e994cb9 (1996547 B est), pages/play is 1996766 B est, 34 B under the 1950 KB (1996800 B) per-package test, under the 1950 KB per-package test. To stay under it, the route card's pin icon keeps only `-webkit-mask`; the duplicate unprefixed `mask` with the same SVG is gone (iOS WebKit and Android Chromium both read the prefixed form). pages/playkit grows about 2.8 KB.

New test: `tests/unit/route-fly-never-black-r7.test.js` (5 tests).

## Follow-up after the live probe (head bfead003 was still black)

The probe on chidao in fly-mid showed:
- page: `routeFly.show` true, the layout present, `img=""`;
- component: `ready=false`, `vars=""`, `segs=[]`;
- no image or canvas nodes on the page.

**(a) Why `img` is empty.** `wx.request` to `http://127.0.0.1:8765/…/maps/<id>.json` fails inside DevTools. `chengyinhub-xcx/project.config.json` doesn't turn off `urlCheck`, and DevTools checks request domains by default, while image loads are never domain-checked. The page then falls back to the layout computed from stop coordinates, and that layout carries no image; the intro reading 1.46 km instead of 1.77 shows the same thing.
- **Harness fix:** `_shot_states.js` now fetches `MAP_BASE/<id>.json` on the Node side (`mapsTable`), and the `wx.request` mock answers those URLs with status 200. It also re-parses the JSON inside the mini-program runtime, so arrays belong to that runtime.
- **App side:** the manifest is also accepted when it arrives as a string. When the page falls back, the reason is stored on `page._flyWhy` (`errMsg` or `manifest <status>`), so a probe can read it.

**(b) Why the component never initialised.** I didn't find the exact throw: it doesn't reproduce in Node with all 5 real manifests and JSON-cloned layouts. One certain cause was my own change in bfead003: `_build` called `require.async` *before* its first `setData`, so a synchronous throw there left `ready=false`. The init no longer depends on anything that can fail silently:
- **`_try()`:** builds from a JSON copy of the layout, so arrays handed in from another JS runtime become ordinary arrays. If the build throws, the error goes to `component._err` and `console.error('[route-fly]', …)`, and the next tick tries again.
- **Order:** the street-map `require.async` runs after `setData` and inside `try`.
- **Watchdog in `attached`:** every 300 ms it retries the build, which covers a layout that arrives late or an observer that never fires. At 4.5 s the curtain is forced off; at 15 s, if the card still isn't showing, it is forced on and the per-frame variables are cleared, so the card falls back to its settled-state CSS defaults.

Size: the flag SVG was re-encoded as one `<path>` and renders pixel-identical (mean difference 0), and the four `.op2__s:nth-child` rules became one inline style using the index. pages/play stays under 1950 KB.

To debug in DevTools: `getCurrentPages().pop()._flyWhy`, and `getCurrentPages().pop().selectComponent('#routeFly')._err`.
