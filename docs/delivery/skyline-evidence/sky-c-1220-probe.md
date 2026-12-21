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
