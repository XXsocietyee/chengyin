# r17 路线图 20 项 · 合并后核对(4e616d8d2)

日期 2026-12-22。只读核对:`docs/delivery/r17/L01–L34.md` 对照集成分支 `XXsocietyee/integ-r17-round2` @ `4e616d8d2`(= 7e7b855af + R3B);R3A(`r3a-review`)与 SQL 包在之后的集成头 `278f574b1` 上,#9 / #12 / #17 的 R3A 行按那一版核对测试文件。没有改产品代码;唯一的修复另放分支并已合入(见 §3)。

**12-22 之后的决定(本版已按此改)**:线上路线内容 12-19 已整体替换,L01 / L02 / L18 / L19 的内容草稿与 L10 / L11 的台词 / 终局草稿一律**不要执行**(819041b31:文件头标明,并带守卫保证在替换后的内容上 0 行生效);#1 / #2 / #14 的内容问题由那次替换解决,代码保留。L07 的 142 张图已在线(HTTP 200、大小一致)。L32 牛皮纸主色定为基线色。chein-app 的 Swift 已在 App CI 里编译(运行中)。

## 怎么核的

1. **文件还在不在**:逐篇抽出交付说明里点名的源码 / 测试路径,在 4e616d8d2 上查;再把每条 `origin/feat/r17-L*` 车道自己**新增**的文件逐个查是否还在合并树里。
2. **行为还在不在**:34 条车道新增 / 改过、且合并树里仍存在的小程序单测共 131 个文件,在 4e616d8d2 上一次跑完(`node --test --test-concurrency=2`,先 `node ../ci/prepare-mini-artifacts.js`):**1630 个,1629 过,1 失败**(§3,已定位并修)。这些测试钉着各项的入口(wxml 绑定、页面方法、组件、接口路径),过了即入口仍在。
3. **后端**:各车道新增的 `*Test.java` 逐个核对仍在合并树里(全部在);本机不跑 Java,结果以正在跑的全量 CI 为准。

「完成」= 代码 + 测试都在、小程序单测过;「待业主」= 代码在,要业主拍板 / 启用才生效;「缺」= 交付说明自己写明没做的部分。

## 1. 路线图 20 项(L01–L16)

