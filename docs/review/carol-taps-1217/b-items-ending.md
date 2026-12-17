# 圣诞颂歌 · 点击逐条追踪评审 B（拾得物品 → 结尾 → 领取码）

- 评审对象：`origin/master` @ `e9c54fd3`（只读代码，未运行构建 / 测试，未改产品代码）
- 车道：b-items-ending —— 拾得卡与背包、上海 5 棵树支线、结局（HAS_TAG 2026/2027、开门、片子）、结尾页（物品 / 照片 / 树下祝福）、留一句（给自己 / 陌生人、挑照片）、保存图 / 分享、领取码（claim-code / tree-claim-code）、重进已完成的局，以及这些点击打到的服务端。
- 日期：2026-12-17

## 1. 发现

| 严重度 | file:line | 玩家/店员实际看到什么 | 触发步骤 | 建议修法 |
|---|---|---|---|---|
| **阻断** | `chengyinhub-xcx/pages/play/index.wxml:2085`（`route-session-id="{{routeSessionId}}"`）、`chengyinhub-xcx/pages/play/theme-backpack.wxml:33`；组件侧 `chengyinhub-xcx/pages/playkit/components/carol-trees/index.js:125-126, 239-243` | 上海玩家拍任何照片（甚至从相册随便选一张）都提示「识别通过 · 已点亮神秘树 #n」，本机显示 5/5；但服务端一棵也没记。到结尾「圣诞礼物」显示「拍对 0 / 5 棵」，分享按钮锁着（「还差 5 棵」），千元礼品码永远取不到。玩家觉得被骗。 | 上海局 → 背包「物品」点胶片相机「使用」或「任务」页点任一棵树 → 拍照 / 选相册图 → 提交 → 本地显示通过 → 走完 → 结尾「圣诞礼物」 | 页面 data 里**从来没有** `routeSessionId` 这个键（`pages/play` 全目录只在 `this._routeState.sessionId` 里有局号，没有任何 `setData({ routeSessionId })`），所以组件收到的 `routeSessionId` 恒为空：`_syncServer` 直接 return，`onCamUploaded` 走 `!runId` 分支本地判通过，`onPickTree` 也走本地 `chooseMedia` 兜底。修法：在拿到/切换 `_routeState.sessionId` 的地方同步 `setData({ routeSessionId: String(sessionId) })`（或两处 WXML 改传已有字段）；同时把 `!runId` 本地判通过分支限定到 `isPreview/isMock`，正式局没有局号时提示「这一局还没连上」而不是放行。注意修好后 `_scopeKey()` 会从 topicId 变成局号，`_dismiss` 写入的「已看过」键与 `xmas-play.js:292` 读的 `seen[topicId]` 对不上，开局弹窗会每次进页都弹——两处要一起改成同一个键。 |
| **重要** | `chengyinhub-admin/.../service/verify/XmasCardClaimApplication.java:668-751, 775-792, 754-766`；客户端 `playkit-photocheck/index.js:332-333`（相机卡底栏「从相册选」） | 千元礼品按「局」发，不按「人」发：同一个人每买一张票（¥9.90，新人 ¥1）、走完一局、再交 5 张照片就能再拿一个千元码；照片可从相册选（同一组照片换局重传会得到新的对象 key，`photoUsedForOtherTree` 只查本局），朋友发来的照片存进相册后自己上传也能过归属核验。店员核销端（`resolve`）只复核「本局 5/5 + 签名」，看不出同一人已领过。 | 买第二张上海票 → 走完 → 在背包里从相册连传 5 张上一局的照片 → 结尾取 tree-claim-code → 到店核销；重复 | 需业主确认规则。若是「每人限一份」：`issueTreeGift` / `redeem` 增加按 `memberId`（及手机号）查已核销的 `XMAS_TREE_GIFT_REDEEM`；`verifyTree` 拒绝相册来源（相机卡对这条支线关掉「从相册选」，或服务端要求 EXIF/拍摄时间在本局开始之后），并跨局按图片哈希去重。 |
| 次要 | `chengyinhub-xcx/pages/playkit/components/carol-trees/index.js:253, 299`（配 `carol-items.js:105`） | 弱网下交树照片：先弹 toast「网络不好，稍后再试」，紧接着相机卡里又写「不太像那 5 棵神秘圣诞树，靠近拍正面再试试？」——玩家以为树拍错了，换角度重拍白费功夫。 | （修好阻断项后）上海局拍树 → 提交时断网 / 超时 | `C.req` 网络失败回 `{ _err: '' }`，空串是假值，`if (!res \|\| res._err)` 判不出来。改成 `res._err !== undefined`。 |
| 次要 | `chengyinhub-xcx/pages/playkit/components/carol-pick/index.js:118-123`；服务端 `XmasCardClaimApplication.java:369` | 已走完全程、还在读结局章时，打开背包 → 点某件 →「丢弃」：详情收起，什么提示都没有，东西还在。 | 通关后结局章 → 背包 → 物品 → 丢弃 | 服务端回「这一局已经结束了」，但 `C.req` 对业务拒绝不弹提示、`drop()` 也只在成功时 toast。要么通关后 `carolSlots` 把 `canDiscard` 置 false（`carol` 数据里带上局状态），要么失败时 toast `st._err`。 |
| 次要 | `chengyinhub-xcx/pages/playkit/components/carol-pick/index.js:73-81`、`carol-items.js:51-66`；服务端 `XmasCardClaimApplication.java:341, 367, 385-393` | 屏幕上看不出来；后台每 15 秒发一次 `/api/xmas-card/item`，一直到离开页面。 | 打开一局「排程上线前就走完」的旧局（服务端 `/items` 回 `plan=null`）并读到最后一章 → `final` 触发 → 排进钥匙 | `due()` 在 `plan` 为空时也会排钥匙（`left.key` 恒真），服务端 `inPlan` 没有排程行就拒绝，客户端把失败当网络问题无限重试。`_onCtx` 读到 `plan == null` 时就不进排程（或 `due` 里没有 plan 直接回 []）。 |
| 次要 | `chengyinhub-xcx/pages/playkit/components/carol-end/index.js:54-61` | 物品接口连续两次读失败时（地铁、电梯），整套结尾（拾得 / 照片 / 祝福 / 留一句 / 分享）直接跳到金字动画和票根，并在本机记成「已放过」；之后重进只剩一页摘要，「留一句」入口再也出不来。 | 走完 → 结尾时网络差 → `/items` 两次失败、且 `info.bag` 没有 `shelf`（例如上海开局占位六格 `{found:[]...}`） | 失败时停在「正在整理…」并给「重试」，不要走 `done()`；或至少不在这种情况下写 `cy_carol_end_v1`。 |
| 次要 | `chengyinhub-xcx/pages/playkit/components/carol-end/index.js:177-181`、`index.wxml:77` | 重进一局排程上线前走完的旧局：摘要页「圣诞礼物 · 查看」，点了只弹「没能核对拾得记录，请稍后重试」，每次都这样。 | 旧局（无排程）→ 重进 → 收尾摘要 → 点圣诞礼物 | `plan == null` 且没有 `_err` 时说明这局本来就没有六件，应隐藏礼物入口或直接给 claim-code（与产品确认），不要提示「稍后重试」。 |
| 次要 | `chengyinhub-xcx/pages/playkit/components/carol-end/index.js:198-205, 274-276` | 「保存图片」时，若某张物品大图 / 树照片（签名地址过期或 OSS 慢）没载出来，提示是「没能保存，请允许保存到相册」——玩家去设置里开了权限还是失败；拒绝过一次相册权限后也只有这句提示，没有去设置的入口。 | 分享卡 → 保存图片（弱网或之前拒绝过相册权限） | 区分画图失败与权限失败：画图失败提示「图片没载完，稍后再试」；权限 `auth deny` 时走项目现有 `mediaDenied.guideIfDenied` 引导到设置。 |
| 次要（unsure，可能是有意设计） | `chengyinhub-xcx/pages/playkit/components/carol-end/index.js:131-132`；服务端 `XmasCardClaimApplication.java:225-231` | 给陌生人的话没过微信内容安全时，服务端照样成功（`public:false`），客户端提示「放到树下了」，玩家以为别人看得到，其实只有自己。 | 留一句 → 给陌生人 → 写一句会被机审拦的话 → 放到树下 | 代码注释称这是「原型待定问题 5 默认」。如保持，客户端读 `r.public === false` 时至少换成中性文案（如「收好了」），避免误导。 |
| 次要（unsure） | `chengyinhub-xcx/pages/playkit/components/carol-end/index.js:168-175, 189`、`index.wxml:103-118` | 上海局分享与领取码只看 5 棵树：没集齐 5 棵的上海玩家既不能分享，也拿不到普通圣诞卡领取码（`/claim-code`），即使 6 件都拾齐了。 | 上海局 → 6/6 件、树 < 5 → 圣诞礼物 | 简报说「上海分享锁到 5/5 棵」是有意的；但普通卡领取码在上海是否也应该锁住，请业主确认。若不该锁，在 treeMode 下 6/6 件时仍给「查看领取码」走 `/claim-code`。 |

