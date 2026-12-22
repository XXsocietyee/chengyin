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

## chein.studio/3 展示字段

format 为 chein.studio/3 时，规则与 chein.studio/2 完全相同（同样的九个文本字段、同样的 echo 规则），另外每个场景可以带下列六个**可选**展示字段。/3 不要求 echo。/3 不带任何展示字段时，路径、视图和结果与 /2 一致。chein.studio/1 和 /2 照旧：出现任何展示字段都会以 SCHEMA 退回。AI 作者模板（preview/schema）仍只生成 /1 和 /2。

展示字段只用于显示，不会开启、通过或阻挡任何场景。

### 一个完整场景

```json
{
  "format": "chein.studio/3",
  "story": {
    "title": "雾港来信",
    "style": "paper",
    "scenes": [
      {
        "id": "2f1c7a52-6d0b-4c1e-9a43-1b9e5d0c7a11",
        "game": "quiz",
        "prompt": "第一章\n“灯塔还亮着吗？”守塔人问。",
        "items": "亮着\n熄了",
        "payoff": "灯亮了，信纸背面写着：明早出发。",
        "route": "both",
        "hint": "看塔顶。",
        "clueA": "",
        "clueB": "",
        "chapter": { "number": 1, "title": "启程" },
        "place": { "name": "示例码头", "latitude": 30.25, "longitude": 120.5, "radius": 60 },
        "styles": [
          { "in": "prompt", "from": 0, "length": 3, "style": "heading" },
          { "in": "prompt", "from": 4, "length": 11, "style": "bold" },
          { "in": "payoff", "from": 4, "length": 12, "style": "letter" }
        ],
        "lines": [
          { "in": "prompt", "from": 4, "length": 10, "speaker": "守塔人" }
        ],
        "pictures": [],
        "clues": [
          { "in": "prompt", "title": "旧船票", "body": "票根上印着三号码头。" },
          { "in": "payoff", "title": "信纸", "body": "明早出发。" }
        ]
      }
    ]
  }
}
```

### 字段与上限

“字”指 Unicode 标量（code point）。一个 emoji 是 1 字；“e”加组合音标是 2 字。

| 字段 | 形状 | 规则 |
| --- | --- | --- |
| chapter | `{number, title}` | number 为 1–128 的 JSON 整数；title 一行，≤96 字。同一 number 在整部作品里只能对应同一个 title，第二个不同标题所在的场景被退回 |
| place | `{name, latitude, longitude, radius}` | name 一行，≤64 字；latitude/longitude 为 GCJ-02 数字，须在 GCJ-02 定义范围内（纬度 0.8293–55.8271，经度 72.004–137.8347）；radius 为 20–200 的整数米。只用于地图和距离文字 |
| styles | 数组，≤64 项 `{in, from, length, style}` | in 为 `prompt` 或 `payoff`；from ≥0、length ≥1 的整数，`from+length` 不超过该段文字的字数。style 为段落样式 `title`、`heading`、`narration`、`letter`，或行内样式 `bold`、`italic`、`underline`、`strike`。同一段文字里两个段落样式不能重叠（首尾相接可以）；行内样式可与任何样式重叠 |
| lines | 数组，≤16 项 `{in, from, length, speaker}` | 标出已经写在文字里的一句对白；范围规则同 styles；同一段文字里的对白范围互不重叠；speaker 一行，≤16 字 |
| pictures | 数组 | **本分支暂不支持插图**：只接受空数组 `[]`，有任何一项即以 DISPLAY_PICTURE 退回。计划中的形状为 `{in, at, picture, caption}`（picture 为已审图片编号，caption 一行 ≤120 字），待有可下发的已审图片后再开放 |
| clues | 数组，≤4 项 `{in, title, body}` | 玩家收下的线索卡。title 一行，≤48 字；body ≤300 字，可换行 |

所有新文字：首尾不能有空白、不能为空；不能含控制字符或方向控制字符（body 只允许换行）；与题面一样经过链接、脚本、私人联系方式和音视频回执检查；与 prompt、payoff 一起进入发布前人工审核（审核台显示全部展示字段，包括回应侧内容）。