| # | 内容 | 车道 | 状态 | 验证(4e616d8d2 上) | 缺 / 待业主 |
|---|---|---|---|---|---|
| 1 | 内容错位一次修(提示 / 揭晓与正确选项对齐) | L01 | 完成(内容由 12-19 线上替换解决) | `qa-server-order-r17.test.js`;`QaContentAlignmentTest`(对齐守卫代码保留) | 对齐草稿 `sql/draft_r17_content_align.sql` **不要执行**(按 12-04 内容写,在替换后内容上 0 行) |
| 2 | 选项服务端打乱、两端按服务端顺序渲染 | L01 | 完成 | `qa-server-order-r17.test.js` | 内容侧同 #1 |
| 3 | 圣诞颂歌兑奖合规 + 故事流死胡同不变量 | L03 | 完成 · 规则条款待业主 | `carol-claim-rules-r17.test.js`、`flow-dead-end-r17.test.js`(入口 `utils/story-tap.js guardFlowDeadEnd`) | 未确认的规则条款逐条见 §1.1;「截图 → 小红书私信」参与方式是产品决定,未改 |
| 4 | 让「卡住」看得见(埋点逐条拒收、章节层埋点、卡住巡检) | L04 | 完成 · 巡检任务待业主 | `analytics-rejected-r17.test.js`、`chapter-events-r17.test.js`;`PlayStuckMonitorTaskTest` | 巡检任务 sys_job 已由 SQL 包转为正式迁移、POST_DEPLOY 且默认暂停,待业主启用 |
| 5 | 漏斗断点五件套 | L05 | 完成 | `r17-l05-funnel.test.js`;`MarketingProductQuoteIosBlockedTest` | 通票 / 礼品注册为虚拟支付商品按 D9 不做 |
| 6 | 首局到站(去起点卡、拦截写距离、拒定位不悄悄降级) | L06 | 完成 | `r17-l06-first-arrival.test.js`、`routes16-flow-1219.test.js`(入口 `gostart` 卡、`_startRefusal`) | 「同一路线第二次进入默认跳过」「车头朝上罗盘」记为后续;卡上距离不逐次刷新 |
| 7 | 性能 P0 + 包体余量(CDN) | L07 | 完成 | `r17-l07-perf.test.js`(入口 `.chprior__fold` 收起前几章) | 142 张 CDN 图已在线(HTTP 200、大小一致),无需上传 |
| 8 | 资格失效 / 本场结束整屏空态 + 可读性小修 | L08 | 完成 | `r17-l08-advanced-refusal.test.js` 等 4 个;`ApiAdvancedPlayRefusalCodeTest`、`StoryGrantBadgeBridgeTest`(入口 `applyAdvancedRefusal`、控制器 `rejected(e)` 带 errorCode) | 剧情徽章名字 / 图标要作者侧加字段,未做 |
| 9 | 代价与计分 | L09 + R3A | 完成 | `r17-l09-answer-cost-hint-v2.test.js`;`AnswerCostReaderTest`、`AccusationTriesPolicyTest`;R3A:`TopicRouteRuntimeServiceImplTest`、`AccusationRuntimeReceiptTest`、`R17R3AScoringViewTest` | R3A:答题代价与指认限次只对开局时盖了计分版本号的局生效(老局免费重答到底);`sys_config play.answer_cost.enabled=false` 即关(没有这一行 = 开) |
| 10 | 提示梯 v2 | L09 + R3A | 完成 | 同上;`PlayHelpLadderV2Test`、`PlayHelpFrozenNodeConfigTest`(入口 `.hl__tag` 级别标签) | R3A:到站免费只送线索层,答案与首字层永远按标价,进行中的局不变价 |
| 11 | 定位触发语音 MVP | L10 | 完成(代码)· 台词搁置 | `r17-l10-corridor-editor.test.js`、`r17-l10-walking-sync-hardening.test.js`;`CorridorBeatRulesTest` | L10 台词草稿搁置、**不要执行**:要按现在的线上内容重写并经业主批准;耳机提示 / 回听 / 整线离线 / 锁屏触发不在 MVP(锁屏按 D2 不做) |
| 12 | 推理终局 | L11 + R3A | 完成(代码)· 终局文本搁置 | `r17-l11-deduction-choices.test.js`;`DeductionFinaleR17Test`、`MysteryMetaFinaleDraftR17Test`;R3A:`AccusationRuntimeReceiptTest`(多槽与单选指认共用机会数) | 5 条悬疑线终局草稿搁置、无 SQL 可跑:要按现在的线上内容写新文本并经业主批准 |
| 13 | 选择可见化 + 分支 lint | L11 | 完成 | 同上;`StoryChoiceEchoR17Test` | — |
| 14 | 内容重做第一批(最弱 5 条 + 14 站) | L02 | 完成(内容由 12-19 线上替换解决) | `RouteContentLintTest`、`R17WeakRoutesDraftLintTest`(无小程序单测,纯后端 / 内容) | 两份 L02 内容草稿**不要执行**;lint 只有规则与测试,是否接成发布硬闸待业主拍板 |
| 15 | NPC 一体化(角色时刻) | L10 + L13 | 完成 | `r17-l10-cast-moments.test.js`、`play-lazy-r17.test.js`;`CompanionReactiveHookTest`(最终只有 L13 一个接入点) | 作者台词表页签(CSV)属 #17,未做;没写 lines 的主题不出声 |
| 16 | 完局循环 + D8 活动结束宽限 + D10 守卫 shadow | L12 + R3B | 完成 | `r17-l12-finish-loop.test.js`;`R17L12FinishLoopProjectionTest`、`R17L12ActivityEndGraceTest`、`R17L12GuardRewardModeTest`、`R17L12SecondRouteOfferTest`;R3B:`R17R3BSecondRouteOrderTest`、`SecondRouteOrderMyBatisTest` | R3B:第二条路线优惠一次通关只给一张单(待付也占位,取消 / 过期 / 退款释放,并发下单按会员串行)。结局图鉴不给未达成结局的 hint;带队共享局场次窗口未接宽限(有意) |
| 17 | 反应式内容系统 + 单一 `kits.json` | L13 + R3A | 完成(服务端 / 小程序)· App 编译待 CI | `ReactiveLineEngineTest`、`ReactiveLineServiceImplTest`、`KitManifestDriftTest`、`ApiPlayReactiveControllerTest` 等 9 个;小程序请求在 `pages/playkit/utils/cast-moment-rules.js`;R3A:`ReactiveLineServiceImplTest` 加客户端反复触发不刷计数 / 好感 / 标签 | App 端源码在,Swift 编译在 chein-app CI 上跑(结果待 CI);答错回复 / 提示框架运行期接线留给 owner 车道 |
| 18 | 推理 kit 家族(卷宗 / 证言 / 街序) | L14 | 完成 | `deduction-kits-r17.test.js`;`DeductionKitsTest`(组件 `playkit-casebook` / `-testimony` / `-streetseq`) | 卡与证据是否按队共享、证人退场后能否重开,待业主定 |
| 19 | 组队社交层 | L15(+ L34 定向互动)+ R3B | 完成 · App 编译待 CI | `r17-l15-team-social.test.js`、`r17-l34-team-signal.test.js`;`TeamSocialServiceImplTest`、`ApiPlayEncounterTeamSocialTest`;R3B:`r17-r3b-team-pause-growth.test.js`、`GameRuntimeRunningDeadlineSqlTest` | R3B:全队暂停 10 分钟到点由服务端失效、队员可在自己手机「继续」、限时站走时不被盖;连点发起投票不清空选票、单人不轮询队伍接口。夜间路线不开内鬼、中立「记者」未做;iOS 暂停层在其他 sheet 上弹不出(App 侧已知);Swift 编译结果待 chein-app CI |
| 20 | 留存运营层 + extras | L16 | 完成(部分取已合实现) | `l16-festival-overlay.test.js`、`l16-heads-up-safety.test.js`、`l16-play-clocks-issue.test.js`、`l16-retention-pages.test.js`;`RetentionServiceTest`、`FestivalCalendarServiceTest`、`AuthorTopicFunnelServiceTest` 等 11 个 | 徽章 set 的 `card:` / `stamp:` 未接;开关草稿未执行(先通关再发布默认关);见 §2 X2–X4 |

