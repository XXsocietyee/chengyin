# Cloud review 8: growth funnel (discovery → purchase → city pass → play → share/referral → repeat)

- **Reviewer:** city-review-8 (growth)
- **Date:** 2026-12-21
- **Mode:** read-only. No code changes, no production access.
- **Baseline:** `origin/r16-z25` (next release; line numbers refer to it unless noted), compared with `origin/master` @ 8026a0c9 (live). r16-z25 is master plus 431 commits; master has no commits that r16 lacks.
- **`[LIVE]`** means the same behaviour exists on master today.
- **Confidence:**
  - *High*: I read the code and confirmed the line.
  - *Med*: an agent traced it and I checked part of it.
  - *Low*: it depends on runtime config or data I cannot see, such as `sys_config` flags or production data.

## Executive summary (10 lines)

1. Growth is held back by **discovery and the loop after the game ends**, not by the ¥29 detail page. The detail page is solid: price on the CTA, login only at checkout, reviews, and a free-chapter paywall.
2. The home first screen does not say what 城瘾 is, shows no price, and gives half its CTAs to "我的票夹". Most of the home sections below the hero are aimed at suppliers (clubs, merchants, publishing).
3. The ¥1000 carol draw is not on home at all ("1000" does not appear in `index.wxml`). The carol section is 7th, and the Xmas popup never shows on a first launch.
4. **P0 compliance [LIVE]:** the carol redemption steps read "保存图片 › 分享给朋友 › 凭领取码联系客服". That implies share-to-redeem (诱导分享). The draw itself has no written rules, and entry happens by DM on Xiaohongshu.
5. **P0 [LIVE]:** on iOS, the city pass, duo/squad tickets and gift passes are offered and then fail after the order is created with "暂不可购买". The seasonal gift and pass revenue is closed to iPhone users.
6. **P0 [LIVE]:** the only route-end share that carries attribution (settle → `landing?k=r`) drops `ref` on "去看看". The settle Moments card opens a page that needs login ("登录后查看结算"). So every referral that starts after a finish is lost.
7. **P1:**
   - After paying, the buyer lands in the 票夹 instead of "开始游戏"; the play path is dead code.
   - The phone number is required through `getPhoneNumber`, with no other way to enter it.
   - The subscribe dialog appears just before the cashier.
   - Sold-out is only shown after the pay tap.
8. **P1:**
   - There is no "单买 ¥X / 省 ¥Y" line for the pass.
   - There is no upgrade credit.
   - The pass is not mentioned on the detail page.
   - There is no second-route offer at finish.
   - The next-route card is below the fold and chosen only by distance.
   - The recall subscribe template is empty.
9. **r16 regression:** the buy-sheet ticket-type icons (`icon_one/two/team.svg`) were deleted in efef5681 but are still referenced. Every segment in the buy sheet will show a broken image.
10. Highest-leverage fixes this week:
    - Hero value line with "¥29 起".
    - Carol rules sheet, with the share step removed.
    - Hide or label iOS-blocked products.
    - Keep `ref` through the landing page.
    - "开始游戏" on the purchase reveal.
    - Pass savings line.
    - Finish-time "第二条 8 折" coupon.

---

## P0: fix before (or with) r16-z25

### P0-1 Carol redemption implies share-to-redeem; the ¥1000 draw has no rules `[LIVE]`

**Where:**
- `chengyinhub-xcx/pages/playkit/components/xmas-finale/index.wxml:61`. On master it is at `pages/play/components/xmas-finale/index.wxml`, with the same text.
- `pages/playkit/components/carol-end/index.wxml:119-122`. The primary button is `open-type="share"` "分享给朋友", placed above "保存图片" / "领取抽奖凭证".
- `pages/playkit/components/carol-trees/index.js:23`: `DEFAULT_PRIZE = '集齐 5 棵、走完全程，截图圣诞树合集，小红书私信「城瘾」参加千元抽奖（1 月 3 日抽出 1 位）'`.
- Server gate: `XmasCardClaimApplication.java:851-880`.

**What the user experiences:**
- The steps "保存图片 › 分享给朋友 › 凭领取码联系客服" read as "share, then redeem".
- The largest button on the reward screen is "分享给朋友".
- The only rule text is one line. It names neither the prize, the organiser, the eligibility, how the winner is announced, nor how the prize is paid out.
- Entry is a screenshot sent by DM to another platform.
- The server does **not** require a share (`carol-end/index.js:229`), but the UI suggests it does.

