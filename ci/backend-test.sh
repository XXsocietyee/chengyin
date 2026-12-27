#!/usr/bin/env bash
# 后端门:编译 + 单元测试。CI(云效 Flow)与本地共用。
# 用法:bash ci/backend-test.sh   (从任何目录执行皆可,脚本自己回到仓库根;CI 环境有网,自动拉依赖)
set -euo pipefail

cd "$(git rev-parse --show-toplevel)" || exit 1   # 路径均为仓库根相对,见 ci/test_cwd_independence.sh

python3 -m unittest ci/test_role_permission_contract.py
GATE_SELFTEST=1 GATE="$PWD/ci/assert_it_ran.py" python3 -m unittest ci/test_assert_it_ran.py

# 官方公开根证书/负例按 SHA 固定下载到临时目录，不入库；缺失必须失败，不能让 SDK 负例静默 skip。
APPLE_IAP_INPUTS="$(mktemp -d)"
trap 'rm -rf "$APPLE_IAP_INPUTS"' EXIT
while read -r expected name url; do
  curl --fail --silent --show-error --location --retry 3 --retry-all-errors "$url" -o "$APPLE_IAP_INPUTS/$name"
  printf '%s  %s\n' "$expected" "$APPLE_IAP_INPUTS/$name" | sha256sum --check --status
done <<'APPLE_INPUTS'
63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179 AppleRootCA-G3.cer https://www.apple.com/certificateauthority/AppleRootCA-G3.cer
53090b903cdcd661a100ebfd41617103352ede6b3bcf91a34346ccdcc925c6d8 xcode-signed-transaction https://raw.githubusercontent.com/apple/app-store-server-library-java/v5.2.0/src/test/resources/xcode/xcode-signed-transaction
e1fc5e5795383a5d672a3f355b86407c95a0eb01eb35397dee7e6d76270ef579 testNotification https://raw.githubusercontent.com/apple/app-store-server-library-java/v5.2.0/src/test/resources/mock_signed_data/testNotification
APPLE_INPUTS
export APPLE_IAP_TEST_ROOT="$APPLE_IAP_INPUTS/AppleRootCA-G3.cer"
export APPLE_IAP_TEST_FIXTURE_DIR="$APPLE_IAP_INPUTS"

# 全量编译 + 跑测试。首次接入若命中历史遗留失败用例,
# 先在此收敛或用 -pl 缩到改动模块,再逐步扩全。
if [[ -n "${CI_BACKEND_MODULES:-}" ]]; then
  [[ "$CI_BACKEND_MODULES" =~ ^chengyinhub-(common|system|framework|quartz|generator|admin)(,chengyinhub-(common|system|framework|quartz|generator|admin))*$ ]] || exit 1
  mvn -B -pl "$CI_BACKEND_MODULES" -am clean test
  exit 0
fi
mvn -B clean test

