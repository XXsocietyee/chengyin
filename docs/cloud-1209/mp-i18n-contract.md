# Mini-program i18n contract (shared by lanes mp-i18n-core / -play / -roam)
Owner 12-09: every player-facing app ships Chinese AND English. The mini-program (chengyinhub-xcx) is Chinese-only today. Three lanes work in parallel against THIS contract; mp-i18n-core implements the runtime, the others only write dictionaries and use the API.

Runtime (implemented by mp-i18n-core in `chengyinhub-xcx/utils/i18n.js` + `utils/i18n.wxs`):
- `lang()` → 'zh' | 'en'. Order: user choice (storage key `cy.lang`, set from 设置 → 语言 / Language), else `wx.getAppBaseInfo().language` startsWith 'zh' → 'zh', else 'en'. WeChat users default to zh.
- `register(ns, { zh: {...}, en: {...} })` — each page group registers its own dictionary file `i18n/<ns>.js` placed INSIDE its own package/subpackage folder (main-package dictionaries only for main-package pages) so the package-size ratchet is spread across subpackages.
- `t(ns, key, params?)` → string; `{name}` placeholders; plural: `t(ns, key, {count})` picks `key.one`/`key.other` in en.
- Page helper `i18n.attach(page, ns)` sets `this.data.L` = the current language's flat dictionary for `ns` and re-sets it on language change (event bus `cy:lang`). WXML uses `{{L.key}}`; dynamic text in JS uses `t()`.
- Formatting helpers in i18n.js: `fmtDate(ts)`, `fmtDistance(m)`, `fmtCount(n, unitKey)`, `fmtMoney(cents)` (¥ in both) — same rules as the iOS app's TRANSLATION.md (copy that glossary into `chengyinhub-xcx/docs/TRANSLATION.md`).
- Requests: `utils/transport` adds `Accept-Language: en` (and `lang=en`) when lang() is 'en', so the backend (#250, merged) returns English server content. NOTE: #250 ignores Accept-Language for Referer servicewechat.com — mp-i18n-core must change that backend rule to honour an explicit `lang=en` query param from the mini-program (backend file ContentLangResponseAdvice), keeping default Chinese.

Rules for every lane:
- No new @keyframes, no layout-property transitions, package-size ratchet must not be exceeded (move dictionaries into subpackages; if a package still exceeds, report it rather than raising the ratchet).
- Tests: add/adjust `tests/unit/*` for your pages; run `cd chengyinhub-xcx && npm ci && npx jest <your tests>` (or the repo's test runner) and the static checks the CI runs.
- Player pages only. Merchant (`pages/merchant`, `pages/coop`, merchant-only screens) stay Chinese.
- Branch `cloud/1209-<lane>` from origin/master, draft PR into master. Never merge, never push to master.
