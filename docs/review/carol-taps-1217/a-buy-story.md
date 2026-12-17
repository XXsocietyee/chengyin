# 圣诞颂歌 · 逐点击审查 A：发现 → 购买 → 票夹 → 故事流（只读）

- 审查对象：`origin/master` @ `e9c54fd3`（2026-12-17）
- 范围：首页圣诞区、选城页 / 城市地图、主题页购买（自玩结算、揭晓层、新人 ¥1 券）、票夹 → 开始游戏 → 开场片、游玩页入口与故事流（章节、旁白 / 边走边听 / 悬浮窗、暂停继续、站点与「我已到达」、幽灵选择）。
- 方法：逐个点击追到 handler → 请求 → 服务端 → 回调 → setData → 屏幕。下表只列读代码确认过的问题；没确认的标「存疑」。没有改产品代码，也没有跑需要网络服务的构建或测试。
- 设计如此、不算问题的：上海第一章要求到 JAKC 现场；上海分享要 5/5 棵树才解锁。

## 1. 发现

| # | 严重度 | 文件:行 | 玩家 / 店员实际看到什么 | 触发步骤 | 建议修法 |
|---|---|---|---|---|---|
| 1 | **阻断**（仅上海 9920001；代码已确认，需真机复核） | `chengyinhub-xcx/utils/location/play-start.js:23`；`chengyinhub-xcx/pages/play/index.js:6902-6916`（`_startLocationNeeded` / `onArriveTap`）；`chengyinhub-xcx/pages/play/index.js:7017,7027`（`arrive` 带 `this._loc`）；`chengyinhub-xcx/pages/play/index.js:7068-7069`；服务端 `chengyinhub-admin/.../play/PlayBasicCommandApplication.java:765-766`；`chengyinhub-xcx/tests/unit/carol-start-location-1214.test.js:2-4,9` | 上海首站点「我已到达」，toast 和到站弹窗都写「请开启定位」。弹窗只有「导航 / 我已到达」两个按钮，没有开定位的入口（`index.wxml:1172/1187` 的「开启定位」要 `locAsked`，圣诞路线恒为 false）。再点还是一样，卡在第一站。已授权但首个定位还没回来时也一样。 | 上海路线，本局还没开局（没有完成站），之前没开过本页定位（没点过「更多 → 自动记录足迹」）→ 首站点「我已到达」 | `freeStart` 把所有圣诞路线（含上海）都当成「开局不问定位」，所以 `arrive` 带的是空坐标。但服务端只要首站有坐标、本局未开局，就回 `ARRIVE_LOCATION_MISSING`。改法二选一或都做：① `freeStart` 排除首站带坐标的路线（即 9920001）；② `arrive` 被拒且 `locOnce.needsFreshFix(r)` 时，走 `_locateThen(() => this.onArriveTap())`，和答题路径（`index.js:7809` 附近）同一口径。同时改那条把相反行为写死的单测。 |
| 2 | 重要 | `chengyinhub-xcx/subpackageMember/signup/index.js:880`；`chengyinhub-xcx/pages/play/index.js:686-691,705`；`chengyinhub-xcx/pages/play/utils/flow-walk.js:302-305`；`chengyinhub-xcx/pages/play/index.js:5041`（`showChapterGate`） | 走到第 2 章以后再从票夹进，每次都重播开场片（只有暂停，没有跳过）。进游玩页后，屏上是第 N 章，耳机和微信悬浮窗里却是第一章开场朗读（从 10.1 秒起）。如果读位已经越过本章的配音段，第一章录音会一直放完（放多久是推断，未真机验证）。 | 开着旁白 → 走到第 2 章或更后 → 退出 → 票夹「开始游戏」→ 看完开场片 | 票夹只给「没开局」的票加 `wCarol`，或给开场片加「跳过」。`index.js:705` 不要在 onLoad、还没拿到进度时就 `reveal`，等 `_resumeCarolLead` 确认是首章、且没有完成站再播。判定不是首章时，如果正在放 carol-lead，就 `_storyNarration.stop()`。 |
| 3 | 重要 | `chengyinhub-system/.../CmsRegistrationServiceImpl.java:1448-1451`（报价：通票覆盖或免费时价格为 0，仍套券）；同文件 `:2356-2358`（建单后无条件 `consumeOrThrow`）；`chengyinhub-xcx/pages/topic/index/index.js:878,883-906`（打开结算就自动领券并套用，不看价格） | 新用户第一次领免费主题，或用城市通票覆盖买到 ¥0 的圣诞路线，点「免费领取」后，新人 ¥1 券在后台被核销。通票覆盖时优惠码那一行是隐藏的，玩家完全看不到。之后再买 ¥9.9 的圣诞路线，券已经没了，结算页只显示 ¥9.9，没有任何解释。 | 新用户 → 被通票覆盖的圣诞路线或免费主题 → 立即购买 → 去结算 → 免费领取 | 服务端：本单价格不高于券的一口价时，不标记套用，也不核销。客户端：`_prefillNewcomer` 只在报价金额高于券价时才套用。 |
| 4 | 重要 | `CmsRegistrationServiceImpl.java:2356-2358`（下单就核销）；`chengyinhub-system/src/main/resources/mapper/business/CmsPromoCodeMapper.xml`（没有把券改回未使用的语句） | 结算页显示「一口价 ¥1」。拉起微信收银台后取消，或 30 分钟待支付单过期，或手动取消订单，券都已经是「已使用」，再买只能付 ¥9.9。 | 用新人券下单 → 收银台点取消 → 等待支付单过期 → 再买 | 改成付款成功回调时再核销（建单时只占用）；或者关单、取消、过期时，按 `used_registration_id` 把券恢复为未使用。 |
| 5 | 重要 | `chengyinhub-xcx/pages/topic/index/index.js:2251-2253`（`onPayVerifying` 显示遮罩）；`:2261-2266`（`onPayCancel` 没调 `loading.hide`）；`chengyinhub-xcx/utils/checkout/checkout-workflow.js`（20 秒后转核对）；`chengyinhub-xcx/utils/loading.js`（全局计数） | 在收银台停留超过 20 秒（例如输密码、绑卡）后点取消：toast「已取消支付」，但「确认支付结果...」遮罩不消失，整页点不动。超过 20 秒后付款成功，遮罩计数会残留 1，被揭晓层盖住；点「查看票夹」再回来，主题页被挡住。因为遮罩是全局计数，之后其他页面的 loading 也会叠到这层上。（前提是收银台打开期间 JS 计时器照常跑；未真机验证） | 去结算 → 支付 → 在收银台停 25 秒 → 取消，或付款成功 | 页面用一个标记记住「核对遮罩是我开的」，只开一次；在 onPayCancel / onPaySuccess / onPayFail / onPayUnknown 里统一按这个标记关一次。 |
| 6 | 重要 | `chengyinhub-xcx/pages/play/index.js:4829`（无站章换章）；`:5775`（到站完成后溶解换章）；`chengyinhub-xcx/pages/play/utils/story-narration.js:175`（暂停时新段只进 `pausedQueue`） | 换章时不停上一章旁白。正在放的话，上一章朗读会一路盖过章末溶解和新章的章节门。如果之前暂停过，新章右下角是「暂停中」的播放器，点一下响的是上一章那段，悬浮窗标题也停在旧章。 | 第 N 章边走边听时点胶囊暂停 → 「我已到达」完成本章最后一站，或读完无站章点继续 → 第 N+1 章点播放器 | `openChapterFull` 在章节确实换了（不是只读回看、也不是结局章）时，先 `_storyNarration.stop()`。首章的 carol-lead 用 `_carolLead` 豁免。 |
| 7 | 重要 | `chengyinhub-xcx/pages/play/utils/xmas-play.js:259-266`（`xmasPause` 220ms 后直接 `wx.navigateBack`）；`chengyinhub-xcx/pages/play/index.wxml:1751`（`cy-back-guard`）；`chengyinhub-xcx/utils/native-back-guard.js` | 「更多 → 今天先到这儿」先出 toast「已保存，下次从这里接着走」，紧接着弹「暂停 · 回到主题列表？」。点「留在故事里」就留在原地，和刚才的 toast 矛盾；要再点一次「回到主题」才会离开。 | 故事流全屏 → ⋯ 更多 → 今天先到这儿 | 先 `releaseNativeBackGuards(...)` 再返回，或者复用 `onLeaveConfirm` 的 `leaving` 路径（和 `goBackDetail` 一样）。 |
| 8 | 次要 | `chengyinhub-xcx/pages/topic/components/cy/self-play-checkout/index.js:41-45`；`chengyinhub-xcx/pages/topic/index/index.js:902-929` | 网络慢、新人券还在领的时候（要连续 3 个请求），已经能点「支付 ¥9.9」，按原价下单并拉起收银台。随后结算页才变成「一口价 ¥1」。取消后再点「支付 ¥1」，服务端报「已有一笔待支付」，玩家被带去那笔 ¥9.9 的订单。 | 弱网 → 打开结算 → 立刻勾同意并点支付 | `promoLoading` 或新人券请求在途时，支付按钮置灰；`_applyNewcomer` 遇到正在下单就放弃。 |
| 9 | 次要 | `chengyinhub-xcx/pages/topic/index/index.js:1006-1013,1021-1028` | 手机时钟比服务器慢，详情页没判成「已截止」时打开结算：底部正确显示「已停售」，但优惠码框下面的红字是后端原文「saleEndAt 已到，自玩通行证不可再售」。1 月 3 日售止后会遇到。 | 1-03 之后，手机时间偏慢 → 打开结算 | 套券失败的文案先过 `saleRefusal` 再过 `playerText`；报价已经被拒就不再自动套券。 |
| 10 | 次要 | `chengyinhub-xcx/subpackageJourney/pages/xmas/city/index.js:141-144`；`chengyinhub-xcx/subpackageJourney/pages/xmas/xmas-picker.js:260` | 城市页续玩条的「重新开始」点一下就消失，没有确认。实际只删了本机记录，服务端进度没动，再从票夹进还是原来的章和站，名不副实。 | 港、澳、深（多路线城市）有续玩条 → 点「重新开始」 | 改名「不再提示」；如果要真重开，走服务端放弃局接口，并先确认。 |
| 11 | 次要 | `chengyinhub-xcx/pages/play/utils/xmas-play.js:110-113`（`noteRun` 不记账号）；`chengyinhub-xcx/subpackageJourney/pages/xmas/xmas-picker.js:247-258`；`chengyinhub-xcx/subpackageJourney/pages/xmas/city/index.js:130-139` | 同一台手机换账号后，城市页仍显示上个账号的「继续」，点进去是「请先购买」空态。票退款后、或在别的手机上已通关，这里的续玩条也一直在。 | A 号玩到一半 → 换 B 号 → 城市页 → 继续 | 记录里写上 memberId，读取时比对当前账号；`continueRun` 改走票夹，由票夹判断票的状态。 |
| 12 | 次要 | `chengyinhub-xcx/pages/play/utils/xmas-play.js`（`xmasBook` 用 navigateTo 去城市页）；`chengyinhub-xcx/subpackageJourney/pages/xmas/city/index.js:131-138`；`chengyinhub-xcx/pages/play/utils/story-narration.js`（`sync` 在 `!owned()` 时直接 return） | 游玩页 → 更多 → 本城图鉴 → 继续，会在栈里再叠一个游玩页。返回到旧的那页后，播放器显示「❚❚ 在念」但没有声音，要点两次才会从这一段 0 秒重新开始。 | 非上海路线：游玩中 → 更多 → 本城图鉴 → 继续 → 返回 | `sync()` 在不持有后台播放器、本地还有 `current` 时，转成暂停态。`continueRun` 在栈里已有本局游玩页时返回那一页，不新开。 |
| 13 | 次要 | `chengyinhub-xcx/subpackageMember/signup/index.js:400-409`；`chengyinhub-xcx/subpackageMember/signup/index.wxml:30,167-169` | 弱网下开场片起不来：整屏黑底，只有「暂停」，最多 12 秒后才自动进游戏。期间点过「暂停」会清掉计时器，必须再点「继续」。 | 弱网 → 票夹 → 开始游戏 | 加「跳过」；视频没就绪时显示加载态，看门狗缩短到约 5 秒。 |
| 14 | 次要 | `chengyinhub-xcx/utils/xmas-gate.js:4,9-10`（只按手机时间判开放）；服务端没有开放日校验（`PlayEntryApplication.java:208-216` 直接建局） | 手机时间慢于 12-15 的人，「开始游戏」一直灰着倒计时。反过来，城市页「继续」、主题页开局前准备等入口不经过这个闸。12-17 起只剩手机时间错误这一种影响。 | 手机日期设成 12-14 → 票夹 | 用服务端时间（例如 `/nodes` 回包或票的可用时间）判开放。 |
| 15 | 存疑 | `chengyinhub-xcx/pages/play/index.js:705`（写死的 OSS 直链 `…-s1-80k.m4a`）；`chengyinhub-xcx/pages/play/utils/flow-walk.js:308-312`（用服务端章节块的 voice） | 如果服务端下发的首章配音 URL 和写死的不一样，开场片之后的首章旁白会在 `/nodes` 回来那一刻重设，从 10.1 秒重播，玩家会重复听到刚过去的一两秒。服务端实际下发的 URL 没有核实。 | 票夹 → 开场片 → 首章 | 两处用同一个来源的 URL，或者比对时只看文件名。 |
| 16 | 存疑 | 首页 `chengyinhub-xcx/pages/index/index.js:471-475`；`chengyinhub-xcx/pages/index/index.js:1180-1183`；`chengyinhub-xcx/subpackageJourney/pages/xmas/city/index.js:44-45` | 如果 OSS `catalog.json` 只在首页下发了一座本地包里没有的新城：首页卡片能点「进入」，城市页 onLoad 时还没拉清单，`picker.city(id)` 为空，显示空页（`found:false`）。远端 catalog 现在有没有这种城没有核实。 | 远端加一座新城 → 首页进入 | 城市页找不到城时，先等 `loadRemoteCatalog` 拉完再判；还没有就回选城页。 |

