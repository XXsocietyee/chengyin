# r17 · R3B 队伍暂停 + 送礼 / 召回 / 优惠入口修复

- chengyin `feat/r17-R3B`,从 `origin/integ/r17`(b6820bab)切出;集成方已把代码提交合进 `integ/r17`,本分支随后快进到 e72807c9。
- chein-app `feat/r17-R3B`,从 `origin/ui/batch-team-1222` 切出,已并入该线最新提交。**Swift 没有在本环境编译,也没有运行**(没有 Swift 工具链)。
- 没有部署,没有碰生产,没有新页面,没有新表,没有 SQL,没有改剧情或音乐。

## 逐项

每条都先写测试在未改的基线上跑一遍,再改代码。

| 项 | 结论 | 基线上的失败 | 修法 |
|---|---|---|---|
| 1 暂停锁住队友 | 复现,已修 | 满 10 分钟仍 `paused=true`;遮罩没有出口 | 见「暂停契约」 |
| 2a 连点发起投票清空选票 | 复现,已修 | 第二次 `vote/open` 换了 `vote.id`,已投的票丢失 | 同种、同站的投票还开着就返回同一轮;导演台「开会」同样。换站、已公布、已超时才是新的一轮 |
| 2b 选项编号 / 文字 / 数量没校验 | **不是缺陷** | 新测试在基线上直接通过 | 没改代码。`clientOptions` 本来就校验编号格式、重复、空文字、24 字、2–8 个;`clientOptionsAreFullyValidated` 钉住 11 种坏输入 |
| 2c 单人也轮询 | 复现,已修 | 服务端答 `available:false` 后仍 6 秒一轮 | 队伍、互动两个接口都答「没有」才停;打开一站再问一次,有队友就恢复。请求失败不算单人 |
| 3 送礼入口没带 forGift | 复现,已修 | 跳转 URL 是 `?id=31` | 只有 `onBuyGift` 带 `&forGift=1`;通票行、结算层的 URL 不变,三个 URL 都有测试 |
| 4 召回关着仍下发模板 | 复现,已修 | 模板已配、任务关着时仍下发 `roamRecall` | 与发送端读同一个键 `feature.roamRecall.enabled`,开着且模板有效才下发 |
| 5 现金付不了仍写「省 ¥X」 | 复现,已修 | 现金关着仍有 `standaloneTotal`;停售、下架路线也计价 | 服务端只在 `cashAvailable` 为真时给合计与省钱数,小程序再判一次;单买价只取在售路线,条件与下单闸相同 |
| 6 多张待付单各拿一次 8 折 | 复现,已修 | 两条路线的待付单都是 23.20 | 见「第二条路线优惠」 |

基线额外问题:`pages/play` 合并后是 1925.1KB,超上限 142 字节(没有碰上限)。五张 PNG 无损重压(RGBA 逐点一致)省 185 字节;集成方之后又省了约 5KB,现在 1920.1KB。

## 暂停契约(两端相同)—— 已作废

> 业主 12-22 撤掉全队暂停,本节与第 1 项的代码、接口、测试都已删除,见 L15.md「业主 12-22 改版」。第 2–6 项不变。

`GET /api/team/social/state` 的 `sync`:

| 字段 | 含义 |
|---|---|
| `paused` | 暂停是否仍有效。从领队点下起满 10 分钟为 false,读时判定并落库;轮询、上报所在站、重复点暂停都不续期 |
| `pauseId` | 只在 `paused=true` 时有。同一次暂停不变,新的暂停是新编号 |
| `stationTimed` | 只在 `paused=true` 时有。本人(或本人在册的队)在这一场有进行中、截止未到的限时会话 |

盖遮罩的条件:`paused && 不是领队 && !stationTimed && 本机记住的编号 != pauseId`。

- 点「继续」:把 `pauseId` 存在本机,立刻收起遮罩。不发请求,队伍对其他人仍是暂停。退出重进仍有效,新的暂停会再盖。
- 遮罩上只有「领队 X 暂停了」和「继续」。原句后半「等领队继续」已删,因为现在不必等。
- 旧后端没有 `pauseId` 时按固定编号处理,按钮照样有效。旧客户端只读 `paused`,10 分钟后也会自动解开。
- 小程序宿主仍是 `.ts-host`(fixed + 字面层级),组件里没有 fixed、z-index、root-portal。
- 存储键:小程序 `ts_play_on`,App `teamSocial.playOnPauseID`,都只存最近一次。

**没有覆盖的一种计时**:零体力「恢复挑战」的时限存在路线状态里,不在限时会话里,`stationTimed` 不含它。队员可以点「继续」避开。

## 第二条路线优惠

- 占用 = 通关之后本人的「已付自玩票」或「还能被付款的折扣待付单」,最多一张。
- 释放:取消、关单、退款立即释放。没点过支付的单过了付款窗口就释放。**点过支付的单过期后仍占着**,因为钱可能晚到,要等关单任务确认关闭。
- 并发:建单事务第一条 SQL 锁会员行(与 `create()` 原有的锁相同,次序仍是会员 → 主题),再数占用。
- 价格:两张单同时拿着折后报价时,后到的回 409「价格已更新，请重新确认」并整笔回滚,不会悄悄按原价建单。
- 默认仍关闭(percent 0);关闭时价格与报价校验和原来一致。
- 没有新表、新列。待付折扣单按 `discount_amount > 0` 认,所以俱乐部会员价的待付单也算占用。要精确到「哪张单用了这个优惠」需要加一列,**由业主决定**,目前不需要。