> 未列为问题（已逐条核过）：钥匙不能丢（客户端 `carolSlots.canDiscard` + 服务端 `itemEvent` 双重挡）；开门只在通关后、拾到过钥匙、一局一次（`door()`）；拾得卡连点（`onAct` 先判 `show`）；迟到回包（`_gone`、`_seq`、`runKey` 比对）；领取码幂等与店员并发核销（唯一键 + `ForUpdate`）；给自己的话不送审、不进别人的祝福列表（`public:false` + `wishPool` 过滤 + `selectRecentXmasWishes` 只取 `XMAS_WISH` 域），只本人在明年 12 月起读得到（`notes` 按 owner 过滤）；留言照片要求是本人本主题进度里的照片（`ownPhoto`）；千元码与普通卡码签名域不同，核销时再按服务端事实复核 5/5。

## 2. 覆盖范围

### 读过的文件
- `AGENTS.md`（根、`chengyinhub-xcx/`）
- `chengyinhub-xcx/pages/playkit/utils/carol-items.js`（全文）
- `chengyinhub-xcx/pages/playkit/components/carol-pick/index.js`、`index.wxml`（全文）
- `chengyinhub-xcx/pages/playkit/components/proto-bag/index.js`（carol 相关段、观察器、`onAction`、`flyCarol`）、`index.wxml`（详情 / 动作按钮段）
- `chengyinhub-xcx/pages/playkit/components/carol-trees/index.js`、`index.wxml`（全文）
- `chengyinhub-xcx/pages/playkit/components/carol-end/index.js`、`index.wxml`（全文）
- `chengyinhub-xcx/pages/playkit/components/xmas-wish/index.js`、`index.wxml`（全文）
- `chengyinhub-xcx/pages/playkit/components/playkit-photocheck/index.js`（选图 / `uploadDirect` 提交段）
- `chengyinhub-xcx/pages/play/components/xmas-finale/index.js`（全文）、`index.wxml`（carol-end / xmas-wish 挂载行）、`index.json`
- `chengyinhub-xcx/pages/play/utils/xmas-play.js`（全文）
- `chengyinhub-xcx/pages/play/utils/theme-backpack.js`（`onCarolTreeCamera`、`onThemeBagAction`）、`chengyinhub-xcx/pages/play/theme-backpack.wxml`（proto-bag 挂载、任务页 carol-trees）
- `chengyinhub-xcx/pages/play/index.wxml`（carol 相关挂载：carol-pick / carol-trees / carol-film / xmas-finale / 背包按钮 / back-guard）
- `chengyinhub-xcx/pages/play/index.js`（`routeSessionId` 全部 38 处、`topicCity`、`_openFinale`、完成页 setData、`onShareAppMessage`）
- `chengyinhub-xcx/pages/play/utils/cast-play.js:555`（开门选项点击分派）
- `chengyinhub-admin/.../controller/api/ApiXmasCardController.java`（全文）
- `chengyinhub-admin/.../service/verify/XmasCardClaimApplication.java`（全文）
- `chengyinhub-admin/.../service/verify/XmasCardClaimCode.java`（全文）
- `chengyinhub-admin/.../service/verify/XmasCarolItems.java`（全文）
- `chengyinhub-system/src/main/resources/mapper/business/BusinessAuditEventMapper.xml`（`selectRecentXmasWishes`、`selectByTarget`）

