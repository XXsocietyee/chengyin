# 小程序 / iOS app / 服务端 接口对齐核查（2026-12-26）

只读核查，无代码改动。目的：找出小程序能做而 app 做不到的地方，并写明该改哪一侧。

## 范围与方法

- 服务端：chengyin `master` @ `da162c5ea005`。共 1235 个 `/api/**` 映射（类级 + 方法级 `@*Mapping` 合成）。
- 小程序：从 `chengyinhub-xcx/app.json` 登记的 170 个页面出发，沿页面 js、`usingComponents`、`require` / `require.async` 链找到真实调用文件，共 1159 个文件。没被任何页面引用的文件不计。按页面跳转图，从底部标签栏可达 162 页，最后得到 756 条不同的 `/api/**` 路由。
- app：chein-app 分支 `ui/batch-1222-b34` @ `c2c59fb381ec`，只看 `Core/` 与 `App/`。只有从底部标签栏（`Core/RootTab.swift`：首页 · 漫游 · 发布 · 俱乐部 · 我的）有点击路径的页面才算可达。Release 下关闭的入口不算可达，包括 `PlayerLaunch.merchantCenterEnabled = false`、`CheinUnservedFeature`、`ReviewedAreaSwitch`、`ChinaReviewedRouteCapability` 的 `.missing` 行。
- 对每条路由比对四类差异：
  - (1) 小程序有功能，app 不调用；
  - (2) app 的路径、方法、body 形式（JSON 对表单字段）或取值与服务端不一致；
  - (3) app 期待服务端没有的字段，或丢掉了页面需要的字段；
  - (4) app 调用服务端没有的路由。
  另外检查了 app 里 508 条服务端无对应映射的路径字面量，只看 (4)。
- 不计入：骰子、AI 功能、平台通行证 / 通行证购买、小程序自有 web-view 游戏、仅微信可用的功能（手机号绑定、JSAPI 支付、虚拟支付、小程序码分享）、app 有意关闭的功能（见文末"排除"）。
- 每条 P1 / P2 都回到代码复读过一次。没把握的标注"不确定"。

## 结论概要

- 共 12 条差异：P1 0 条，P2 6 条，P3 6 条。
- 12 条都可以只改 app 解决。有 2 条也可以改服务端（#3、#5），但改服务端更大，不建议。
- 小程序与 app 大部分已对齐，路径、方法、body 形式、字段名都一致：报名结算、核销、券、发票、官方活动、俱乐部（治理、角色、活动运营、通知、CRM、徽章、帖子）、玩法运行时、队伍、漫游、个人资料、私信、广场社区、合作邀约主流程。
- app 中服务端缺失的路由（第 4 类）在 Release 可达页面上没有发现。这些调用都会先被 `.missing` 闸门或关闭的功能开关拦下。

## 差异明细

列说明：位置均为仓库内相对路径与行号；"侧"为建议修改方。