### 查过、没有问题的点（摘要）

- **首页圣诞区**：`isXmasOn` 到 2027-01-03 为止（含当天），开发版和体验版常开。首页列表用 `isCarol` 把圣诞主题从推荐和附近里剔掉。弹窗 `onceToday` 一天一次，`_finishSplash` 里重复调用无害。
- **单路线城**（上海、北京、广州、成都、青岛、天津、西安）：选城页和首页「进入」都直接去主题页（城市页用 `redirectTo`）。
- **购买**：服务端按 `selfPlayPrice` 算价，同时校验 `quoteSign`、开售窗口（报价、建单、续付都查）、已持有票和幂等键。离页晚到的回包、连点、App 被杀后的回调都有防护。减弱动效时揭晓层直接给终态。
- **票夹**：双击有两道锁；开场片中途切后台会清状态；换账号时 onShow 会 reLaunch；杀进程重进，进度从服务端 `/nodes` 恢复。
- **「我已到达」**：有闩锁、routeActionId 和服务端幂等回执，结果未知时冻结写入。
- **幽灵选择**：用 `picked` 锁防连点；服务端有 idempotencyKey 和 CAS 版本；结局只认服务端的 outcome code。
- **后台旁白**：锁屏、相机、chooseMedia 切后台时继续念；回前台时和悬浮窗对齐暂停 / 继续 / 关闭；页面卸载时停掉。