### 1.1 #3 规则页:未经业主确认、因此没显示的条款(逐条)

> 2026-12-22 业主已逐条回答,规则页已写全(见 L03.md「开放问题」);下表留作记录。

规则页源码 `chengyinhub-xcx/pages/playkit/components/carol-end/rules.wxml`(carol-end 与 xmas-finale 两张卡共用):已显示的只有第 5–8 行四条(奖品 / 参与资格 / 参与方式 + 分享不是条件 / 开奖),口径来自 `chengyinhub-admin/sql/migration_20261218_xmas_draw_xhs.sql`。下列条款**没有显示**,业主确认哪条,就在 rules.wxml 第 8 行之后加一行 `<text class="cr__r">…</text>`(两张卡同时生效);逐条出处是 `docs/delivery/r17/L03.md` 第 45–51 行:

| # | 条款 | L03.md | 需业主答 |
|---|---|---|---|
| a | 主办方 | 第 45 行 | 公司全称,还是写「城瘾」 |
| b | 抽法 | 第 46 行 | 是否写「从有效参与者中随机抽取」 |
| c | 中奖通知、公布渠道与领奖方式 | 第 47 行 | 是否「由城瘾小红书账号私信通知」;怎么领 |
| d | 奖品形式与税费 | 第 48 行 | 现金 / 实物 / 礼品;税费谁承担 |
| e | 截止口径 | 第 49 行 | 是否「1 月 3 日之前的私信有效」 |
| f | 平台免责声明 | 第 50 行 | 是否加「本活动与微信、苹果公司无关」(车道建议加,iOS 尤其需要) |
| g | 领取抽奖凭证这一步 | 第 51 行 | 礼物卡上有「领取抽奖凭证」按钮,但 12-18 参与口径里没有;规则里写不写 |

另:参与方式仍是「截图 → 小红书私信」(L03.md 第 52 行),c8 提醒平台规范限制引流到第三方,建议改为小程序内登记 —— 产品决定,未改。

## 2. 合并中「丢了」的东西:逐项结论

34 条车道新增的文件里,只有下列在 4e616d8d2 上不在原路径。**没有一项是无意丢失。**

| 车道 | 不在原处的文件 | 去向 / 原因 |
|---|---|---|
| L16 | `pages/play/utils/orient-cache.js`、`tests/unit/l16-orient-offline-cache.test.js` | 集成决定 X2:与 L21 `route-offline-cache` 重复,取 L21(同样只留最近 3 局);INTEGRATION.md §2-6 |
| L16 | `pages/play/play-brief-rm.wxml`、`tests/unit/l16-sky-fade-reduced-motion.test.js` | 集成决定 X3:与 L20 Skyline 淡入 / 减少动效重复,取 L20(出发前页开关仍在,`storyIntro.rmAsk`) |
| L16 | `pages/playkit/utils/play-issue.js` | 集成决定 X4:「遇到问题」只留 L22 一处入口(`cy-play-report`) |
| L04 | `chengyinhub-admin/sql/draft_20261222_play_stuck_monitor_indexes.sql` | SQL 包(f2c7f3c69)转为正式迁移 `migration_20261222_play_stuck_monitor_indexes.sql` |
| L04 | `pages/play/utils/chapter-events.js` | 包体收口挪到 `pages/playkit/utils/chapter-events.js`,游玩页经 `play-lazy.js` 按需载入;测试已跟到新路径并通过 |
| L23 | `pages/play/utils/play-location-health.js` | 同上,挪到 `pages/playkit/utils/play-location-health.js` |
| L17 | (交付说明提到的 `pages/topic/routes` 城市路线目录页) | L17 自检撤掉(业主规则:不新增页面) |

交付说明里点名但仓里没有的 `scripts/uiaudit/action-ledger.json`、`route-matrix.json` 是生成物(`.gitignore`,CI 的 mini_prepare 现场生成),不算丢失。

