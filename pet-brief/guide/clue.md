公开仓库 XXsocietyee/chengyin，小程序在 chengyinhub-xcx/，掷骰分包在 chengyinhub-xcx/pages/playrun/。
先运行：git fetch origin dice/pet-brief dice/pet-9 dice/luck-server dice/d20-map dice/story-voice && git show origin/dice/pet-brief:pet-brief/guide/common.md，只看里面「都要守」的几段；和本任务不一样的以本任务为准。
从 origin/dice/pet-9 最新头切分支。做完开草稿 PR，目标 dice/pet-9，不自己合并。
都要守：
- 仓库公开：不写密钥、服务器地址、真实路线的剧情和答案；例子只用《最后一件失物》。
- 点数、输赢、扣多少全听服务器回来的那一份 run，手机不自己加减、不自己随机。同一个动作连点、断网重发用同一个 seq，只算一次。
- 没有新字段的旧后端，画面和现在一字不差。没开掷骰的主题不变。
- 不加新页面、不加新的数字条、不加说明性小字、不加新声音、不用 AI 生成的图。四套外观 stardust/paper/survival/cyber 都要做，用现有的立体图标和配色，不另起风格。
- 减弱动态（reduced）每一步都能走完；切后台、返回、重进不丢不重。CSS 里不许有 infinite 循环动画（tests/unit/playrun-loop-hidden-contract.test.js 会红），要重复就由带时钟的代码一趟一趟播。定时用 core/clock.js。
- 可点的地方至少 44×44，按下 0.1 秒内有反应。320×568、390×844、字放大 1.3 倍都不压不截。
- 分包已经快到 2048 KB 上限：这一支压缩后增加不超过 6 KB，不加图片；PR 里写实际加了多少（terser 压缩后的数）。
- 只改本任务点名的目录和自己的测试。合同（contract/）、core/（点名的除外）、run-stage、pages/play 不改；需要总控接的，在 PR 里写成一段可以照抄的补丁说明。
- 每条要求都要有测试，至少一条反例证明测试会红。跑：改到的组件自己的 test/ 全部，加 tests/playrun 和 tests/unit 里搜得到这几个组件名的。本来就红的和目标分支比过再说。没跑就写没跑。
- 用真组件截图，四套外观 × 每个状态，390×844 二倍，放 docs/shots/guide/<分支名>/，每张自己看过再交：图标糊不糊、压没压、出没出屏、四套是不是都对。
- 不派 GitHub 上的整套检查，不建任何定时任务或复查任务，不轮询 GitHub。PR 正文第一行写 STATUS: DONE / PARTIAL / BLOCKED 和还差什么。

你的任务：背包「线索」里并进念头、人物的信任、代价。分支 dice/clue-book。只改 pages/playrun/components/panel-items（和它自己的测试）。
背景：origin/dice/d20-map 的 docs/delivery/dice-run/d20-map.md（总表里「念头」「信任」「代价」「案件册」四行）、origin/dice/story-voice 的 docs/dice-audit/story-voice/核对.md。开了掷骰的主题现在看不到案件册，要把它并进背包「线索」这一页，不另开入口。
数据从哪来：念头是 routeState.thoughts（key,name,desc?,need,progress,done）；案件册是 GET /api/play/journey/casebook（clue.* 事实、relation.* 三态、代价、日志）。组件自己不发请求：给组件加一个可选属性 book={thoughts,relations,costs}，在 PR 里写清总控要怎么把上面两份接成这个形状，写成能照抄的一段。不给 book 时和现在一字不差。
要做的：
1. 「线索」这一页，现有的线索照旧在最前；后面接「念头」「人物」「代价」，有才出，空的整组不出。每组一个标题，不加说明小字，不写步数、不写百分比、不写接口里的键名。
2. 念头：还没想通的画成合着的、暗的；想通的亮起来、能看全文，标一个「+1」（因为掷骰会 +1）。没想通时不剧透 desc。
3. 人物：名字加一个态度，三态用三种表情或图形分得开，不只靠颜色；不写分数。
4. 代价：一条一张小纸条。
5. 列表长了能滑，320 宽、字放大 1.3 倍不截字；四套外观用现有背包面板的纸张、字体和间距，立体背包那套外观照旧。
6. 收到新的一条时，沿用现在线索「新到」的样子，不另做提醒。
