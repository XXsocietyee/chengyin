# sky-c probe: dialogs over full-screen kits on Skyline (z38 Q79a), root-portal (2026-12-21)

Official:
- [root-portal](https://developers.weixin.qq.com/miniprogram/dev/component/root-portal.html): 「使整个子树从页面中脱离出来，类似于在 CSS 中使用 fixed position 的效果。主要用于制作弹窗、弹出层等。」
  - Base library 2.25.2+; the `enable` attribute 2.26.1+.
  - 渲染框架支持情况：Skyline、WebView.
- [Skyline WXSS](https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html): z-index has no stacking contexts and applies only between siblings.

**Setup:** own DevTools project copy, auto-port 9516, base lib 3.18.2, closed afterwards. A minimal page copies the play page's shape:
- a dialog component inside the `.play` root;
- a later page-level fixed full-screen "kit" with a fixed "camera" panel;
- a sheet component inside the kit.
Each dialog is wrapped in `<root-portal enable="{{portal}}">`.

| Evidence | Result |
|---|---|
| `sky-c-1221-portal-skyline-off.png` / `-on.png` | **DevTools Skyline does not reproduce the phone:** both dialogs draw above the panel even without the portal. With the portal on, both dialogs render in the same place and look the same, so the portal breaks nothing. Phone z39+ has to confirm the stacking. |
| `sky-c-1221-portal-webview-nowrap.png` vs `-webview-enable-false.png` | **WebView:** the same page with the dialogs wrapped in `root-portal enable="false"` against no wrapper at all. PIL difference bbox = **None** (pixel-identical, including the in-flow rows around the components). |