**Why it matters:**
- 《微信小程序平台运营规范》 (developers.weixin.qq.com/miniprogram/product/) bans 诱导分享, which includes implying that a reward depends on sharing. It also restricts steering users to third-party platforms.
- A draw tied to a paid route is 有奖销售 (反不正当竞争法 第十条). It needs clear disclosure of the prize, the odds or number of winners, and the draw time and method.
- A takedown in the middle of the season would hit the only seasonal growth lever.
- A rules page also helps conversion: players trust a draw with written rules.

**Fix:**
- Remove "分享给朋友" from the steps. Make "领取抽奖凭证" the primary button, and move share to a secondary text button.
- Add a "活动规则" sheet that can be opened from carol-trees, carol-end and the xmas pages. It should cover:
  - organiser
  - prize (cash or goods) and the number of winners (1)
  - who can enter, and whether a purchase is required
  - entry deadline
  - draw date (2027-01-03) and method
  - where the result is announced
  - how and when the prize is paid out, and tax
  - that the prize has nothing to do with WeChat or Apple
- Move entry into the app: the server already issues the "抽奖凭证". List entries and announce the winner in a mini-program page instead of a Xiaohongshu DM.
- Rename the 照片卡 "领取码" so it is not confused with the "抽奖凭证" (xmas-finale:77).

**Effort / confidence:** S (copy plus one sheet), M if entry moves into the app. Confidence high.

### P0-2 iOS: pass, duo/squad and gift products dead-end after the order is created `[LIVE]`

**Where:**
- `chengyinhub-system/.../MarketingProductPurchaseServiceImpl.java:330-333` throws `IOS_VIRTUAL_PAY` "iOS 暂不支持购买该票种" (also on master).
- The client has no mapping for that code: `pages/topic/shared/utils/commerce/product-order.js:42-43` shows "暂不可购买".
- The quote and buy sheet do not filter these products on iOS: `pages/topic/utils/topic-motion.js:371` and `self-play-checkout`.

**What the user experiences:**
1. An iPhone user picks the city pass, a duo ticket or a gift.
2. They tick consent and tap pay.
3. They get "暂不可购买" with no reason and nothing else to do.

**Why it matters:**
- iOS is likely the majority of paying users in a ¥29 experience category.
- The pass and gifting are the two levers that raise order value.
- Single routes already go through XPAY / `requestVirtualPayment` on iOS (`utils/checkout/selfplay-xpay-pay.js`). Pass products have no such route.
- WeChat virtual payment rules: developers.weixin.qq.com/miniprogram/dev/platform-capabilities/business-capabilities/virtual-payment.html. Offline experiences can arguably be sold through plain JSAPI.

**Fix:**
- Short term: the quote returns `iosBlocked`, and the client hides those options on iOS, or labels them "iPhone 暂不支持，可在安卓或电脑微信购买". Map `IOS_VIRTUAL_PAY` to that same message.
- Medium term: register pass and gift products as virtual-payment goods (as already done for single routes), or get a ruling that offline orienteering passes are a 线下服务 that can use JSAPI.

**Effort / confidence:** S (hide and copy) / M (XPAY for products). Confidence high.

### P0-3 Referral from the finish screen is never attributed; the settle Moments card opens a login wall `[LIVE]`

**Where:**
- The settle share sends `landing?k=r&t=<token>`: `subpackageJourney/pages/settle/index.js:506-520`.
- The landing page's "去看看" goes to `/pages/topic/index/index?id=` without `ref`: `subpackageJourney/pages/landing/index.js:163-167`. The landing page never calls `referral.capture`.
- Settle `onShareTimeline` (`settle/index.js:488-500`) shares `activityId/topicId/runId`. `reload()` calls a report API that needs login, which gives 401 → "登录后查看结算" (`settle/index.js:127-128`). Moments 单页模式 has no login state (developers.weixin.qq.com/miniprogram/dev/framework/open-ability/share-timeline.html).
- The play-page menu share (`pages/play/utils/play-menu-share.js:18-22`) and the image share (`wx.showShareImageMenu`, `pages/play/index.js:10330`) carry no ref.