## App

- 第 1 项和 2c 已做:`Core/TeamSocial.swift`、`Core/TeamSignal.swift`、`App/TeamSocialViews.swift`、`App/TeamSignalViews.swift`、`App/PlayExperienceView.swift` 与文案。
- 2a、第 6 项是服务端行为,App 不用改。
- 第 3、4、5 项在上线线上没有对应界面(没有主题页送礼入口、召回提醒、省钱行),不用改。
- 基线的 `TeamSocialCoordinator` 少一个 `retryable` 分支,会编译失败;上线线同时修了,已合并。
- 已知未修(L15 待决问题 10):其他 sheet 开着时,暂停层要等它关掉才出现。

## 测试

| 范围 | 结果 |
|---|---|
| 后端相关类 | `TeamSocialServiceImplTest` 15、`GameRuntimeRunningDeadlineSqlTest` 1、`SubscribeTemplateFeatureTest` 3、`MarketingProductCatalogServiceTest` 18、`SelfPlayPricesOnSaleSqlTest` 1、`R17R3BSecondRouteOrderTest` 8、`R17L12SecondRouteOfferTest` 6,全过 |
| 后端全量(本地,2518 个类) | 20588 条:2 失败、43 错误、678 跳过。2 条失败(`PlayTeamSeatAndScopeTest`、`AdvancedPhotoOrchestrationTest`)在干净基线上同样失败;43 条错误都是本地没有 MySQL。第一次跑到一半内存不足,剩下的类加大堆后补跑 |
| 小程序全量 | 21935 条,25 失败;基线 26。没有新增失败,少的一条是 `pages/play` 体积 |
| 小程序指定项 | `r17-r3b-team-pause-growth.test.js` 7、`package-graph-shipped`、`play-chapter-flip-async-1209`、`startup-perf-guard` 全过;`skyline-webview-equiv.js --base origin/r16-z25` PASS |
| App | `TeamSocialTests` 新增 3、`TeamSignalTests` 新增 1,**未运行**。`check_test_shards.py` 0 错误;`check_scaffold.py` 在基线和本分支都因 `team.network`、`team.stale` 两个旧键失败 |

`R17R3BSecondRouteOrderTest` 用真 mapper + 真事务(H2),覆盖:两单并发、取消再下单、放弃与支付中过期、付款占用、退款释放、新的通关、关闭状态。`SecondRouteOrderMyBatisTest` 把同一组用例放到真 MySQL 8。

### GitHub CI

- 第一次(run 51079834022,e3260036):backend 停在 `ci/test_http_e2e_entry.py`(迁移台账),Maven 没有跑到;mini_static 失败项与 `integ/r17` b6820bab 的 run 51075474494 逐条相同。两处都不是本车道引入。
- 第二次(run 51084641536,e72807c9,台账已修):
  - 后端单测 20792 条,0 失败、0 错误、677 跳过。**`SecondRouteOrderMyBatisTest` 在真 MySQL 8 上 8/8 通过**。
  - 后面的 MySQL 集成步骤 484 条里 4 失败、7 错误,所以 backend 仍是红的:`ThemeRuntimeMySqlIT`(测试反射找不到 `scopedActionKey`,以及限时站结算断言)、`AdvancedGameRuntimeMySqlIT`(并发提交断言)、`NpcCurrentRegistrationMySqlIT`(测试库没建 `topic_route_session`)。这些类和它们测的方法本车道都没有改;之前的运行没有走到这一步,所以没有同一步的基线可比。
  - mini_static 仍是红的。红项里有 `pages/playkit/components/team-social/index.js`:请求封装的路径无法静态核对(U1)、`silentError` 未登记理由(U5)、`busy` 只当内部状态。这三类在切分支的 b6820bab 上(run 51075474494)同一文件就已报出,是 L15/L34 的旧债,不是本车道引入,也没有在这里修。

没有做:微信开发者工具、真机、iOS 模拟器截图(本环境没有)。

## Self-check(BRIEF 1–9)

| # | 结果 | 依据 |
|---|---|---|
| 1 | PASS | 没有新页面、剧情、音乐、支付方式改动 |
| 2 | PASS | 没有新开关;`giftBuyEntry`、召回、第二条优惠仍默认关。暂停和投票修的是已上线行为 |
| 3 | PASS | 只加 `pauseId`、`stationTimed`;旧端照常用,10 分钟后自动解开 |
| 4 | FIXED | 连点投票幂等;折扣单按会员串行;价格变了回 409,不改价成交 |
| 5 | PASS / App 未编译 | 两端同一套暂停判定;没有新价格 |
| 6 | PASS | 见「暂停契约」;等价检查 PASS,新选择器已登记放行清单 |
| 7 | FIXED | `pages/play` 回到 1925KB 以内,没有抬任何上限 |
| 8 | PASS | 轮询失败保留上一次状态;遮罩离线时也能点开;本机只存一个编号 |
| 9 | PASS / App 未运行 | 见「测试」 |

## 小结

六项里除「选项校验」本来就有之外都已复现并修好。队员不会再被领队的暂停锁住,一次通关最多一张折扣单。剩下要做的:在能编译的环境里编译并运行 App 测试。