## 2. 覆盖清单

### 读过的文件

- **小程序**
  - 首页与选城
    - `utils/index/home-xmas.js`（全文）
    - `utils/xmas-gate.js`（全文）
    - `pages/index/index.js`（圣诞相关各行：30-50、460-480、1175-1250、1306-1331、1610、1683）
    - `pages/index/index.wxml`（圣诞区 188-221、310-327）
    - `subpackageJourney/pages/xmas/index.js`、`index.wxml`
    - `subpackageJourney/pages/xmas/xmas-picker.js`、`xmas-book.js`
    - `subpackageJourney/pages/xmas/city/index.js`、`city/index.wxml`
    - `subpackageJourney/data/xmas-tree-hunt.js`（16 条路线和 topicId）
    - `subpackageJourney/utils/ticket-wallet-url.js`
  - 主题页与结算
    - `pages/topic/index/index.js`（236-335、567-640、740-800、820-1260、1578-1600、1748-2460、2690-2800、3002-3020）
    - `pages/topic/index/index.wxml`（520-580）
    - `pages/topic/components/cy/self-play-checkout/*`
    - `pages/topic/components/cy/pass-reveal/*`
    - `pages/topic/utils/checkout-view.js`、`topic-motion.js`
    - `utils/checkout/checkout-workflow.js`、`selfplay-xpay-pay.js`、`registration-payment-verifier.js`、`payment-verifier.js`
    - `utils/loading.js`、`components/cy/loading-mask/*`
  - 票夹：`subpackageMember/signup/index.js`（60-460、860-935）、`signup/index.wxml`
  - 游玩页
    - `pages/play/index.js`（入口 560-960，到达 6890-7200，换章 4700-4835 / 5020-5100 / 5740-5780，幽灵选择 8930-9080 等片段）
    - `pages/play/index.wxml`（片段）
    - `pages/play/utils/` 下：`xmas-play.js`、`xmas-topics.js`、`xmas-end.js`、`flow-walk.js`、`play-look.js`（350-375）、`story-narration.js`、`play-location-once.js`、`arrival-guard-view.js`、`cast-play.js`（片段）
  - 组件与工具
    - `pages/playkit/components/` 下：`walk-player/*`、`carol-arrive/*`、`carol-film/index.js`、`playkit-branch/index.js`、`carol-trees/index.js`
    - `utils/native-back-guard.js`、`components/cy/back-guard/index.js`、`utils/location/play-start.js`
  - 测试：`tests/unit/carol-start-location-1214.test.js`