**What the user experiences:**
- A friend opens a finish card and buys. The sharer gets no points and no credit, and you get no data on it.
- A Moments viewer sees "登录后查看结算" with a login button that cannot work in single-page mode. That is a dead card at the moment of highest pride.

**Why it matters:** the finish screen is the most-shared moment in any experience product. With one paying carol player, every referral counts, and today zero of them are measured.

**Fix:**
- Landing `_goTarget` appends `&ref=<token>`, or calls `referral.capture(token)` before navigating.
- Settle `onShareTimeline` shares the public topic page instead (`id=<topicId>`; already anonymous-safe at `topic/index/index.js:3031`). Alternatively, add an anonymous "纪念卡" view.
- Pass the play-menu share through `referral.sharePathPromise`, the same as the topic detail page.

**Effort / confidence:** S. Confidence high for the landing page and Moments; med for the size of the impact.

---

## P1: high impact on conversion and retention

### P1-1 The home first screen does not explain the product or show a price `[LIVE]`

**Where:**
- `chengyinhub-xcx/pages/index/index.wxml:20-64`:
  - brand text "CHEIN" (:26)
  - CTAs "开始探索 START EXPLORING" → roam tab, and "我的票夹 MY TICKETS" (:36-37)
- `index.js:38-44`: the menu includes "成为俱乐部 / 成为商家"; out of season it shows "Mistwalk".
- Splash: up to 4 ad videos, once per day (`index.js:521-524`, `home-xmas.js:24`).

**What the user experiences:**
- A first-time visitor sees a video, an English wordmark and two CTAs.
- They are never told "用手机在城市里玩剧情定向，¥29 起，2 小时".
- One of the two CTAs is for people who already bought.

**Why it matters:** visitors arriving from shares or search decide within about 5 seconds. Every successful experience mini program puts the category, a price anchor and social proof on the first screen.

**Fix:**
- Add one line of Chinese copy over the hero, for example: "城市剧情定向 · 边走边解谜 · ¥29 起".
- Make the primary CTA "选一条路线" → reco section.
- Show "我的票夹" only to users who have a ticket.
- Rename "CHEIN" to "城瘾".
- Move the club, merchant and publish sections below the feed, or into "我的".

**Effort / confidence:** S. Confidence high.

### P1-2 After paying, the buyer lands in the 票夹, not in the game `[LIVE]`

**Where:**
- `pages/topic/components/cy/pass-reveal/index.js:59` only emits `wallet`.
- `pages/topic/index/index.js:1282-1287`: the `_goAfterReveal('play')` branch is unreachable.
- Afterwards the hero CTA becomes "去票夹" (`topic-motion.js:54`).

**What the user experiences:** they pay ¥29, see "主题门票已到账 / 查看票夹", and then have to find the card and tap again to start.

**Why it matters:** every extra step after payment adds drop-off before the first play. People who never play never share.

**Fix:**
- The reveal gets a primary "现在开始" (emits `play`) and a secondary "稍后再玩 · 票夹".
- The detail page CTA becomes "开始游戏" when a valid ticket exists.

**Effort / confidence:** S. Confidence high.

### P1-3 Phone number required with no fallback, plus the subscribe dialog right before the cashier `[LIVE]`

**Where:**
- `RegistrationRequest.java:37-43` (`@NotBlank` realName and phone).
- `self-play-checkout/index.wxml:50` only offers the `open-type="getPhoneNumber"` button.
- `pages/topic/index/index.js:1998` calls `subscribe.request(['signupSuccess','activityStart','refund'])` inside the pay tap, before `requestPayment`.
- The consent tick is never pre-filled (`self-play-checkout:106`).

**What the user experiences:** for a ¥29 solo self-play ticket, the user goes through name input → phone authorization → consent tick → subscribe dialog → cashier. That is four interruptions.

**Why it matters:**
- `getPhoneNumber` is charged per call (developers.weixin.qq.com/miniprogram/dev/framework/open-ability/getPhoneNumber.html).
- Users who decline have no way through.
- The platform's privacy rules expect a core service to remain usable when optional authorization is refused.
- A subscribe dialog in the payment gesture competes with the cashier (subscribe message rules: developers.weixin.qq.com/miniprogram/dev/framework/open-ability/subscribe-message.html).

