# sky-c: square frame around every cy-icon on Skyline (owner, iPhone z46) (2026-12-22)

**Reproduced in DevTools Skyline** (own copy on port 9516, base lib 3.18.3, page in the `pages/play` subpackage rendering the real `cy-icon`). Every icon gets a faint 1px square frame in its own colour, at every size (`sky-c-1222-icon-frame-zoom-before.png`, `-skyline-before.png`).

**Mechanism, by elimination:**

| Variant | Frame? |
|---|---|
| `background-color: transparent` | gone, so the frame is the icon's own fill |
| no `-webkit-mask` shorthand | still there |
| `mask-repeat: repeat` | still there |
| mask shrunk to a dot | still there: the frame does not depend on the mask |
| full-box `linear-gradient(currentColor…)` fill | still there |
| fill drawn 92% centred | **gone** |
| `calc(100% - 2px)` fill | still there: Skyline ignores calc() in background-size |
| `::before` 200% inside an `overflow:hidden` host | much fainter, but not gone |

So Skyline (desktop engine and iPhone alike) leaves the anti-aliased edge pixels of a painted area unmasked: wherever the fill ends, a 1px line shows.

**Fix (`components/cy/icon/index.wxss`):**
- On Skyline the fill is a centred 92% `linear-gradient(currentColor, currentColor)`.
- An `@supports (display: block)` block placed right after restores `background-color: currentColor` for WebView. Skyline drops whole `@supports` blocks.
- Glyphs that reach the box edge keep a full fill: copy / qr-scan / repost / scallop / trash-2 at 100% 100%, filter-lines at 100% 92%. Measured on all 78 icons on Skyline: with the 92% fill these lost pixels.
- Also added the `-webkit-mask-image/-repeat/-position/-size` longhands (same values). Skyline's property table lists only `mask-image`.

**filter-lines:** its source is 18×14 with intrinsic size and `preserveAspectRatio="none"`. Skyline tiled it into horizontal bars and stretched it, unlike WebView's letterboxed `contain`. `scripts/ds-build-icons.py` now emits a square-viewBox variant (`0 -2 18 18`; the drawing doesn't move) for Skyline, and the original inside `@supports` for WebView.

**Proof:**
- **WebView:** all 78 icons at 24 / 32 / 44 / 64rpx, old vs new: PIL difference bbox **None** at every size. The sizes are confirmed distinct, so these are four real comparisons.
- **Skyline:** all 78 at 64rpx. The only change inside the icon box is filter-lines, which now matches WebView's geometry. Elsewhere only the frame pixels changed (`-skyline-after.png`). The six edge-glyph icons may keep a faint frame.

**Not done:** (b), setting `--cyi-m` on `::before`. Glyphs render, so the inherited variable works; it would have cost about 1.6 KB.
