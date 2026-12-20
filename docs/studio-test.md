# 城瘾工作室 TEST 接口

本组端点仅处理创作者本人版本与队伍排练。部署默认关闭。受控 TEST 实例需同时启用 studio-test profile 和 chengyin.studio.preview-enabled=true。启用 prod 或 production 时拒绝加载。不得复用正式服务、正式凭据或线上数据。采用现有 App 会员身份、访问频率限制和 AjaxResult。不要在日志或截图中收集令牌、原文和个人信息。

## 文件

UTF-8，单文件最大 512 KiB。POST 剧本使用 application/vnd.chein.studio+json。format 为 chein.studio/1。story 包含 title、style 和 scenes。style 为 paper、cyber、stardust 或 survival。每个场景有九个文本字段。

| 字段 | 意义 |
| --- | --- |
| id | 作品内唯一的 UUID |
| game | quiz、find、order、partners、fork、scratch、shake 或 field |
| prompt、payoff、hint | 题面、反馈与可选提示 |
| items | 选项逐行填写。选择类首项为正确答案，排序按正确顺序，分支两行。field 使用许可的互动类型 |
| route | both 共同体验，first 和 second 分别是一次分支后的两条路线 |
| clueA、clueB | 双人私有线索，导演的两份候选线索，或地点名和包含答案行的档案 |

档案至少一行正文，最后一行使用“答案：候选一|候选二”。客户端显示地点与档案，不显示答案行。find 只保留目标单张，其余成对。剧情不下发脚本。输入不包含权限、计分、角色声明或通关记录。

## 路由

全部以下列相对路径拼接 /api/studio。除 answer 之外的参数走 query。保留原始 UUID，超时后使用相同操作号和原始请求重试。

| 方法 | 路由 | 输入与约束 |
| --- | --- | --- |
| POST | preview | 剧本文档。返回 playable、issues、paths、suggestions。建议不影响可玩性，不是玩家评分 |
| POST | vault/open | 登录会员本人首次打开建立临时保管区，返回 vaultId、到期毫秒与目录 |
| POST | vault/save | vaultId、projectId、expectedRevision、requestId 及剧本文档。新作 revision 从 0 开始 |
| GET | vault/read | vaultId、projectId、version。正文含答案，仅本人读取 |
| POST | vault/restore | 与 save 相同的查询参数，另加 version，无正文。只改变当前指针并提高 revision |
| POST | vault/delete | 与 save 相同的查询参数，无正文。清除版本、标题及旧回执中的正文信息 |
| POST | channel/start | 队长提交 teamId、requestId 与完整剧本。锁定本局内容和参与名单 |
| GET | channel/state | teamId。每次重新校验访问，按本人角色返回场景和共享进度 |
| POST | channel/answer | application/json 对象含 teamId、roomId、revision、requestId、answer。回答正确后读回新状态，合作关先等另一角色 |

本人临时保管区 24 小时，单会员 3 个活动项目，每个 6 版，合计 1 MiB。一般写入有 3 秒冷却。队伍试局保留两小时，系列内重开不会延长到期时间。Redis 比较旧值并保留剩余 TTL。过期后重新打开，禁止把旧请求直接套用到新保管区或新房间。

## 验证边界

测试范围包括逐场预检、跨账号拒绝、TEST 开关、双分支、重复提交、有效成员、线索隔离、版本冲突和 Redis 原子写。选定后端 CI 使用一次性 Redis，IT 同时验证双连接并发与过期。真实 Redis 集成测试中的队伍与成员为受控测试替身。它不能替代经过真实登录、数据库、授权链、频道成员变动的 HTTP 验收。

上线前需在单独 TEST 环境使用队长、队友和局外人重做登录、建队、提交、切换账号、退队、重连、内容更新、过期和删除。以接口返回的真实编号和服务端独立读回为证。设备互动的完成信号只适合排练，不能换取积分、门票、签名发行包或正式进度。

## 2026-12-20 受邀试局扩展（候选源码，尚未构建）

仅用隔离 TEST 库。新建库按 ci/migration-dependencies.json 排序，先有 migration_studio_submission.sql，再建 migration_studio_submission_default.sql、migration_studio_site_binding.sql 与 migration_studio_release_stage.sql。migration_studio_retest.sql、migration_studio_signal_report.sql 分别维护节点复测和信号举报。不要向生产应用迁移。前一批 HTTP 证据不覆盖这些表。