**Fix:**
- Make name and phone optional for solo self-play, or allow manual entry of the phone number with SMS later.
- Ask for subscriptions **after** payment succeeds, on the reveal ("开赛提醒" toggle).
- Remember consent per user, not per session.

**Effort / confidence:** M (backend DTO plus copy). Confidence high (code); med (drop-off size).

### P1-4 The city pass value is never shown and the pass is never anchored on the detail page `[LIVE]`

**Where:**
- The pass only appears inside checkout: `self-play-checkout/index.wxml:20-31`, `checkout-view.js:51-76`.
- No "省" or "单买合计" exists anywhere in client or server (grep).
- The detail page (`pages/topic/index/index.wxml`) never mentions the pass.
- There is no upgrade credit for single-route buyers.

**What the user experiences:** "城市通票 ¥X · N 个主题 · N 天有效" appears for the first time at checkout, with no comparison. A buyer who just paid ¥29 who then sees the pass has to pay the full price again.

**Why it matters:** the pass is the order-value lever. Without a savings anchor it looks like an expensive extra.

**Fix:**
- Add a line to the detail page under the price: "含在「杭州通票」中 · 单买 N 条 ¥X，通票 ¥Y（省 ¥Z）".
- In checkout, show a strikethrough sum of the included routes.
- Add a 7-day "补差升级" that credits the ¥29 already paid.

**Effort / confidence:** M (quote field plus UI), M-L (credit). Confidence high.

### P1-5 Finish screen: no second-route offer, the next route is below the fold and chosen by distance only `[LIVE]`

**Where:**
- `pages/play/index.wxml:1434-1638`: the next-route card comes after the stats and three journal/report rows.
- `pages/play/finish-route-recommendation.js:39-60`: nearest activity from `/api/activity/list`, with no exclusion of routes already owned or finished.
- It is gated by the `finishNearbyRoute` flag (`ApiConfigController.java:59`; production value not visible).
- `subpackageJourney/utils/finish-offer.js:1-8` explicitly says "不算折扣". Finish-triggered promotions only apply to registration quotes.

**What the user experiences:**
- The moment they finish, they are asked to share and look at stats.
- If they scroll, they may see a nearby route at full price.
- They may even be shown a route they already own.

**Why it matters:** the best moment to sell route #2 is the hour after route #1. Without a reason (a discount or story continuity), most players leave.

**Fix:**
- Put "下一条路线" directly under the share card.
- Exclude routes already owned or finished; prefer same city, then same series or theme.
- Issue a 48-hour "第二条 8 折" code through the existing promotion trigger (trigger=1/2 already exists for registration quotes).
- Confirm `finishNearbyRoute=true` in production.

**Effort / confidence:** M. Confidence high (code); low (production flag value).

### P1-6 No re-engagement channel after the player leaves `[LIVE]`

**Where:**
- `chengyinhub-xcx/utils/subscribe.js:22-23`: `clubInterest: ''` and `roamRecall: ''`.
- Backend `tplRoamRecall: ""` (`application.yml`).
- Nothing is requested at route finish. All subscriptions are one-time.

**What the user experiences:** after finishing they never hear from 城瘾 again. There is no "新路线上线", no "通票即将到期" and no "抽奖开奖" message.

**Why it matters:** one-time subscriptions are the only legitimate push channel in a mini program. With no recall template, there is nothing to bring players back for a repeat or for the 1/3 carol draw.

**Fix:**
- Create a template in the 公众平台, for example "活动开奖通知" or "新路线上线提醒", and fill in `roamRecall` / `tplRoamRecall`.
- Ask for it at the finish moment with a clear benefit: "开奖结果第一时间通知你" / "同城新路线上线提醒我".

**Effort / confidence:** S (template plus config) / S (client ask). Confidence high.

### P1-7 Sold-out is only shown after the pay tap; there is no waitlist `[LIVE]`

**Where:**
- `CmsRegistrationServiceImpl.java:1041-1050` throws "自玩票已售罄" / "剩余自玩名额已为俱乐部会员保留" at order creation.
- The quote does not check quota.
- The detail page has no scarcity cue for self-play (only explore sessions show "余 N 席", `pages/topic/index/index.wxml:243-244`).