# ---- 真库集成测试(*IT):必须点名跑 ----
# ★ 为什么要单独一段:类名以 IT 结尾,而本仓**没有任何 pom 配 surefire/failsafe**,
#   Maven 默认 include 只收 *Test/*Tests/Test*/*TestCase ⇒ 上面那句 `mvn test` 一个都不会跑。
#   2026-08-14 实测:这批里 9 套从来没被执行过,而其中 6 条真跑起来是**红**的
#   (库 schema 漂了、服务长出新依赖没注入),假绿掩盖了多久无从考证。
#   它们内部原本还有 assumeTrue(false):库连不上就整套 skip,而 skip 算绿 —— 已一并改成硬失败。
#
# ★ 2026-08-19 起这批改成**一类一库**:每个类连 chengyin_mybatis_<suite>,由 MybatisItDatabase
#   在本 JVM 首次取用时 DROP+CREATE(不是 IF NOT EXISTS —— 那等于把上次崩掉的现场当成合法初始态)。
#   建库要的权限 ituser 没有(service 只把 chengyin_mybatis_it 授给它)⇒ 默认走 root,
#   密码由 .github/workflows/ci.yml 的 backend 步注入(本机 root 空口令,service 是 root/root)。
# 这几套连的是 CI 的 backend job 用 services 起的那个空 MySQL8,
# 各自建表或加载 test/resources/it-schema 里【生产导出的真实 DDL】,跑完即弃。
# ⚠️ 不在此清单里的三套 Explore*RealDbIT 连的是 chengyin_explore_it,
#   由自托管的 ci/funds-mysql-it-gate.sh 负责;CoopServiceRealDbIT 已烂透,见其类注释。
MYBATIS_ITS=(
  # 一起玩的队伍:抢最后一席、同一人同时进两队、同 requestId 重试建队、退出后旧码、到期、队长退出、开关关 ——
  #   真 InnoDB 行锁(先锁本人再锁队伍,READ_COMMITTED)+ 真迁移连跑两遍。
  PlayCrewMySqlIT
  AuthorWriteReceiptMySqlIT
  SelfHostActivityDescriptionMySqlIT
  WechatMemberRegistrationMySqlIT
  # 2026-12-22 账号关联:「空账号」逐类数据判定、并发绑号/合并、事务回滚与审计脱敏,真表结构 + 真行锁才验得动。
  AccountLinkMySqlIT
  # 合成账号/内容：真实HTTP角色幂等与撤权、公开节点计数一致性及分页SQL预算。
  ClubRoleHttpMySqlIT
  PublicTopicStationCountMySqlIT
  PublicMemberFriendCountMySqlIT
  CommunityActivityReferenceMySqlIT
  CommunityMediaEditMySqlIT
  # 广场每分钟维护轮次：一行失败不得让通知、搜索、处置、删除编排一起回滚。
  CommunityMaintenanceRoundMySqlIT
  LegacyReplyCountMySqlIT
  AppMediaAssetMySqlIT
  # 2026-08-19:类间隔离契约本身也点名跑 —— 它有三条负控(共用必撞 / 真查 information_schema /
  # ★A 的遗留数据不许喂饱 B 的 fail-closed 前置)。不点名 = 没人看着隔离,那这批又会慢慢滑回共用。
  MybatisItSchemaIsolationIT
  ClubLeaderboardContributionMyBatisIT
  ComplaintPickerOwnerType3RealDbIT
  CoopMapperMyBatisIT
  CoopInviteOriginalRequestMySqlIT
  ClubPostLikeAuthorizationMySqlIT
  MemberPrivacyMyBatisIT
  MerchantGeoSortMyBatisIT
  NpcChatRetentionMyBatisIT
  NpcChatUserDataMyBatisIT
  NpcGeneratedAudioMySqlIT
  # 2026-10-20:当前NPC资格的过期/续期与真实账单DDL、幂等、事务回滚必须在MySQL执行。
  NpcCurrentRegistrationMySqlIT
  WxBillIngestionPersistenceTest
  NpcGovernanceMapperMyBatisIT
  # 2026-09-15 CR-927 节点NPC:npc_profile scope_type=4 的读闸(未审/停用不下发)、
  #   一节点一条的 uk_active_scope 唯一键、以及三条写语句的 scope 隔离 —— 全要真库才验得动。
  NodeNpcMapperMyBatisIT
  PendingRecruitTerminationMyBatisIT
  RoamExploreDayCandidateMyBatisIT
  # 2026-09-17 C-13/C-17:漫游地图图层的 found 按账号投影(roam_poi_found + roam_poi_reward_log)、
  #   待审/驳回投放不进玩家图层、玩家侧按 id 查询与后台全量查询不许混用。删任一条闸即红。
  RoamPoiPlayerVisibilityMyBatisIT
  TopicEditionReopenBlocksColumnMyBatisIT
  ShopDayMerchantDataBoundaryMyBatisIT
  TopicInsertColumnCoverageMyBatisIT
  CircleThemeSeedMySqlIT
  TemplatePreferenceJsonMySqlIT
  TemplateMarketLifecycleMySqlIT
  TemplateD89D90MigrationsMySqlIT
  WorkshopPurchaseMyBatisIT
  WorkshopAppleIapMyBatisIT
  TemplateAdoptionReceiptMyBatisIT
  TemplateAdoptionRoundTripMySqlIT
  AdvancedGameRuntimeMySqlIT
  ThemeRuntimeMySqlIT
  GenericRouteRuntimeMySqlIT
  GameSessionIndependentRevisionMySqlIT
  # 2026-10-19 SC-SCAN-LEGAL / SC-CITY-END:商家核验只完成本站且玩家投影/订单/接待记录一致;
  #   FINISH 后复盘=结果行、订单/库存/权益/奖励=实际履约、二次 FINISH 不改任何行。真库真 mapper 才验得动。
  GameSessionScanLegalMySqlIT
  GameSessionCityEndMySqlIT
  # 2026-10-22 发布验收 P1(导演台/商家城市节点/玩家城市局):准备→商家就绪→名单→开局、并发准备、
  #   全员/定向广播与存活范围、同 requestId 只补发失败投递、单站暂停/恢复与玩家读回、队伍/账号隔离。
  CityDirectorConsoleMySqlIT
  HangoutAuditLockMyBatisIT
  ImSendIdempotencyMybatisIntegrationTest
  # 2026-12-19 业主 #46/#47:私信消息请求端到端(真 ImServiceImpl→闸事务链)、关系 SQL、编辑/撤回窗口按库时钟、
  #   慢速模式剩余秒、群内搜索转义与可见性、置顶唯一键、群管理员 SQL。不点名 = 没人跑这些真库边界。
  ImDmGateGroupExtrasMyBatisIT
  # R9-02 迟到下注竞态:两个真事务交错(结算等锁定读、锁定读拒已结算),Mock 单测测不到
  PredictLateBetRaceMySqlIT
  # 结算事务兜底:结算中途中断必须整轮回滚(走 @Transactional 真代理),负控=去掉事务边界留孤儿注
  PredictSettleAtomicityMySqlIT
  # 2026-09-15 F15 联系号码接口:归属/负责/同意/日限与审计在真库上的边界(越权拒、撤回同意拒、
  # 俱乐部带团拒、昨日不占今日额度、第 51 次拒且不写审计)。不点名 = 没人看着这条链。
  MerchantCrmContactRevealMySqlIT
  # 2026-11-04 ROUND10 f4 3a:自由探索买家进商家名册 —— 主题方与审核通过的参与商家可见、待审/外店零行;
  #   参与商家不经通用名册拿号码(单店另有授权)。
  MerchantCrmFreeExploreRosterMySqlIT
  # 2026-09-15 R9-41 假绿修复后登记:待审/驳回/下线的 *在线* 投放(status=1)只有
  # RoamMapper.xml 的 cityNodeContentApproved 能挡,删闸即红。不点名 = CI 永远跑不到这条边界。
  CityNodePendingVisibilityMySqlIT
  CityNodeCompletionIdempotencyMySqlIT
  # MySQL leader session, failover fence, strict Druid wall and transactional duplicate definitions.
  SchedulerSessionLockMySqlIT
  # 2026-10-22 发布验收 P1 俱乐部:入会通过/驳回、封禁/解封、举报工单在真库上的归属与幂等(真服务+真 mapper)。
  ClubJoinGovernanceMySqlIT
  # 2026-10-22 发布验收 P1 商家自由探索:节点编辑只改本行且审核痕迹真重置、非法提交零写入、
  #   入驻服务端定字段+唯一键挡重复、撤回只动自己的供给、邀约收发两侧条款一致。
  FreeExploreNodeSupplyMySqlIT
  ClubGatherArrivalMySqlIT
  ClubAttendanceTimeMappingMyBatisIT
  # 2026-12-22 #426 评审:同一人并发到场签到两真事务交错(READ_COMMITTED 两次都成功、一行、一枚勋章;
  #   REPEATABLE READ 负控撞键抛出),领队勋章计数的真执行计划不再全表扫 club_lead_checkin。
  ClubMeetupCheckinConcurrencyMySqlIT
  # 2026-10-22 W3 #334 F7:领队改集合时间/地点=单条「未售出才生效」条件 UPDATE;在途下单/修改在先两种交错都要真库。
  ClubLeadOpsSoldLockMySqlIT
  VerificationRiskQueueMySqlIT
  AccountDeregistrationRaceMySqlIT
  # Apple 令牌撤销 × 账号关联:普通注销撤销;合并后存活账号仍持有同一 Apple id 不撤销;存活账号再注销只撤销一次。
  AppleTokenRevocationMySqlIT
  # r17:队友注销后,剧情徽章不再写回已注销账号(真注销语句 + 真队伍名单查询 + 真 player_badge 唯一键)。
  StoryBadgeDeregisteredTeammateMySqlIT
  # 只用 Apple 登录的账号在 App 内注销:precheck 回 APPLE/WECHAT_APP;证明被拒时库里零变化;通过后 7 天冷静期与丢包重放;nonce 一次性。
  DeregistrationAppleProofMySqlIT
  # R12-E2E 旅程全链路:建局→到店→问问题→判错→检定→推进→阶段结算→结局全走真库真 mapper;
  #   并发 settle 幂等另有一条负控(测试内临时摘掉动作/回执两把唯一键,断言并发重放消失后再还原)。
  JourneyFullFlowMySqlIT
  # Lane W10b:资料版本号递增 / 头像回执读 inbox / 分享版本 CAS 列与按令牌撤销,真迁移跑两遍证幂等。
  LaneW10bReadbackMySqlIT
  # be-platform L09:MetricKit 诊断表的 payload_sha256 幂等、UTC 墙钟落库、MEDIUMTEXT 大包与留存分批删除。
  AppDiagnosticReportMapperMySqlIT
  # 1222 content-en:i18n 补列迁移三种起点各跑两遍 + 真 mapper 读出建议路线/站点英文(旧名 cms_preset_* 会红)。
  ContentI18nPresetTablesMigrationMySqlIT
  # 2026-10-22 AC1 发布验收 P0 链(docs/delivery/release-closeout-20261022/acceptance-p0-backend.md):
  #   核销(扫码/团码/撤销/双店员竞态)、跨账号、城市跑恢复竞态与冻结、自由探索供给闸、注销清理范围。
  P0RedemptionChainMySqlIT
  P0CrossAccountMySqlIT
  P0CityRunChainMySqlIT
  P0FreeExploreSupplyGateMySqlIT
  P0DeregistrationMySqlIT
  # 2026-12-22 注销足迹清理:真实 DDL 上逐表核对删除/匿名化、队友成绩不变、可重跑,并核对存量清理脚本默认只读且与在线清理一致。
  AccountFootprintErasureMySqlIT
  # 2026-12-22 会员照片文件删除(注销、已删广场帖):真实 DDL 上逐来源排队、归属证明、在用则保留、两进程抢占、广场任务只排队不删、存量脚本排队与在线一致。
  AccountMediaErasureMySqlIT
  # P0-23 需补供给恢复:必选章退出停售 → 批准补位并生效 → 仅主办显式恢复;未补/过期/越权/重放均不恢复。
  P0FreeExploreSupplyRecoveryMySqlIT
  # 2026-10-22 发布验收 P1 玩家念头(领取/步数基线/达成加运气上限仅一次)与隐私(按用途撤回、到访头像窗口、
  #   导出不跨账号且外人游标被拒、注销申请幂等与仅本人可撤)。
  JourneyThoughtProgressMySqlIT
  PrivacyVisibilityExportMySqlIT
  # 2026-12-22 使用数据开关:关掉的会员一条不落 biz_event_log 且照常确认、重新打开前的旧事件不收、开关表读不到整批丢弃。
  AnalyticsOptOutMySqlIT
  # Lane DL1:赏金 NESTED savepoint 内真 1213 死锁必须抛给外层 @DeadlockRetry 整笔重试;两笔并发核销赏金只入账一次。
  MerchantReferralBountyDeadlockRetryMySqlIT
  # 2026-12-22 r17:两个玩家同时免费报名,补站点记录时真 1213 死锁;外层 @DeadlockRetry 整笔重试后两单都成功,各一条站点记录。
  FreeSignupDeadlockRetryMySqlIT
  # 2026-10-22 F2 RPG P0:属性定义老注册 upsert 保留扩展列、改 label 不改键名;角色卡台账只随更新的来源前移。
  ThemeCharacterMapperMyBatisIT
  # 2026-10-28 文档二 L8:属性标记迁移(老自定义整数值登记为属性)可重跑、开局设置整行覆盖、我的申诉并表与有效封禁。
  Doc2L8MapperMyBatisIT
  # 2026-10-22 DOC2 F3 Phase 1:套票账本迁移可重跑 + 形状负控、Phase 1 不动 settlement_claim(7 列唯一键原样)、
  #   A/B 同买一套票余额互不影响、快照冻结、同单位唯一在约、月度豁免唯一 —— 真 DDL + 真 mapper 才验得动。
  FreeExploreBundleLedgerMySqlIT
  # 2026-10-23 DOC2 FXE(O-07/F3 Phase 2 只设计):只钉 master 资金链现状 —— claim 先于自营闸、应付表写不进非核销事件、
  #   撤销后 claim 仍 ACTIVE、退款不触达应付、负额批次卡死不结转、倒扣改冻结额;并逐条在真 DDL 上执行只读对账 SQL。
  FundsChainO07PinMySqlIT
  # 2026-10-22 O-14 city_code 回填(RV3 B-519-1):南京西路(上海)/北京路(广州)反例、人工值不覆盖、重跑零变更、
  #   修正重跑只改本回填写过的行、只读预览与真实执行逐行一致 —— 真迁移 + 真 MySQL 才验得动。
  O14CityCodeBackfillMySqlIT
  # DOC2 O5c-(a):统一留痕只读投影(五张留痕表分查 + 合并)。
  AuditTrailProjectionMySqlIT
  # 2026-10-23 DOC2 O-06 part 1 券库存守恒:N 个并发领取打在库存 K 上恰好 K 个成功(按 id 发券 / 按来源发券且重放不占库存 /
  #   后台补录),负控=旧的无条件 +1 在同样并发下真超发。行锁串行化只有真 InnoDB 验得动。
  CouponStockConservationMySqlIT
  # BE-14 多作用域榜单:score=完成节点数、有效报名/全额退款撤销、run 重放、城市 adcode 归因、
  #   俱乐部只含在册成员;全部落在真 MySQL 方言上(ONLY_FULL_GROUP_BY / 派生表聚合 / 保留字),
  #   H2 MySQL 模式挡不住这几类差异。不点名 = CI 永远跑不到这条口径。
  ScopedLeaderboardMySqlIT
  # DOC2 FXA(#478-3):主题通关奖封顶判据读真 game_runtime_session JSON 快照 —— 任一已完成站自报/兜底 ⇒ 封顶,
  #   别人的局、别的场次不算,视觉复核改判 PASS 后解除。
  ThemeCompletionRewardCapMySqlIT
  FreeSelfPlayCreateRealDbIT
  # Lane BF4(W48R SHOULD-FIX 1):同意记录 requestId 去重 —— 并发同号重放只落一行、不一致重放 409、
  #   RR 旧快照下必须当前读到原记录。类上门控 CHENGYIN_CONSENT_IDEMPOTENCY_MYSQL_IT=1,下面 mvn 行显式打开。
  ConsentRecordIdempotencyMySqlIT
  # 2026-12-22 隐私政策/用户协议按客户端展示版本:交付配置下小程序原调用不变、两端各自版本互不重问、
  #   一端撤回两端生效、未知版本拒绝且零写入、漫游门禁随 accepted-versions、并发同基线只成一条。
  ConsentVersionPerClientMySqlIT
  # 2026-12-22 backend-1222 U3 美国自玩路线:建题→选国家→专业版发布→立项审(同事务提开售审)→开售审→SELLING,
  #   通行证会员 0 元单立即完成、能开局读全章、恰一条领取;无通行证被拒不留半单;无自有俱乐部 / 站点出国 / 日期 的拒绝点。
  UsRoutePassSaleMySqlIT
  # 2026-12-22 #506 美国路线发布:未选国家报 NODE_COUNTRY_REQUIRED → 选 US → 专业版发布快照 → 公开列表 → 首站围栏;坐标原文逐字节不变。
  UsRoutePublicationMySqlIT
  # 12-22 聊天图片第二通道:通过/违规/无结论在真库上的消息行、未读、预览、inbox 与同 clientMessageId 重试。
  ImChatImageFallbackMysqlIntegrationTest
  # 12-22 发帖图片先审后发(#490):无小程序 openid 的会员,真库上的审核单、发布状态与同图同版本不重审。
  PostPhotoFallbackMySqlIT
  # 12-22 俱乐部活动时区:迁移只加一列且可重复;不传时区的行逐字同今天;洛杉矶系列跨夏令时落库仍是同一时刻的中国时间;
  #   「这场活动的时区」(活动列→系列)与月历的洛杉矶月界走真 SQL。
  ClubEventTimezoneMySqlIT
  # 12-26 俱乐部徽章原操作结果(backend-1226 B12):带头创建/颁发与凭证同事务、回读关号(NOT_APPLIED)、
  #   两连接上回读等写事务的唯一键锁、写回滚后关号、关号在先写零徽章;不带头原接口不变、表缺失照常。
  ClubBadgeOriginalReceiptMySqlIT
  # BE-13 交付元数据:真 mapper XML 读 cms_topic_template_meta / 章节投入 / topic_sale_snapshot,
  #   并证明商家节点数据层可见性闸仍把未审节点挡在公开交付摘要之外。不点名 = CI 永远跑不到这条边界。
  TopicDeliveryMetadataMySqlIT
)
IFS=, ; IT_LIST="${MYBATIS_ITS[*]}" ; unset IFS
# ⚠️ 必须带 -am:上面那句 `mvn clean test` 不 install 兄弟模块,
#   只写 -pl chengyinhub-admin 会去远程仓库找 chengyinhub-framework:3.9.0 而找不到
#   (2026-08-14 实测 CI 红;本地不红只因为本地仓库里躺着先前 install 的产物 —— 典型的
#   「我这儿能跑」)。
# ⚠️ 带了 -am 就必须 -DfailIfNoTests=false:上游模块没有匹配 -Dtest 的用例,
#   true 会让它们直接以「No tests to run」失败。
#   surefire 3.x 还要 -Dsurefire.failIfNoSpecifiedTests=false(与 -DfailIfNoTests 是两个开关,
#   少一个上游模块照样以「No tests matching pattern」失败)。
#   「到底跑没跑」的保证**不靠这两个开关**,靠下面 assert_it_ran.py 的回读。
CHENGYIN_MYBATIS_IT=1 CHENGYIN_IM_SEND_MYSQL_IT=1 CHENGYIN_FUNDS_MYSQL_IT=1 CHENGYIN_CONSENT_IDEMPOTENCY_MYSQL_IT=1 CHENGYIN_SELFCREATE_IT_MYSQL=1 \
  mvn -B -pl chengyinhub-admin -am test -DfailIfNoTests=false \
  -Dsurefire.failIfNoSpecifiedTests=false -Dchengyin.npc.expiry.mysql.it=true -Dtest="$IT_LIST"

# 回读观测:surefire 绿不够。skipped != 0 说明又有人把「连不上就跳过」放回来了,
# 那等于这段白跑 —— 必须红。(回执 ≠ 观测)
python3 ci/assert_it_ran.py chengyinhub-admin/target/surefire-reports "${MYBATIS_ITS[@]}"
