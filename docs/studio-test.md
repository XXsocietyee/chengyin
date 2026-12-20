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