数字必须是 JSON 数字：`"3"`（文本）、`3.0`、`1e2`（小数写法）、超出 int 的整数都被退回；NaN 不是合法 JSON，整份文件按 JSON 退回；`1e999` 等无穷大按所在字段退回。未知键被退回：场景层的未知键为 SCHEMA，展示字段内部的未知键为对应的 DISPLAY_*。

文件仍限 512 KiB、128 个场景。现有解析限制（嵌套深度 6、数字最长 32 位、键名最长 64、字符串最长 8192）都容得下 /3：最深的是 root › story › scenes › 场景 › styles › 某一项，正好 6 层。满载的 /3 文件会先撞上 512 KiB 而不是各数组上限。

### 退回代码

每个场景最多一条 issue，scene 为场景序号，message 为给作者的中文说明，不引用原文。

| code | 含义 |
| --- | --- |
| DISPLAY_CHAPTER | 章节形状、编号、标题不合规，或同一编号出现两个标题 |
| DISPLAY_PLACE | 地点形状、名称、坐标或半径不合规 |
| DISPLAY_STYLE | 排版超过 64 项、范围越界或为空、未知样式、段落样式重叠 |
| DISPLAY_LINE | 对白超过 16 项、范围越界、为空或互相重叠、说话人不合规 |
| DISPLAY_PICTURE | 本分支不支持插图 |
| DISPLAY_CLUE | 线索卡超过 4 张、标题或正文不合规 |

### 玩家视图

channel/start、channel/state、channel/answer 返回的视图多两个可选字段。场景没有对应内容时字段**不出现**（不是 null），所以 /1、/2 和不带展示字段的 /3 视图逐字节不变。签名场站包 theme.json 的 `chapters[0].stations[0]` 里有同样的 `display` 与 `afterDisplay`。

`display`：当前未解场景可以公开的部分，只含本场的 chapter、place 以及 `in: "prompt"` 的 styles、lines、clues（项内不再带 in）。它只由公开部分计算：本场有没有、有几条回应侧内容，都不会改变它的任何一个字节。后面场景的章节和地点不会提前下发。

`feedbackDisplay`：刚刚解开的那一场（scene 为其序号）的 `in: "payoff"` styles、lines、clues，与该场的 payoff（视图里的 feedback）一起下发，只含这一场。

解题前（上面的场景是第 1 场）：

```json
{
  "scene": 1,
  "prompt": "第一章\n“灯塔还亮着吗？”守塔人问。",
  "feedback": "",
  "display": {
    "chapter": { "number": 1, "title": "启程" },
    "place": { "name": "示例码头", "latitude": 30.25, "longitude": 120.5, "radius": 60 },
    "styles": [ { "from": 0, "length": 3, "style": "heading" }, { "from": 4, "length": 11, "style": "bold" } ],
    "lines": [ { "from": 4, "length": 10, "speaker": "守塔人" } ],
    "clues": [ { "title": "旧船票", "body": "票根上印着三号码头。" } ]
  }
}
```

解开第 1 场后（第 2 场没有展示字段时 display 不出现）：

```json
{
  "scene": 2,
  "feedback": "灯亮了，信纸背面写着：明早出发。",
  "feedbackDisplay": {
    "scene": 1,
    "styles": [ { "from": 4, "length": 12, "style": "letter" } ],
    "clues": [ { "title": "信纸", "body": "明早出发。" } ]
  }
}
```

（以上只列出相关字段，其余字段与 /2 相同。）线索卡由 App 自行保存，服务端不重发已解场景的卡片。

范围始终指作者原文的开头：服务端在 prompt 或 payoff 后面追加的文字（音视频场景追加的等价文字线索、echo 回应行、工具箱结果）都接在原文之后，不移动任何范围。App 只对前 N 个字（N 为作者原文字数）套用范围。

### 不会下发展示字段的地方

preview 报告、排练统计、公开目录卡片和 CMS 投影只含标题、场景数、路径和统计；错误文字为固定中文说明。作者本人的保管区读取（vault/read）与审核台返回完整原稿。