**What the user experiences:** they fill in name and phone, tick consent, tap pay, and then see red text saying it is sold out.

**Why it matters:** it is a frustrating dead end. Scarcity that could have driven urgency ("仅剩 8 张") is hidden.

**Fix:**
- The quote returns `remaining`.
- The detail CTA shows "仅剩 N 张" when N ≤ 10, and "已售罄 · 到货提醒我" (one-time subscribe) when N = 0.

**Effort / confidence:** S-M. Confidence high.

### P1-8 r16 regression: buy-sheet ticket-type icons deleted (r16 only, not live)

**Where:**
- efef5681 deleted `pages/topic/images/icon_one.svg`, `icon_two.svg` and `icon_team.svg`.
- They are still referenced at `pages/topic/index/index.wxml:533` (`/pages/topic/images/icon_{{item.icon}}.svg`), with values set at `pages/topic/utils/topic-motion.js:371`.

**What the user experiences:** a broken or blank image in every segment of the buy sheet (单人 / 双人 / 小队), at the moment of purchase.

**Fix:** restore the three SVGs, or point to existing `cy-icon` names. Add the path to the package-graph orphan check.

**Effort / confidence:** XS. Confidence high.

---

## P2: worth doing

### P2-1 Home cards hide price and duration; "¥0 起" can look free `[LIVE]`

**Where:**
- The reco cards (`index.wxml:90-101`) only have tag, name and "🔥 N 人已报名".
- The feed shows "价格 ¥X 起", but `utils/wxs/money.wxs:19` renders "¥0" when the amount is missing.

**Fix:** show "¥29 · 2 小时 · 3.2 km · ★4.8" on every card. Hide the price when it is missing, instead of showing ¥0.

**Effort / confidence:** S. Confidence high.

### P2-2 Single ¥29 routes cannot be gifted; the gift link can only be sent once `[LIVE]`

**Where:**
- Gifting only works for products with `giftAllowed` or kind 7 (`pages/topic/utils/gift-entry.js`).
- `subpackageMember/market/pass/index.js:243`: "离开后无法再次发送领取链接".

**Fix:**
- Add "送给好友" to the single-route buy sheet, reusing the gift-pass flow.
- Let the buyer resend the claim link from "我的礼物" until it is claimed.
- Christmas is the gifting season.

**Effort / confidence:** M. Confidence med.

### P2-3 The inviter binding is lost if a guest leaves before logging in `[LIVE]`

**Where:**
- `pages/index/index.js:614-622`: `_pendingInviter` is kept only in page memory.
- The promo poster puts the raw member id in `?inviter=` (`subpackageJourney/pages/promo/index.js:77-82`).

**Fix:**
- Persist the inviter to storage with a TTL and bind it on the first login from any page.
- Use the signed `p1.*` token instead of the raw id (r16 already validates the format at `index.js:633-641`).

**Effort / confidence:** S. Confidence high.

### P2-4 Missing share and Moments coverage on the carol pages `[LIVE]`

**Where:**
- `subpackageJourney/pages/xmas/index.js:45` and `xmas/city/index.js:184` have `onShareAppMessage` without a ref token, and no `onShareTimeline`.
- The home page's default share is the generic "城瘾Hub".
- The `success`/`fail` callbacks in `index.js:1376-1381` are not called by current base libraries.

**Fix:**
- Add `onShareTimeline` to the xmas pages (they are content pages that are safe in single-page mode).
- Add a ref token.
- Change the home share title to something with a benefit, for example "城市剧情定向 · 圣诞寻树赢千元".

**Effort / confidence:** S. Confidence high.

### P2-5 Privacy gate opens at cold launch before any value is shown `[LIVE]`

**Where:** `app.js:138-143` and `showPrivacyGate` on the topic detail page (`pages/topic/index/index.js:688`).

**Fix:** with `__usePrivacyCheck__`, rely on `wx.onNeedPrivacyAuthorization`, so the gate appears only when a privacy API is actually called. Let users browse home and detail first.

**Effort / confidence:** S-M. Confidence med (the gate trigger needs checking on a real device).

### P2-6 Jargon and English-first labels; "Beta 试玩" on paid routes `[LIVE]`