- **后端**
  - `chengyinhub-admin` 下：`ApiCouponController.java`、`ApiRegistrationController.java`、`ApiPlayProgressController.java`、`PlayEntryApplication.java`、`PlayNodeQueryApplication.java`、`PlayBasicCommandApplication.java`、`PlayCommandErrorContract.java`、`ApiXmasCardController.java`
  - `chengyinhub-system` 下：`CmsRegistrationServiceImpl.java`、`CmsPromoCodeServiceImpl.java`、`CmsPromoCodeMapper.xml`、`RegistrationOrderServiceImpl.java`、`SaleAvailabilityPolicy.java`、`AdvancedGameRuntimeServiceImpl.java`（片段）
- **SQL**
  - `sql/xmas-script-20261212-applied/part-01*-topic-9920001.sql`
  - `sql/xmas-routes-20261213-applied/part-4-final-tree-spots.sql`
  - `sql/xmas-routes-20261212-applied/*insert*.sql`
  - `sql/xmas-narration-20261213-applied/applied_20261213_xmas_narration_voice.sql`（头部）

### 追过的点击

1. **首页**：圣诞弹窗「去看看」和「×」；吃豆人卡（打开选城页）；城市卡「进入」（单路线城直接到主题页，多路线城进城市页）；横滑翻页点。
2. **选城页**：点城市卡（单路线城直接到主题页）；返回；封面或城市图加载失败；onShow 拉远端清单。
3. **城市页**
   - 点路线卡，点地图上的路线 / 树 / 起点。
   - 「返回」「选择这条路线」。
   - 续玩条：「继续」（有和没有 regId 两种）、「重新开始」。
   - 图鉴：打开、关闭、看大图。
   - 物理返回。