| # | 路由 | 类 | 服务端 | 小程序 | app | 用户看到 | 侧 | 规模 | 级 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `POST /api/coupon/newcomer`、`POST /api/coupon/newcomer/claim` | 1 | `chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiCouponController.java:303`、`:311` | `chengyinhub-xcx/subpackageMember/components/cy/profile/index.js:1862`、`:1870`（我的页卡片）；`chengyinhub-xcx/pages/topic/index/index.js:932`、`:936`（自玩结算自动填码） | 无。`Core/`、`App/` 中没有任何新人券调用；结算页只接受手输优惠码（`App/SessionTopicSelfPlayView.swift:22`） | 小程序新用户在"我的"能看到"首次试玩优惠"卡片，可领取、复制，自玩结算会自动填入 1 元码。app 两处都没有，新用户只能按原价付，除非自己知道码并手输 | app | 中 | P2 |
| 2 | `POST /api/merchant/crm/marketing-consents`（app 写前先读不存在的 `GET .../marketing-consents/result`） | 4 / 1 | `ApiMerchantCrmController.java:56`（GET）、`:65`（POST）；没有 `/result` | `chengyinhub-xcx/pages/shezhi/components/marketing-consent/index.js:33`（GET）、`:61`（POST 开关） | `Core/AccountComplianceService.swift:335`；`Core/MerchantMarketingConsentOriginal.swift:146`；`App/CheinDataL15SettingsLive.swift:276-281`（因 `/result` 不可用置为只读） | 我的 → 设置 → 营销消息与优惠券：只能看到商家列表，没有开关（"暂不支持修改"），无法退订某个商家的券或推送 | app（直接 POST 后用 GET 回读确认，与小程序一致；改服务端加 `/result` 为中等规模） | 小 | P2 |
| 3 | `/api/growth/leaderboard`（app 生产环境改发 `/api/growth/leaderboard/anonymous`） | 2 / 4 | `ApiGrowthController.java:43`（POST，表单 `LeaderboardQueryDTO`）、`:54`（GET）；没有 `/anonymous` | `chengyinhub-xcx/subpackageP3/pages/growthcenter/index/index.js:345`；`chengyinhub-xcx/subpackageP3/pages/growthcenter/leaderboard/index.js:140` | `App/GrowthNormalReadCompositionTransport.swift:46-49`（强制 `.anonymous`）；`Core/GrowthCenterService.swift:20-37`；`Core/GrowthNormalReadTransport.swift:45-48`（白名单无 leaderboard）；`/anonymous` 在 `Core/ChinaReviewedRouteCapability.swift:1419` 标为 `.missing` | 我的 → 成长中心：总积分榜不显示"第 N 名"，"查看榜单"入口隐藏，完整榜单打不开。小程序两者都有 | app（改用已有的 `.legacy` 合同，见 `Core/RePoint04GrowthLeaderboard.swift`）；如坚持匿名合同则需服务端新增路由 | 小 | P2（app 注释称匿名榜"有意不接路由"，是否有意关闭：不确定） |
| 4 | `/api/club/remove-member` | 2（权限范围） | `ApiClubController.java:1064`（`canManageMembers` 见 `:317`：创建者、治理角色或 `member:manage`） | `chengyinhub-xcx/pages/club/detail/index.wxml:782`、`index.js:3706` | `Core/ClubManagementContracts.swift:51-53`（只有 `club.isOwner` 才允许移除）；`App/ClubManagementView.swift:267` | 俱乐部 → 俱乐部详情 → 管理 → 成员管理：联合创建者、管理员、有成员管理权限者在小程序能移除成员，app 里看不到"移除"按钮 | app（与同页审批按钮同用 `canGovern` 并加 `member:manage`；body `{clubId, memberId}` 已一致） | 小 | P2 |
| 5 | `POST /api/merchant/public-home` 返回的 `gallery`、`tags` | 3 | `ApiMerchantController.java:423`（原样返回存储字符串，`PublicMerchantVO.java:81-82`） | 写入为 JSON 数组：`chengyinhub-xcx/pages/merchant/decor/gallery/index.js:281`；读取：`chengyinhub-xcx/subpackageMember/components/cy/profile/index.js:126-135`（`JSON.parse`） | `Core/PublicMerchantHome.swift:87-88`、`:99-101`（只按 `;` 切分）；`App/PublicMerchantHomeView.swift:292-297` | 首页 → 主题详情 → 阵容商家卡 → 商家主页：相册只有一张坏图（整个 `["https://…"]` 被当成 URL），标签显示成原始文本 `["咖啡","书店"]` | app（复用 `Core/MerchantOperationsContracts.swift:213-221` 已有的 JSON 解析） | 小 | P2 |
| 6 | `GET /api/topic/fe/sale-readiness`、`POST /api/topic/fe/publish-for-sale` | 1 | `ApiFreeExploreAuthorController.java:83`、`:95` | `chengyinhub-xcx/pages/publish/fabu/index.js:5136-5190`（经 `fe-author-sale.js:93`、`:107`） | 只有路径常量：`Core/PlayerContentMPContract.swift:92-99`，无页面调用 | 发布 → 编辑器：自由探索作者在位置都承接后，看不到"填价发布开售"面板，无法从编辑器开售 | app | 中 | P2（不确定：如 app 通用定价页 `/api/topic/pricing/confirm` 也能处理自由探索主题，则降为 P3） |
| 7 | `GET /api/marketing/product/list`（多人票） | 2 | `ApiMarketingProductController.java:52`（可选 `topicId`；不带时返回全站可售列表） | `chengyinhub-xcx/pages/topic/index/index.js:600`（`{topicId, limit:20}`） | `Core/TopicPurchaseCheckout.swift:573`（只发 `limit=50`），`:352` 在端上按主题过滤 | 全站在售商品超过 50 个后，某主题的双人票、小队票可能不出现在结算页 | app（加 `topicId`） | 小 | P3（是否已发生：不确定） |
| 8 | `/api/user/update` 的 `heroBg`、`/api/user/info` 的 `heroBg`（缺省用 `/api/common/banner` showType=2） | 1 / 3 | `ApiUmsMemberController.java:739`（写入）、`:665`（返回） | `chengyinhub-xcx/subpackageMember/components/cy/profile/index.js:2119-2137`、`:1450`、`:1406` | `Core/ProfileLocalCover.swift:5`（只存本机）；`Core/ProfileEditContracts.swift:214-216`（无 `heroBg`）；`App/AccountView.swift:1140` | 我的 → 编辑资料 → 封面：app 选的背景只在本机，换机或重装即丢；小程序设置的背景在 app 不显示；未设置时也不显示运营默认横幅 | app | 小 | P3 |
| 9 | `/api/im/dm/permission` 及发送拒绝码 `IM_DM_REQUEST_NOT_ACCEPTED`、`NEEDS_ACCEPT`、`TEXT_ONLY`、`NO_LINKS`、`TOO_LONG` | 1 | `ApiImController.java:335`；`chengyinhub-system/.../service/IImSendPolicyService.java:21-27` | `chengyinhub-xcx/subpackageB/pages/im/chat/index.js:341-363`、`:415-428` | 无预检，也不处理这些拒绝码；接受、拒绝请求已有（`Core/MessagingContracts.swift:357-470`） | 仅当服务端开关 `imMessageRequests` 打开（默认关）：与陌生人首聊时 app 仍允许发图片、卡片、长文本，发出后失败，看不到小程序的"仅文字、N 字以内"提示和"等待对方接受"状态 | app | 小 | P3 |
| 10 | `POST /api/merchant/list` 返回的 `tags`（商家发现卡片） | 3 | `ApiMerchantController.java:559`（`tags` 为 JSON 字符串） | `chengyinhub-xcx/pages/play/components/scene-roam-discover/index.js:46-48`（`JSON.parse`） | `Core/MerchantDiscovery.swift:51-55`（按标点切分，不解析 JSON） | 商家卡标签显示为 `["咖啡"`、`"书店"]` 这样的碎片 | app | 小 | P3（入口是否可达：不确定，疑似经 `App/GlobalSearchView.swift:161` 的商家页签） |
| 11 | `POST /api/merchant/list` 首页搜索带 `categoryId` | 2 | `ApiMerchantController.java:559`（`categoryId` 过滤商家行业 id） | `chengyinhub-xcx/pages/search2/shared/utils/discover-search.js:205-220`（商家只发 `name`） | `Core/SearchMapService.swift:167-175`（给商家也加了内容分类 id） | 首页 → 搜索 → 选分类：商家结果按无关的行业 id 过滤，为空或不对 | app（商家查询去掉 `categoryId`） | 小 | P3 |
| 12 | `/api/template/updateLibraryStatus`（status=2 撤回广场审核） | 2 | `ApiTemplateController.java:356`（1 上架 / 2 撤回待审 / 3 下架） | `chengyinhub-xcx/subpackageA/pages/myproject/index.js:1055`；`subpackageA/utils/template-market.js:24-28` | `Core/MyProjectMutations.swift:73-75`、`:136-140`（只发 1 或 3） | 发布 → 我的项目 → 模板：审核中的模板没有"撤回广场审核"按钮 | app | 小 | P3 |

