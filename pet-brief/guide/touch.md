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

你的任务：宠物模式里「摸一件」。分支 dice/pet-touch。只改 pages/playrun/components/run-pet-mode、run-ground（要的话）。
业主原话的意思：每一站可以花 1 点幸运「摸一件」，随机得一样：体力 +1、HP +1、下一掷 +2、一件小东西进背包。剩多少随时看得见，服务器扣，连点只扣一次。
服务器见 origin/dice/luck-server 的 contract/dice-run/README.md：run.canTouch、run.touched:[{stop,got:'sta'|'hp'|'next'|'item',id?}]、run.next；动作 act {type:'touch',payload:{stop:run.road.now}}；错误 DR_NO_LUCK、DR_FULL、DR_ZERO。可以直接拿那里的 mock-server.js 当假服务器。
要做的：
1. 宠物模式底下那一排（.rm__tray，现在是球、饼干、零件）里多放一颗立体幸运星，旁边一个数字是手里剩几点幸运。canTouch 为 true 才出现；没有这个字段的旧后端不出现。这一站摸过了就收起。那一排在 320 宽、四样都在时也放得下。
2. 点一下，或者拎起来丢给宠物，都行：星落到宠物脚边，宠物低头刨地，刨两三下，东西从土里弹出来落在它手边，玩家点一下收下（不点 4 秒后自己收）。四样各是：立体闪电、立体心、一颗带「+2」的骰子、那件小东西（用背包里现成的那张图）。四套地面刨起来的样子用各自现有的粒子，不加图。宠物动作用现有的帧。
3. 服务器回来之前宠物一直在刨，超过 0.6 秒也不能像卡住；没成就把星还回原处，数字不变，可以再点；重试用同一站，不会多扣。先演完再改数字，数字和服务器一样。
4. 摸到之后宠物说一句，用现有台词表里的话，不要自己新写；没有合适的就不说。
5. 切后台、按返回、关掉宠物模式再进来：已经摸到的不再演、不再摸，没收的算收了。
6. 做完一站的小游戏、聊天、喂饼干、丢球这些现有玩法一样不变。
7. demo.js 加上场景：能摸、四种结果、没成、摸过了、没有幸运。