**Where:**
- `index.wxml:26, 95, 123`; `index.js:43` ("Mistwalk").
- `pages/template/index` is labelled "发布" in the tab bar but "模板" in its header.

**Fix:**
- Lead with Chinese and drop the English subtitles on consumer CTAs.
- Rename "Beta 试玩" to "新上线" or "早鸟价".
- Use one name for the template tab.

**Effort / confidence:** XS. Confidence high.

---

## IMPROVE: what to copy from successful products

1. **Klook / 携程「城市通票」cards → pass value (P1-4).** Klook pass pages lead with "Save up to X%", a list of included attractions with each one's standalone price, and the validity period. Copy exactly that block: a strikethrough "单买 ¥580", the pass price, "省 ¥Z", and the included routes, each with its own ¥29.
2. **美团 / 大众点评 门票 list cards → home cards (P1-1, P2-1).** Every card shows price, "已售 N", rating and a one-line selling point. Copy the four-field meta line: `¥29 起 · 已售 312 · ★4.8 · 约 2 小时`.
3. **瑞幸「送好友一杯」/ 星巴克「用星说」→ gifting (P2-2).** You buy one item, it becomes a WeChat card with a personal message, and the friend claims it in one tap. If it is not claimed it can be resent or refunded. Copy the "买一张送好友" button on the ¥29 route, the message card, and the resend option in "我的礼物".
4. **瑞幸「邀请好友各得一杯」→ referral (P0-3, P2-3).** Both sides get a reward **after the friend's first purchase**. The reward is never conditional on sharing, so it is compliant. Copy: the friend's first route is ¥5 off, and the inviter gets a ¥5 coupon when the friend pays. The `ref` and attribution infrastructure already exists (`/api/marketing/attribution/claim`); add the reward.
5. **Keep / 悦跑圈 finish posters → finish share (P0-3, P1-5).** The finish poster has stats, a map trace and a mini-program code that opens a **public** page. Copy: a poster QR code that goes to the topic page with `ref`, and a Moments card that opens the same public page.
6. **Questo / VoiceMap (city story walks) → after purchase and next route (P1-2, P1-5).** After purchase, the primary action is "Start now". The finish screen leads with "Next chapter in this city" and a bundle discount. Copy: "现在开始" on the reveal, and a same-city or same-series next route with a 48-hour discount at the top of the finish panel.
7. **拼多多 / 美团 "仅剩 N 件" plus 到货提醒 → quota (P1-7).** Show real scarcity only when it is true, and offer a one-time subscription when sold out. Copy both cues on the detail CTA.
8. **网易云音乐年度报告 / 微信读书 → shareable recap.** A personal summary card made to be screenshotted ("你走了 4.2 km，解开 12 个谜，击败 87% 玩家"). Copy for the settle card: one big number, one comparison, and the topic QR code.
9. **Pokémon GO / 一起来捉妖 collection → repeat loop.** City stamps, badges and the carol "本城图鉴" already exist but never push the player back. Copy the "距离集齐本城还差 2 条路线" progress bar on the finish screen, plus a recall subscription (P1-6).

---

## Appendix: how this was checked

- Code read on `origin/r16-z25`, with diffs compared against `origin/master`.
- These claims were checked by hand:
  - home has no "1000"
  - the pass is not on the detail page
  - pass-reveal only emits `wallet`
  - `IOS_VIRTUAL_PAY` exists on master
  - the subscribe call sits in the pay gesture
  - landing `_goTarget` drops `ref`
  - settle `onShareTimeline` → 401 "登录后查看结算"
  - xmas-finale share step on master
  - `roamRecall` is empty
  - the icon SVGs are deleted (present on master, absent on r16)
- Not verified (no production access):
  - the `finishNearbyRoute` flag value
  - real iOS/Android share of users
  - whether the carol routes are priced in production
- WeChat references:
  - forwarding: developers.weixin.qq.com/miniprogram/dev/reference/api/Page.html#onShareAppMessage-Object-object
  - Moments: …/framework/open-ability/share-timeline.html
  - subscribe messages: …/framework/open-ability/subscribe-message.html
  - phone number: …/framework/open-ability/getPhoneNumber.html
  - virtual payment: …/platform-capabilities/business-capabilities/virtual-payment.html
  - 运营规范: developers.weixin.qq.com/miniprogram/product/
