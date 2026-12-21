# sky-c probe (2026-12-20, DevTools Skyline, base lib 3.18.2 and 3.7.3; own project copy on auto-port 9513, closed afterwards)

Minimal Skyline app: `app.json` renderer skyline + glass-easel + the repo's `rendererOptions.skyline`; page rows render the repo's real `components/cy/icon`.

| Screenshot | What it shows |
|---|---|
| `sky-c-1220-mask-variants.png` | cy-icon (`background-color: currentColor` + `mask-image: var(--cyi-m)`), explicit colour + `mask-image` (percent-encoded / base64), `mask` shorthand, pre-coloured `background-image`, `<image>`: **all cut the shape**. currentColor takes the parent colour. |
| `sky-c-1220-icon-sheet-contexts.png` | Icon inside sheet-like ancestors (3-function backdrop-filter, `::after` conic ring with `mask-composite`, three inset shadows, `styleIsolation: isolated` parent): **all cut**. |
| `sky-c-1220-icon-square-appwxss.png` | Same page plus the repo's `app.wxss`: **every icon becomes a filled square**. Bisected to the `@media (prefers-reduced-motion: reduce)` block (Skyline applies non-dark-mode media queries unconditionally). Any `animation-duration` or `animation-iteration-count` declared on the masked element itself (with or without `@media`, `!important` or not; `animation: none` / `initial` overrides don't help) disables the mask; `transition-duration` does not. |
| `sky-c-1220-icon-before-fix.png` | The mask moved to `.cyi::before` (the `view` tag selector doesn't match pseudo-elements): icons cut again with the full `app.wxss`. |
| `sky-c-1220-avatar-btn.png` | `cy-avatar` (`:host` inline-block) in flex and block parents; `cy-btn` label (`display:flex` then `display:contents`, Skyline keeps the flex). Both laid out as on WebView. The loading spinner draws as a square bracket, see next row. |
| `sky-c-1220-border-radius-mixed.png` | `border-radius: 50%` is **dropped when the border sides have different colours** (`border-top-color: transparent`, or only top/right coloured). Uniform border and background-only circles stay round. Affects every border-arc spinner. |
| `sky-c-1220-icon-final-skyline.png` / `-webview.png` | Final `components/cy/icon/index.wxss` ("new") against the r16-z25 version ("old"), six icons (including the non-square `filter-lines`), the full repo `app.wxss` loaded. Skyline: new cuts every shape, old = filled squares (the owner's bug). WebView: new and old rows are **pixel-identical** (PIL difference bbox = None). |
| `sky-c-1220-spinner-halfclip.png` | Skyline spinner technique: a half-height `overflow:hidden` box whose `::before` is a uniform round ring, rotating about the ring centre (`transform-origin: 50% 100%`). Draws a round half arc; at 60° it still turns about the centre. A `conic-gradient` arc renders, but a `radial-gradient` `mask-image` hole does **not** cut on Skyline, so that route is out. |
| `sky-c-1220-spinner-btn-skyline.png` | Real `cy-btn` loading (primary / secondary / danger) under Skyline with the `sk` branch: round arcs in each variant's text colour. |

## app.wxss reduced-motion block: keep it off Skyline, WebView unchanged

| Evidence | Result |
|---|---|
| `sky-c-1220-gate-candidates-skyline.png` / `-webview.png` | `background: red !important` under each candidate. **Skyline drops** `:not([attr])`, `@supports (display: block)`, `:root …`, `:not([class=""])`; it **applies** `page …`, `@media all and (min-width:0)`, `@media not print`, and even `@media (prefers-reduced-motion: no-preference)`, so media conditions are not evaluated. WebView applies every candidate. |
| `sky-c-1220-gate-supports-nested.png` (left Skyline, right WebView) | `@supports` inside `@media` and `@media` inside `@supports` both compile. Skyline drops both, WebView applies both. The real block wrapped in `@supports` leaves an old mask-on-element cy-icon cut on Skyline. |
| `sky-c-1220-appwxss-supports-skyline.png` | The repo's patched `app.wxss` (`@media (prefers-reduced-motion: reduce) { @supports (display: block) { … } }`) on Skyline: the old mask-on-element cy-icon stays cut. |
| WebView computed style (automator `element.style`) on a view with `transition: opacity 2s` | Patched file with the DevTools system setting off: `transition-duration 2s` (block inactive). Copy with `reduce` → `no-preference`: `1e-05s` / `1e-05s`. The r16-z25 file with the same swap: `1e-05s` / `1e-05s`. So **on WebView the block applies exactly as before** whenever the media query matches. `@supports` changes no selector specificity, so the `!important` cascade is untouched. |

## Mask on `::before` for the shared icons (gk-badge, `.pic--scan`)

The code for these two landed upstream through sky-b (`5415c786`, gk-badge: fill via `color` + `currentColor` on `::before`) and sky-d (`25cda8cf`, `.pic--scan` and its generator). The probe below ran sky-c's equivalent variant (`background` on `::before`, `transition: inherit`); the mechanism and the WebView/Skyline results are the same.

| Evidence | Result |
|---|---|
| `sky-c-1220-page-tag-rule-reaches-components.png` | A page-wxss rule `.rm view { animation-duration: 0.01ms !important; … }` (the shape of pages/play's `.play--reduced-motion view`) **reaches views inside custom components**: the old cy-icon (mask on its own view) and a page-level masked view are filled squares on Skyline; the `::before` cy-icon is cut. So the app.wxss fix alone doesn't cover the in-app reduce-motion setting. |
| `sky-c-1220-gk-badge-pic-scan-skyline.png` | Under that rule on Skyline: new `gk-badge__i` (mask on `::before`) and new `.pic--scan` cut; the r16-z25 versions are squares. |
| WebView pixel comparison | gk-badge new vs old, three badges including the done state: PIL diff bbox = None. `.pic--scan` (`sky-c-1220-pic-scan-webview-control.png`, rows on integer pixels): old/old, new/new and old/new all diff = None. A first comparison showed a half-pixel antialias difference that came from fractional row positions in the probe layout, not from the CSS. |
