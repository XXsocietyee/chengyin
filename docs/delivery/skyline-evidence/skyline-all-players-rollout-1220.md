# pages/play 全量 Skyline(不走 We 分析 AB 实验)· 1 页说明 · 2026-12-20

Owner decision: ship games on Skyline. This is the config only, on branch `XXsocietyee/r16-skyline-all` (from r16-z25). Not merged; takes effect only when a build containing it is uploaded and released.

## Config diff

`chengyinhub-xcx/app.json`, one line (`rendererOptions.skyline`), three keys added after the five existing migration keys:

```diff
-"rendererOptions": {"skyline": {"defaultDisplayBlock": true, "defaultContentBox": true, "tagNameStyleIsolation": "legacy", "enableScrollViewAutoSize": true, "keyframeStyleIsolation": "legacy"}},
+"rendererOptions": {"skyline": {"defaultDisplayBlock": true, "defaultContentBox": true, "tagNameStyleIsolation": "legacy", "enableScrollViewAutoSize": true, "keyframeStyleIsolation": "legacy", "disableABTest": true, "sdkVersionBegin": "3.1.0", "sdkVersionEnd": "15.255.255"}},
```

- Unchanged: `pages/play/index.json` keeps `"renderer": "skyline"` + `"componentFramework": "glass-easel"`; `app.json` keeps `lazyCodeLoading: requiredComponents` and no global `renderer`. pages/play is the only page that declares Skyline, so the flag only affects pages/play; every other page stays WebView.
- Why app.json and not page json: page config overrides the same app.json key (page.html: 「页面中配置项在当前页面会覆盖 app.json 中相同的配置项」), and the docs don't say whether a page-level `rendererOptions` merges or replaces. A page block without the five migration keys could drop them. app.json is the single place.
- Test pinned: `tests/unit/skyline-skeleton-1220.test.js` now asserts the eight keys. Main package raw 3,089,869 B vs ceiling 3,093,982 B; no baseline raised.
- `glassEaselWebview`: not a documented field on release.html, migration/index.html, page.html or app.html. Nothing added. glass-easel is already the page's componentFramework, as the migration guide requires.

## Sources (official, read 12-20)

- migration/release.html §稳定性 2: 「若小程序已经过充分测试，无需再进行 AB 实验的话……可在 app.json 或 page.json 配置上，使 Skyline 不经 AB 实验而默认打开」. The example uses `disableABTest: true`, `sdkVersionBegin`, and `sdkVersionEnd: "15.255.255"` (「填最大值，否则之后的新版本会不生效」). `sdkVersion*` or `ios/android/ohosVersion*`: 「选其一填写即可」.
- release.html §版本覆盖: 「在不支持 Skyline 的版本自动降级为 WebView 渲染」. Without this config, Skyline only runs via the AB experiment, and 「流量分配到 100%……是 Skyline 和 WebView 各 50%」.
- migration/index.html §环境准备: Android / iOS WeChat ≥ 8.0.40 (base library ≥ 3.0.2); HarmonyOS WeChat ≥ 1.0.10 (base library ≥ 3.11.3).
- page.html: page-level `rendererOptions` needs base library 3.1.0 (`renderer` / `componentFramework` need 2.30.4).
- runtime/skyline/component.html: xr-frame 「暂未支持」; web-view 「暂不考虑」(advice: give that page `"renderer": "webview"`); movable-view 「暂不考虑」.

## Min client / base library

- Skyline: base library ≥ 3.1.0 (our `sdkVersionBegin`) and WeChat ≥ 8.0.40 on Android and iOS. HarmonyOS needs base library ≥ 3.11.3 (WeChat ≥ 1.0.10). The docs' own example uses 3.0.1, below their stated minimum of 3.0.2; we use 3.1.0, the version where page-level `rendererOptions` is supported.
- **Tested on:** Android only (Redmi, WeChat 8.0.80, base library 3.18.2, Switch Render → Skyline, device REPORT z22–z32). **No iPhone Skyline run is recorded.** If the owner wants to cover only what was tested, raise `sdkVersionBegin` (for example to `"3.18.0"`), or use `androidVersionBegin` and leave iOS out (iOS keys need both Begin and End).

## Fallback behaviour

- Older WeChat, base library below 3.1.0, PC / Mac WeChat, and HarmonyOS below the minimum render pages/play in **WebView**, which is today's live renderer and fully tested. Same code, same data; the Skyline-only paths are already guarded on `renderer === 'skyline'`.
- The 开发调试 → Switch Render menu still works on 开发版 / 体验版. A forced WebView/Skyline there persists until switched back to Auto (component.html notes: also affects 正式版 on that phone).

## Rollback

1. Fastest: revert this commit (remove the three keys) and release a new build. pages/play goes back to AB-experiment control, which by default means WebView for everyone unless an experiment is running.
2. Full WebView: also set `pages/play/index.json` `"renderer": "webview"`. Leave `componentFramework: glass-easel`; it works in WebView.
3. No server switch exists. Both steps need a new build and a release. Keep the previous WebView-default version available for 版本回退 in the MP admin panel.

## AR (xr-frame): no impact on this rollout

- Code: AR is `cy-scan-ar` (`pages/playkit/components/playkit-scan/ar`, `"renderer": "xr-frame"`). It mounts only when `shouldUseAr` holds: 显形 scan kit + overlay + `arMode` PLANE/MARKER + VisionKit support. Inline (story-flow) scans never mount it.
- Data (read-only):
  - `artifacts/restore-1219/final_target.json`, `merged.json` and the post-restore prod readback `prod_after.json` contain 21 scan kit configs, all `"arMode": "NONE"`.
  - The carol seed/script SQL under `sql/xmas-*` has no scan kit or `arMode` entries.
  - PLANE/MARKER appear only in client code and the creator editor (`pages/publish`).
  - **No live route or carol topic uses AR.** pages/play has already loaded on Skyline on device with the component declared.
- If a creator later publishes a PLANE/MARKER scan under Skyline, xr-frame is 「暂未支持」. Before that happens, the AR viewer must move to its own `"renderer": "webview"` page, or the publish editor must stop offering AR for Skyline routes. Parked by owner (12-20); not built.

## Other Skyline caveats (already known, not blockers)

- The one page-scroll call in pages/play's component tree (`scene-play-activity-detail` `wx.pageScrollTo`) already returns early when `this.renderer === 'skyline'`.
- No `web-view`, `movable-view`, `editor` or `progress` in pages/play's 133-component tree (scanned 12-20).
- Open Skyline device items stay with the sky-* lanes (REPORT z30–z32).