集成时各车道互相钉源码的断言有两处放宽(L03 / L22 死胡同判定,INTEGRATION.md §2-14);计数类断言按合并树实测更新(GET 矩阵 163、cy-page-title 92、标题页 170 等)。

## 3. 这次核对发现的问题(1 个,已修并已合入)

- **现象**:4e616d8d2 上 `node ci/prepare-mini-artifacts.js` 报 `generated ledger has missing/duplicate/unmapped controls`;`tests/unit/action-ledger.test.js:1495` 红(2 !== 0)。CI 的 mini_prepare / mini_unit 会因此失败。
- **原因**:包体收口提交 5ba62c385 把 `pages/play/utils/cast-moments.js` 的页上方法包进 `Object.assign(...)`,动作台账按对象字面量找 handler 源码行,`onMomentAnswer` / `onMomentClose`(`index.wxml:2086` 的 `cy-cast-moment` 绑定)的 staticSource 变成 `index.js:0`。
- **修复**:`XXsocietyee/r17-ledger-fix` @ `614b240ad`(只改这一个文件:方法恢复成字面量 `api`,返回时再并上按需载入的桩),**已由 owner 合入集成分支**。修后 prepare-mini-artifacts 通过(7097 个控件),`action-ledger` / `r17-l10-cast-moments` / `play-lazy-r17` / `action-ledger-handler-sources` 90/90。

## 4. 第二波车道(L17–L34)

都不在路线图 20 项里,一并核对:交付说明点名的文件都在(上表除外),车道单测在 4e616d8d2 上全过。

| 车道 | 内容 | 验证 |
|---|---|---|
| L17 | 玩家旅程复查(c1)余项 | `r17-l17-journey.test.js` |
| L18 | 玩法评审 cloud-2 + G2 余项 | `r17-l18-flawless-run.test.js`、`r17-l18-keep-going.test.js` |
| L19 | c3 内容补漏 | `answer-source-l19.test.js` |
| L20 | c4 UI / 动效 | `r17-l20-ui-motion.test.js`、`r17-l20-skyline-divergence-register.test.js` |
| L21 | c5 性能 P1/P2 | `r17-l21-perf.test.js` |
| L22 | c6 反馈闭环 | `r17-l22-feedback-loop.test.js` |
| L23 | c7 城市定向可靠性 | `r17-l23-location.test.js`、`-background-gap`、`-safe-message`、`-server-clock` |
| L24 | c8 增长线(+ R3B) | `r17-l24-growth.test.js`;R3B:`r17-r3b-team-pause-growth.test.js`、`SelfPlayPricesOnSaleSqlTest`、`MarketingProductCatalogServiceTest`、`SubscribeTemplateFeatureTest`(通票省钱行只在现金真能付时出、单买价只算在售路线;送礼入口带 `forGift=1`;召回任务关着就不下发订阅模板) |
| L25 | 小程序 ↔ App 对齐 | 只文档 |
| L26 | 路线自动走查 | `route-playthrough-harness.test.js`;`ci/route-playthrough/build-fixture.js --check`(37 条路线) |
| L27 | 隐私与平台审核 | 只文档 / App |
| L28 | 后端压测 | 两条索引迁移 + 压测清单(后端) |
| L29 | 定位语音内容草稿 | `r17-l29-voice-lines.test.js` |
| L30 | App Store 上架 | 只文档 / App |
| L31 | 20 条城市路线几何与节奏 | `r17-L31-route-pacing.test.js` |
| L32 | 户外可读 + 无障碍 | `outdoor-a11y-r17-L32.test.js`(牛皮纸主色已定:保留基线色,INTEGRATION.md §2-11) |
| L33 | 弱网 / 断网 / 低电量 | `r17-l33-street-conditions.test.js` |
| L34 | 队友定向互动 + 本队短句 | `r17-l34-team-signal.test.js` |

## 5. 仍然开着的(只列真没定的)

- **L02**:内容 lint(`RouteContentLint`)是否接成发布硬闸。
- **L14**:卡与证据是否按队共享;证人退场后拿到证据能否重开(默认 `giveUpAfter=2`)。
- **L11 / L10**:终局文本与沿途台词按现在的线上内容重写,经业主批准(旧草稿不要执行)。
- **L04**:卡住巡检任务启用(迁移 `migration_20261222_play_stuck_monitor_job.sql` 为 POST_DEPLOY、默认暂停)。
- **L16**:开关与配置 —— 先通关再发布闸门(`sql/draft_20261222_author_clear_gate_switch.sql`,`chengyin.author.clear.required`)、每日城谜题库(`sql/draft_20261222_daily_question_pool_sample.sql`,示例题待内容组替换)、工单 / 反馈后台菜单(`sql/draft_20261222_support_feedback_admin_menu.sql`,未授权任何角色)。
