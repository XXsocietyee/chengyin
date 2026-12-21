# sky-c probe: scroll-into-view to the inline kit anchor (2026-12-20)

**Setup:**
- DevTools Skyline, base lib 3.18.2. Own project copy on auto-port 9516.
- Minimal page: `<scroll-view scroll-y type="list" scroll-into-view>` with 40 `list-item` paragraphs.
- Item 30 holds a kit block (`padding-top: 24px`) with an absolutely positioned anchor at `top: -150px`. This mirrors pages/play's `chfullKitAnchor` with `ka` = 150.
- A blue line marks the 150 px "HUD" edge.
- Each case scrolls to item 0 first, then sets `scroll-into-view`, then measures the kit block on screen.

Official reference: [scroll-view](https://developers.weixin.qq.com/miniprogram/dev/component/scroll-view.html).
- scroll-into-view: 「值应为某子元素id」.
- type=list: 「只会渲染在屏节点」.
- scroll-into-view-offset: Skyline 3.1.0+, WebView 3.6.0+.

| Case | Result |
|---|---|
| `scroll-into-view = kit-30` (the nested anchor), no animation (`sky-c-1220-kit-into-view-anchor-skyline.png`) | Kit block top at **150 px**: exactly under the HUD line, even when scrolling from item 0 (item 30 not rendered beforehand). |
| Same, with `scroll-with-animation` (`-anchor-anim-skyline.png`) | Kit block top at 150 px. |
| `scroll-into-view = game-30` (the paragraph wrapper) | Kit block top at 0, under the HUD. |
| `scroll-into-view = li-30` with `scroll-into-view-offset = 150` (`-offset150-skyline.png`) | Kit block top at −150 px: a positive offset scrolls further, so the offset would need to be negative. Not used. |

**Conclusion:** the nested anchor is a valid Skyline scroll target. The phone's "kit opens below the fold" comes from two paths:
- **No aim at all:** the in-place branch only ran `liftSoon` / `liftAction`, which measure with `boundingClientRect`. That never answers for off-screen list items.
- **Content growing after a single aim:** the kit content mounts and the paragraphs above are measured again, so a single aim ends up low.

The fix (`kit-aim.js` `SKY_AGAIN_MS`, `index.js` in-place branch) aims by `scroll-into-view` and re-aims twice after mount, Skyline only.

**Not probed:** a growth-then-re-aim round. The DevTools IDE server stopped answering on its port mid-probe, and I did not touch the shared IDE.
