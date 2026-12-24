# 网页对照总账 · 任务书（audit 组）

业主要求：网页原型里的**每一个**元素都要做进小程序和 App，一样不少。本组只查、只记、只报，**不写产品代码**。
全部材料都是虚构样例主题《最后一件失物》，不要写任何真实路线内容、密钥、服务器地址。

## 先读
```
git fetch origin proto/dice-run feat/dice-run dice/audit-integ
git worktree add ../proto origin/proto/dice-run      # 原型，只读
git checkout -b dice/audit-<编号> origin/dice/audit-integ
```
`../proto/README.md`、`../proto/RULES.md`（第 8 节优先于前面任何一条）、`../proto/plan/小程序方案.md` 第 1～4 节、`../proto/plan/App方案.md` 第 1、5 节。

## 总账一行长什么样
写到 `docs/dice-audit/ledger/<编号>.json`，一个数组，每个元素：
```json
{"id":"L1-001","screen":"开局掷骰","el":"骰子被拎起时的影子","kind":"动效",
 "desc":"按住后影子变淡变大，松手 160ms 收回","when":"按住骰子",
 "src":["proto/run/src/die.js:120-138"],
 "looks":"同" ,"pals":"跟配色",
 "owner":"dice/M3-a","mini":"components/run-die/","app":"app-dice/A3-a Dice/Die/",
 "check":"怎样一眼看出做没做、一不一样","status":"没做","diff":""}
```
- `kind` 只用：图、字、按钮、动效、震动、状态、台词、手势、读屏、版式、声音、规则。声音写明「业主说先不做」，`status` 填「先不做」。
- `looks`：四套主题一样写「同」；不一样写对象 `{"stardust":"…","paper":"…","survival":"…","cyber":"…"}`，逐套说清楚。
- `src` 必须真的打开核对过行号。一行可以有几处出处。
- `desc` 写看得见的事实和数值（时长、位移、颜色、次数、原句全文），不写「有动画」这种空话。
- `owner` 按方案第 4 节的分工填到代理编号；方案里**没人认领的填 `"无"`**，这是最重要的发现。
- `status` 现在一律「没做」或「先不做」。小程序做不到的（Skyline 不支持、微信强制）在 `diff` 写原因，`status` 填「不能做」。

## 要数多细
每一种进场和出场、每一档输赢、每一句台词（一句一行，写全文）、每一种归零靶子、每一个空状态和等待状态、每一个小游戏、每一张图片的显形方式、每一次 `vibrate`、每一个 `aria-` 和 `role`、每一个减弱动态分支、每一个 `:active`/`.on`/`.done`/`.wrong` 之类的样子、每一个 setTimeout 之后才出现的东西、每一个空闲提示。
从源码从头读到尾，按函数顺序记，不凭印象，不抽样。`panel.js`、`panel.css`、`refs.json`、审阅栏、参考图墙只属于审阅网页，整块记一行「不进产品」。
宁可多一行，不可漏一行。跑不起来的死代码也记，`desc` 注明「没有被调用」，并写你怎么确认的。

## 打架的地方
规则、方案、网页代码之间说法不一样的，写进 `docs/dice-audit/conflicts/<编号>.md`：各自怎么说、各自出处（文件:行）、你建议以哪个为准。只报不改。

## 交付
- 只写 `docs/dice-audit/` 下自己编号的文件。不改产品代码，不改别人的文件，不碰 `proto/`。
- 分支 `dice/audit-<编号>`，草稿 PR，目标分支 `dice/audit-integ`。
- PR 正文第一行 `STATUS: DONE`，或 `STATUS: PARTIAL 还差…`（写明读到哪个文件哪一行）。
- **每读完一个源文件就提交推送一次**，时间不够也不会白做。
- 推之前：JSON 能解析、编号不重复、每条 `src` 的行号在文件范围内。
- 结束时用中文写三五句：多少条、几条没人认领、最要紧的三个发现。没做的写没做。