### 追踪过的点击 / 事件
1. 故事流里自动弹「拾得 · n / 6」→ 放进背包 / 丢下 / 点遮罩关闭（含连点、关闭后 700ms 弹下一张、页面忙时排队、离开页面后迟到回包、保存失败 15 秒重试）。
2. 拾得卡「放进背包」→ `stow` → proto-bag `flyCarol` 飞入顶栏背包（含减少动效跳过）。
3. 顶栏背包 → 物品格 → 详情 → 丢弃（局内成功 / 通关后被拒）/ 收着；钥匙无丢弃。
4. 上海：背包胶片相机「使用」→ `onThemeBagAction` → `#carolTrees.openCamera(0)` → 拍照 / 相册 → 上传 → `onCamUploaded`（无局号本地放行；有局号时 `/tree-verify` 通过 / 不像 / 降级 / 25 秒超时 / 迟到回包 / 关闭相机）。
5. 上海：背包「任务」页点第 n 棵树 → `camera` 事件 → 同上。
6. 上海开局自动弹「寻找 5 棵神秘圣诞树」→ 收到 / 关闭 → 已看过记号；更多 → 本城图鉴（上海开弹窗，其他城跳城市页）。
7. 结局章：门锁着 →「用钥匙开门」→ `carolDoor` → `/item act=open` → bag 事件 → `_openCarolEnding` → 结局片子 → 片尾回章节；无钥匙 / 无结局码时直接进片子或正文。
8. 通关 → `_xmasFinale` → xmas-finale `stage=pages` → carol-end：拾得页（点已拾 / 未拾）→ 继续 → 照片页（看大图）→ 祝福页（看大图）→ 留一句（切给自己 / 陌生人、输入、挑照片、放到树下 / 收好、失败保留草稿、跳过）。
9. 摘要页「圣诞礼物」→ 重读 `/items` 或 `/trees` → 分享卡（逐格亮起、减少动效终态、锁 / 解锁）→ 分享给朋友（`open-type=share` → 页面 `onShareAppMessage`）/ 保存图片（画布 → 相册）/ 查看领取码（`/claim-code` 或 `/tree-claim-code`，迟到回包、局号 / 主题号比对）/ 知道了。
10. 摘要页「结束游戏」→ 金字视频（播完 / 出错 / 13.5 秒兜底 / 减少动效 1.4 秒）→ 票根 →「返回票夹」→ `onWallet`。
11. 重进已放过结尾的局 → 直接摘要（`finished`）→ 圣诞礼物 / 返回票夹；重进无排程的旧局。
12. 服务端：`/items`（首次算排程、并发开局）、`/item`（found / drop / open 幂等与局状态）、`/wish`（self / other / 旧客户端无 to、内容安全、照片归属、一局一句）、`/wishes`、`/notes`、`/ending`、`/pulse`、`/trees`、`/tree-verify`、`/claim-code`、`/tree-claim-code`、店员 `/verify`、`/redeem`（并发、已领）。
13. xmas-wish（21:00 后「钟敲十二下」）：确认圣诞颂歌局走 `stage=pages` 不进 `done`，这个弹窗在圣诞颂歌局里不会出现。

### 没有覆盖 / 未确认
- 未在模拟器或真机运行；onHide/onShow（相机卡、相册、锁屏、微信浮窗）只按代码读了组件自身的计时器与 `_gone` 守卫，没有追 `pages/play` 的 onShow 重载是否会重放收尾。
- 结局片子 `carol-film` 内部与 `_storyNarration` 混音属于别的车道，只追到调用边界。