4. **主题页**
   - 主按钮「¥9.9 立即购买」→ 选票种 → 去结算。
   - 优惠码：使用、清除、新人券自动领取。
   - 勾选同意 → 支付：成功 / 取消 / 失败 / 超过 20 秒 / 结果未知 / 已有待支付单 / 终态单换键重建。
   - 免费领取。
   - 揭晓层：跳过动画、「查看票夹」。
   - 已购用户主按钮「去票夹」。
   - 收银台前后的 onHide / onShow。
5. **票夹**
   - 「开始游戏」：开放前、颂歌普通动效、减弱动效、关旁白几种情况。
   - 开场片：暂停 / 继续、出错、12 秒看门狗。
   - 中途切后台；倒计时到点刷新。
6. **游玩页入口**：onLoad 播 carol-lead；`/nodes`；`_resumeCarolLead`；章节门；物理返回（`cy-back-guard` → 离开确认）；onHide / onShow / onUnload；换账号；已通关重进。
7. **故事流**
   - 滚动时选段旁白；边走边听胶囊（开始 / 暂停 / 继续）。
   - 悬浮窗和锁屏的暂停 / 关闭；声音开关。
   - 章末「继续」换章；到站后溶解换章。
8. **站点**
   - 站卡「导航」。
   - 「我已到达」→ `/api/play/arrive`：成功 / 被拒 / 断网 / 结果未知 / 连点；上海首站与其他城首站对比。
   - 「更多」抽屉：自动记录足迹、下一棵树、本城图鉴、今天先到这儿。
9. **幽灵选择**：选项 → 确认 → advanced-game 动作 → 服务端 CAS → 读结局元数据 → 结局章。