服务端文件均在 `chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/` 下，表中只写文件名的条目同此目录。

## 需要注意但不计入差异

- `/api/xmas-card/*`（light、ending、pulse、wish、wishes、items、item、trees、tree-verify、tree-claim-code，`ApiXmasCardController.java:51-122`）：
  - 这是小程序独有的圣诞颂歌季节玩法，季节已过。
  - app 的颂歌结尾只在本地处理（`Core/PlayXmasFinale.swift:3-5`），没有点树、愿望、道具和奖品券。
  - 圣诞寻树领码 `/api/xmas-card/claim-code` 已对齐。
  - 如明年复用，属 app 大项。
- app 路由表滞后：
  - `Core/ChinaReviewedRouteCapability.swift:1455`、`:1457` 仍把 `/api/im/message/edit`、`/recall` 标为 `.missing`，服务端 master 已有这两个路由。
  - app 的置顶、搜索路径（`/api/im/pin|pins|unpin|search`）与服务端（`/api/im/message/pin|unpin`、`/api/im/group/pins|search`）不一致。
  - 这些入口目前隐藏，用户看不到问题。打开群消息编辑、撤回或置顶前，需先改 app。
- 话题封面：`/api/topic/cover/*` 为 `.missing`。可达页面是否因此出现坏状态：不确定，未复核。