以下会员路由仍相对 /api/studio。只接受现有会话身份，拒绝客户端指定作者。除预检外，新增写入使用 JSON，重试保留原请求及幂等号，冲突后重新读取，禁止把旧请求放进新局。作者稿含答案，审核原文不可进日志或公开缓存。

| 目的 | 路由 | 约束 |
| --- | --- | --- |
| 检查能力 | POST preview | 新增 requiredGames，每个键带版本、输入、判定、设备、替代方式、频道最低人数。16 项内置适配，未将历史原生玩法全部开放给作者 |
| 冻结送审 | POST submissions/submit，GET submissions/status，POST submissions/withdraw | 仅从本人 vaultId、projectId、version 读取，按原始 UTF-8 计算摘要。仅待审可撤回，审核记录独立于临时库 |
| 送审历史 | GET submissions/history，GET submissions/compare | beforeId 倒序分页。比较两个本人 submissionId，参数 referenceId 和 candidateId，返回结构差异场号，不返回正文 |
| 发布与下架 | GET releases/mine，GET releases/info，POST releases/listing | 按本人已核准版本查询。变更提交 submissionId、expectedRevision、listed。审核通过默认不发布 |
| 版本回退 | GET 和 POST releases/default | 读取用 submissionId，切换增加 expectedRevision、requestId、reason。同作者、同云稿世代、同项目内的已上架版本才可选，保留每次切换的操作者和理由 |
| 邀请 | POST releases/launch，POST releases/launch-default | 分别收 submissionId 或 inviteId，另带 teamId、requestId。队长经现有频道授权开局，已开的房间保留具体版本。默认版本下架不会偷偷回落到另一版 |
| 场次统计 | GET releases/journey | 本人 submissionId，按匿名房间和实际场序归并，进入与通过分别计数。合作第一人作答不算全队已过。未被选中的分支没有记录 |
| 站点 | GET sites/landmarks，GET sites/status，POST sites/bind | 已审版本真实场号。作者选择 archiveOnly 或 candidate。已核验后可用 closures 追加闭场日期。按北京时间处理跨夜和闭场。目录变化、过期、未核验均退回档案 |
| 互动 | POST channel/signal，POST channel/mute | 仅同局有效席位。静音使用独立 expectedRevision，交流不推进谜题。感谢星无财产价值 |
| 举报 | GET 和 POST channel/report | teamId、roomId、signalId 限本人收到的信号。写入还需 requestId 和 SPAM、HARASSMENT、INAPPROPRIATE 三选一。只记处理结果，不修改 IM 禁言、身份或钱包 |
| 主题数据 | GET publisher/topics，GET publisher/metrics | 既有 CMS 本人发布主题，按 topicId 跨版本统计。与工作室版本统计分开 |
| 复测 | GET retest/plan，POST retest/save | 既有发布主题和有效节点，topicId、nodeId，写入再带 expectedRevision、requestId、observation、change、targetVersion、criterion。只记录汇总，不写入原始聊天或个人信息 |

审核端走 /business/studio 下的 submission-review、site-binding、signal-review。三个队列都用 GET queue。版本和站点用 GET detail 读取原始待审资料。版本和举报用 POST decide，站点用 POST review。沿用已有后台审核权限，不能让 App 会员代审。审核、核验与分发是三个步骤。

## 受控场景签名

TEST 实例可设置 chengyin.studio.signing-key-file，指向该环境单独保管的 Ed25519 PKCS#8 DER 文件。App 的 DEBUG 测试进程独立注入 STUDIO_TEST_SIGNING_PUBLIC_KEY（原始 32 字节公钥的 Base64）。两端配置均不写仓库。启用时先结束旧的未签名演练或另开隔离队伍。只配置一端会被 App 拒绝。两端都未配置时仅保留标明未签名的排练。

仅已审邀请局按当前局号、修订号、版本和场次编译。签名信封覆盖 theme.json 和 release.txt 的摘要，QuestRuntime 对照当前题面和上一场反馈。选项、个人线索、地点实时可用性和裁定仍由已认证频道控制，签名不证明这些值、真实到访或真实完成。不得以 TEST 送审自增编号查正式 CMS。Redis 房间变更与 MySQL 指标非同一原子事务，重试原请求可按锁版路径补记，异常中断后的独立对账仍须验证。
