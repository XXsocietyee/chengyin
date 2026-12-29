# 上线前兼容与隐私核对 · 12 月 28 日

建议先核迁移，再上后端，再放小程序。混用期间只开放旧端也能完成的内容。新掷骰主题、新推理题、长活动说明和新格式创作不宜抢跑。旧端不会自己补齐新玩法，旧后端也不能替新端判题。没有核过的混用组合不能标为上线通过。

基线为 master `da162c5ea` 和 sync `40c585195`。本分支的补丁另列。[逐文件表](launch-backend-1228.md)覆盖后端 317 个运行文件，含 36 个控制器、51 个读写层文件。按旧、新两端实际源码比较，端到端混部、真机和线上表结构未实测。没有连正式库。表中“旧”指该 master，不能外推到更早的安装包。

## 接口对照

“旧端”列指旧小程序配新后端，“新端”列指新小程序配旧后端。字段写在所属对象下，不保证所有接口同时返回。新增接口的逐条路径和方法见逐文件表。字段名只表示协议结构。

|接口或对象|字段和行为变化|旧端|新端|
|---|---|---|---|
|公共错误响应、限流|保留 code、msg，按条件补 errorCode、message、requestId、fields、retryable，明确未执行才带 intentNotExecuted。错误文案脱敏|能读原错误码，按旧文案匹配的提示可能不同|缺“未执行”证明时，超时写操作仍需先查回执，不能因缺字段重发|
|登录与本人资料|登录内部使用 unionid 关联。POST /api/user/info 本人增加 pet，公开卡不加。POST /api/user/pet 只写本人|旧端可忽略 pet|缺字段按本机选择或默认伙伴。保存接口不可用时保留待同步状态，不保证跨设备同步|
|功能开关、宠物聊天|/api/config/features 补 petNpcChat、finishNextRoute、subscribeTpl.roamRecall。/api/ai/npc/pet-chat 支持表单和 JSON，回 ok、why 或 line、ai、left|旧端不主动发新请求|只认 petNpcChat 严格为真。缺开关不发聊天，不能把缺模板当成已订阅|
|票夹、报名和受邀席位|cmsTopic.diceOn，席位补 topicCompleted、clearState、diceOn、lookJson、topicProductType。报名投影隐藏 routeGraphJson，publishedRouteGraphJson 限作者|旧票能打开，不能依赖原始路线图或进入新掷骰流程|缺 diceOn 不演掷骰进场。旧端点不保证席位完成状态，不能据缺失推断通关|
|玩家取站 /api/play/nodes|diceRun.enabled、v、runStarted、playUntil、playUntilInGrace、totalTime、totalMileage、answerCost、puzzleScoreCap、diceAttempts、diceReview，章节按可见范围投影|普通局仍读原字段。开启掷骰的局需要新端，否则可能停在服务端要求的步骤|dice-run.js 只在 enabled 严格为真、非预览、非演示、非颂歌时开局。缺开关不发 run 写请求。不可让开局后续请求切到旧服务|
|/api/play/check/run/*|state 及 16 个写入口。sessionId、stateVersion、road、stat、start、suggest、mid、end、deeds、made、gifts、side、leg、answers、canTouch、hasClue、lostLines、lostItem 等。判定带 seq、openId，恢复带 ball|没有对应 UI，不能把旧端当作新局兼容端|整组旧服务不存在。混部期间勿开新局，已经开始的局需保持同版本服务，不能补造点数、通关或奖励|
|基础判定、回执与历史|answerWrong、canReveal、retryAfterSec、triesExhausted、wrongCount、wrongDeduction。受限回执 detailsHidden，超出 JS 精确整数范围的 id、*Id 转字符串。回看补 diceAttempts、diceReview、图片和说明|只用旧字段可读，强制 Number 转换有精度风险。受限内容不会还原|旧服务可能没有扣分细项、九宫格、回看状态。不能据空历史补发。订单及判定以服务器记录为准|
|高级玩法与题面|qa.maxTries、allowSkip、answerSource、closeHint、推理题投影，排序与连线新局开局顺序保存在服务端。silentOrder、diyName、musicCorner、slowTask 的原专用投影或处理退出|旧主题若仍绑定这四种旧段，不能保证可玩，发版前用主题配置排查存量。旧客户端不支持新题型|旧局沿用旧顺序。旧服务不支持的新玩法不能发布到旧服务。无本地判对兜底|
|提示与求助|/api/play/help 系列补 ladderVersion、answerGate、hintReady、direction。use 和 advanced/use 可传 confirmZeroScore|未传确认字段保留旧调用分支。仍可能遇到服务端新限制|缺梯级和门槛时只能依赖旧层级，不能把缺字段当作免费或默认确认|
|角色、沿途语音与叙事|章节 castOn、castIds，作者编辑 castConfig，corridorBeats 保留 aiVoice、once。配音支持 beatId。thought/sync 增 told、heard，新增 reactiveLine 和作者反应表|旧同步请求保留原分支。不能用旧编辑器往返保存新角色配置|无来源标记时不报合成，缺 once 走默认单次。旧投影可能丢掉明确的重复播放设置，新声线、新反应不可保证|
|主题创建、编辑、审核|cityCode、difficulty、journeyRules.diceRun、teamImposter，块含 storyPickup、item、at、replies。主题草稿允许缺票价，发布仍校验。还有作者通关与内容校验|未传城市不覆盖。先确认发布门槛，旧端无法表达新增块和新规则|旧校验器可能拒绝新块、未定价票或忽略新键。保留草稿，不要用混合版本反复覆盖同一份内容|
|活动发布与修改|/api/activity/publish、update 的 description 仍是原字段。媒体归属、复审比对更严，未放宽 owner 校验|原短说明路径相同，长说明需迁移|未迁移或旧后端写长文有风险。下面的容量保护仅在部署本补丁后生效|
|报告、勋章、结局与护照|PlayerRunReportVO 补 rating、shareGrid、endingGallery、nextRoute、book，勋章可有 source、topicId|原成绩仍读，旧端不展示新增内容|旧服务不能保证新护照、合辑、下一程。无回执不能显示已得勋章或发券|
|报价、礼物与退款|clientPlatform，iosBlocked、terms、refundableNow、refundPercentNow、refundDeadline，secondRouteOffer，套票 standaloneTotal、savingAmount、standalonePrice，礼品链接重发|未传平台仍应以服务端实际下单校验为准，旧端不展示新优惠|没有报价依据时不承诺折扣或退款，重发入口可能不可用，不重复买|
|组队和同行|PlayTeamMyVO 补 topicId、topicName、topicCover、leaderName、topicImgUrl、topicImgArr。相遇新增可选 social。新增 team/social 投票、领队状态|旧请求未传 social 走原分支|旧端点不支持投票，缺展示字段不等于退队。实测组队留给测试服|
|俱乐部、商家、圈子、客服|postMaxLength、requestId、joinMessage、joinable、postId、rejectReason、errorCode，媒体归属和公开范围收紧，客服接口加频控|旧端可能被新权限、限流、内容审核拒绝，不能按旧提示文案判断成功|旧服务不保证幂等或新拒因。重试写请求前先核结果，不能靠本机标成功|
|节日、日题、创作统计|新增 festival/calendar、overlay，retention/streak、daily-question、answer、grid，作者 funnel 和管理端报表|旧端不发新请求。sync 已有节日写入截止及 SEASON_ENDED，保留只读，本分支没改颂歌|旧后端可能 404，不能用样例填补，不把附属内容当作通关凭据|
|埋点、图片与运行环境|events/batch 增 clientNowAtSend 和 rejected 明细。图片代理路径由单段扩展为多段。时区、任务调度、通知、内容审核、模型和存储映射另见逐文件表|老单段路径仍能匹配，失败项的回执可忽略|旧图片代理未必识别多级路径。站图失败保留站名与操作。旧批量回执无逐项标记，不能据此重发业务动作|

## 四条迁移

|未执行项|现象及处理|复核依据和剩余风险|
|---|---|---|
|ums_member.pet|原来查本人资料时缺列会抛错。17c62430d 只识别 MySQL 1054、42S22 且报错字段为 pet。读返回空伙伴，写报未保存。其它 SQL 错误继续上抛|ApiUmsMemberPetTest 覆盖缺列、另一个列出错及迁移后下一次恢复。前端 pet-choice 的待同步选择保留。未连接 MySQL|
|cms_activity.description 扩到 8000|公开旧表为 500。e9b1642bd 对超过旧宽度的说明读取当前库列容量，超长或无容量则写前拒绝，不裁文字。修改在同步票务前拦截。短说明不加查询|活动页失败时仍保留输入，只有成功才清 dirty。两个 service 测试覆盖旧宽度拒绝和扩容后写全。假设目标旧表至少为 500，实际长度、字符集和元数据读权限待部署侧核。章节剧情另写 cms_topic_chapter，不是此列|
|user_permission 中 player 的 can_branch|这是已有列的授权值，未开时角色守卫与 CapabilityGuardImpl 拒绝分支能力，不自行放行，不影响已有局的进度记录|核过 user_permission 查询和作者 temp 页拦截。未查真实角色值及缓存。若缺的是整列，属另一种不兼容，不能按未授权处理|
|feature.flag.petNpcChat|缺行、空值或 false 均关闭。NpcFeatureFlags 只认 true 或 1，直调也检查。前端没拿到严格 true 不发请求|关闭问答不阻塞读故事。核过 ApiConfigController、ApiAiNpcController、chat.js 与 PetNpcChatFlagGateTest 源码，未新增开关行|

## 正式包与本机隐私

- 用 scripts/lib/package-graph 的 shipped 集合逐项扫代码、模板和资源路径。40c585195 合入本分支后共 4027 个文件、58 个静态主机名。未见测试域名、回环地址或测试服务器写死在请求里。release 从 utils/config.js 取正式地址，忽略外部环境配置。这里只核源码可达性，没有解包真实微信制品，也看不到发布时外部配置。
- 包内有 pages/play/dev/mock-play-data.js。只有 develop 且传 mock 参数才会进入。启动时非开发版清理 debug_user_view 和旧开发令牌。未发现正式版可直接开启的测试面板。模拟数据物理上仍随包，改入口属于正在并行修改的页面，未删。
- 包内有 sample-window.svg。普通玩法目录只给 demo 副本填样例，但 casebook、testimony、streetSeq 在实际选择时也会填入可编辑初值。已用 applyToConfig 对默认配置逐个执行，原 deduction-kits-r17 测试明确要求该行为。提交前应核作者是否替换默认内容。未删既有能力或改断言。
- cy_first_open 只接受 develop 或 trial 加布尔 true。release、未知环境和关开关时从票夹入口不记录。性能探针与 Skyline 原来只排除 release，未知环境有机会挂计时器。d77b04a5e 改为正面枚举两种环境。正式版仍可能包含诊断代码，和可启动是两回事。

|本地内容|退出登录、换账号、注销|验证|
|---|---|---|
|答题草稿 cy_story_resume:play_paused_run_v2:m…:q|按原账号和末尾 :q 精确清，保留其它账号、本局阅读位置和待确认请求。新会话代次让旧题延迟手势失效，切走再切回同一账号也不重写。正常同账号刷新不清|77313274e。真实点题后分别走 clearSession、applySnapshot、setUserID。设置页原有全量账号清理规则仍生效|
|站卡小图|丢弃 cy_station_crops_v1 及设备专用 cy-station-v1 目录内符合命名的 PNG，包括已丢索引的文件。不碰其它文件，不依赖清索引顺序。缓存可重建，换号也会清这台设备的其它站图缓存|b04c8ff41。实调缓存写入、读回和退出流程，文件系统用内存替身。临时文件由微信回收，页面引用由 _flyFree 释放。文件系统拒绝时仅尽力清理，真机还需查残留|
|进场计时和诊断|删除 cy_first_open、sky-diag，停止 _firstClock，断开性能观察器并删除 globalData.firstOpen。旧观察器迟到不再写。正常超时为两分钟，不上传首进明细|从实际 first-open.start 建观察器后模拟三条路径，旧记录不会续写。独立 client_perf 仍是原开发与体验版统计，不是首进记录|

设置页退出先清本机私有存储再 clearSession。注销进入待注销状态时 deregister-flow 调 clearSession，未收到确认不能提前清。直接换号在新身份写入成功后清旧缓存，身份落盘失败仍走原回滚。以上检查未改登录授权、角色配置或生产数据。

## 本轮检查记录

在合入 sync 的 7ae0cd60d 上，用 node --test --test-concurrency=1 串行复跑相关的 161 个文件，2653 项全过，跳过 0 项。并行检查中普通宠物顺序和故事入口换账号曾分别超时，单跑及最终串行复跑均通过，未改原断言或超时。逐文件表的路径集合与 master 到 sync 的 src/main 差异相符。Java 只做了源码和映射核对，未编译。未派全量。

## 上线前仍需验证

1. 在允许的后端环境编译并执行 ApiUmsMemberPetTest、ActivityPublishReviewModeServiceTest、ActivityEditResubmitServiceTest。既有 CorridorBeatRulesTest、PlayCompletedHistoryQueryTest、QuestionOpeningOrderTest 和开关合同也未在本环境运行。
2. 用测试库分别模拟四项未迁移和迁移后。核本人资料、长文失败后原稿、票务与旧局进度，确认迁移后重试能成功。混部阶段避免启用新玩法，尤其避免新局由旧服务接手。
3. 真机核开发、体验和正式包的入口计时，账号 A 作答一半、看过站图再退出，换 B 和注销后查草稿与文件，最后重登 A 查本局进度。旧端应走一局普通主题，新端还应在旧后端验证普通主题、保存失败提示和开关缺省。