## 排除（有意关闭或不在范围）

- 商家中心与合作（app Release 隐藏，`Core/PlayerLaunch.swift:10-14`，前缀 `pages/merchant/`（公开主页除外）、`pages/coop/`、`topic/merchantinfo`、`merchantapply`）。小程序这些页面上的功能 app 都没有，按规则不计。若以后开放，已知缺口如下：
  - 章节供给报名、重新确认、暂停（`ApiCoopController.java:831`、`:1115`、`:1137`），被 `App/MPFirstCoopWrites.swift:40-49` 的非资金写入白名单漏掉；
  - 调名额、暂停新售（`:1027`、`:1056`）；
  - 展示条款编辑（`:925`、`:959`）；
  - 自承接撤回（`ApiFreeExploreAuthorController.java:65`）；
  - 圈子角色配置不带 scope（`ApiCircleThemeController.java:129`）；
  - 商家参考结算列表与异议（`/api/fe/reference-settlement/merchant`、`/dispute`）及结算说明（`/note`）；
  - app 有"拒绝候选"按钮，但服务端没有 `/api/coop/candidates/reject`。
- 漫游点亮 `/api/roam/checkin`（`ApiRoamController.java:1000`；小程序 `pages/roam/index.js:1212`）：app 明确 `RoamExperienceCapabilities.location = false`（`Core/RoamExperienceContracts.swift:182-185`），视为有意关闭。如这不是本意，这条应升为 P2，改 app，中等规模。
- 在场、附近跑者、领地玩法、队伍轨迹（app 改用 `team/area/*`）、旅程叙事读取（剧情流主题暂停）、角色档案与分支（`Core/CastService.swift:15`）、营销归因领取：有意关闭。
- 平台通行证与礼物、`registration/xpay`、`registration/pay`（jsCode）、`coop/deposit/create`（JSAPI，app 用 `/app` 变体）、小程序码分享、微信手机号绑定：仅微信或通行证。
- 支付宝 / Stripe：只有服务端报价列出该渠道时才显示，master 从不列出。
- AI 路由、骰子：不在范围。
- app 中服务端无映射的 508 条字面量：大部分是路径前缀、注释文本或测试夹具。其余位于 `.missing` 闸门或 Release 关闭的开关后（好友、频道、城市游戏、创作者工坊、外部游戏等），可达页面不会发出请求。

## 服务端改动分组

12 条差异都可以只改 app，服务端不是必改。只有两条可以选择改服务端，代价更大，不建议。如果选择改，两组各改一个 Java 文件，互不重叠：

| 组 | 内容 | 只改的 Java 文件 | 对应差异 | 规模 |
|---|---|---|---|---|
| S1 | 新增 `GET /api/merchant/crm/marketing-consents/result`（按 requestId 回读） | `ApiMerchantCrmController.java`（服务层如需新方法，放在单独的 consent service 文件内） | #2 | 中 |
| S2 | 新增 `/api/growth/leaderboard/anonymous`（匿名榜） | `ApiGrowthController.java` | #3 | 中 |

建议：不改服务端，两条都在 app 侧处理（#2 直接 POST 后 GET 回读，#3 用 `.legacy` 合同）。

## app 改动清单（按优先级）

- P2：#1 新人券、#2 营销同意开关、#3 成长榜、#4 成员移除权限、#5 商家主页相册与标签、#6 自由探索开售（不确定）
- P3：#7 多人票带 topicId、#8 主页背景、#9 私信请求预检、#10 商家发现标签、#11 搜索商家分类、#12 撤回广场审核
