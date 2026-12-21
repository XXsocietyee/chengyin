# sky-c probe: gradient colour stops in rpx (2026-12-20)

**Setup:**
- DevTools base lib 3.18.2, iPhone 12/13 Pro simulator. The window is 390 px wide, so 1rpx = 0.52 px (not 375, which makes rpx-vs-px drift visible).
- Own project copy on auto-port 9516, closed afterwards.
- Each row puts the r16-z25 form ("old", left) next to the new form ("new", right).
- WebView comparisons use a PIL difference on crops with integer device-pixel offsets.

Official reference: [Skyline WXSS](https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html).
- `<gradient>` lists only `linear-gradient()`, `radial-gradient()` and `conic-gradient()`; there is no `repeating-*`.
- `background-size`, `background-position` and `background-repeat` are listed.
- `background-image` and `mask-image`: 「不支持多张图片」.

| Evidence | Result |
|---|---|
| `sky-c-1220-gradstops-first-skyline.png` | **Skyline.** Every `repeating-linear-gradient` (old strip, paper, flip) draws **nothing**. Old rpx radials draw a soft blob (ring, pulse). Linear tiles with % stops (strip, paper, flip, grid) draw hard edges. A radial with `background-size` is **not tiled**: the % dot grid becomes one large dot over the whole box, and the 42rpx pulse ring is sized to the whole box. Gradient `mask-image` (fade or half cut; rpx, px and % stops alike) **does not cut at all**. |
| `sky-c-1220-gradstops-radial-tile-skyline.png` | **Skyline.** Radial with an explicit radius (`circle 3rpx`, `circle 21rpx`, `circle 2rpx`) draws **nothing**. px stops in a tiled radial give a single dot. A linear tile with `repeat` works. So no form draws the tiled dot grid (wash-circle) or the bead string (xmas-finale) on Skyline. |
| `sky-c-1220-gradstops-final-skyline.png` | **Skyline**, forms as committed. All draw: strip (also at its real 10rpx height), paper, flip, ring (`circle closest-side` %), pulse (`closest-side` of its own 127rpx box: 26.77% / 33.07%) and grid (3.125%). |
| `sky-c-1220-gradstops-final-webview.png` | **WebView, same rows.** Grid is pixel-identical. Flip's stripe edges are at identical pixels; the only differences are antialiasing (588 px, max 70/255). Ring is antialiasing only (52 px, max 64). Pulse is about 1 px off, because Chrome rounds the old 42rpx tile to whole pixels. Strip and paper with a % tile alone are **not** identical: Chrome rounds the 38.18rpx tile to whole pixels, so the stripe period is about 4% off. So pulse, strip and paper keep the original on WebView (next rows). |
| `sky-c-1220-gradstops-fallback-skyline.png` | **Skyline.** `background: <% tile>; background: <original repeating>;`: Skyline drops the whole repeating declaration and keeps the tile (row "strip"). The longhand variant (`background-image: repeating…; background-size: auto`) loses the tile, so only the shorthand pair works. Paper with base vars plus an `@supports` override draws the tile (Skyline drops `@supports`; see `sky-c-1220-probe.md`). |
| `sky-c-1220-gradstops-fallback-webview.png` | **WebView.** The same pair and the `@supports` override are **pixel-identical** to the old rows. The only differing pixels in the first row are the DevTools capsule button, which overlaps it. |

`sky-c-1220-gradstops-probe-last.wxss` is the stylesheet of the last probe round (the fallback rows).
