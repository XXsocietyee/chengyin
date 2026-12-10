# Lane mp-i18n-core — read docs/cloud-1209/mp-i18n-contract.md first
1. Implement the runtime exactly as the contract says (utils/i18n.js, utils/i18n.wxs, language event bus, formatting helpers, transport header), plus unit tests.
2. Backend: make `ContentLangResponseAdvice` (chengyinhub-system/…) honour an explicit `lang=en` query parameter from mini-program requests (Referer servicewechat.com) while keeping Accept-Language ignored for them and Chinese the default. Unit-test it.
3. 设置 (pages/shezhi): a 语言 / Language row (跟随微信 / 中文 / English).
4. Translate (dictionaries + WXML/JS wiring) the main package and small packages: pages/index, pages/template, pages/talent/list, pages/member/index, pages/roam/index (tab pages), app.json tabBar texts via `wx.setTabBarItem` on lang change, pages/shezhi, privacy, agreement, deregister, userinfo, gerenziliao, mylike, search2, searchmap, square, team, address, addressinfo, crop, and shared components under components/.
