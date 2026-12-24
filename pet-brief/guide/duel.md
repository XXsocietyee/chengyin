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

你的任务：掷骰画面接回旧 d20 的六样，加「差一点花幸运」。分支 dice/duel-d20。只改 pages/playrun/components/run-duel、run-win、run-die（骰子本身的样子和物理不变，只加「能同时有两颗」）。
服务器字段（d20 的正在写，按这个名字对；幸运的见 origin/dice/luck-server 的 contract/dice-run/README.md，可以直接拿那里的 mock-server.js 当假服务器）：
- 没掷之前：run.mid.ahead 或 run.end.ahead = {bonus:[…], mode:'advantage'|'disadvantage'|不带, why}。没有就照旧。
- 掷完：die.rolls:[两颗]、die.mode、die.why；die.n 是取用的那颗；die.bonus 每条 {k,n,label?}，k 除了 hp deed clue side，多了 mod（带 label，n 可以是负数）、thought（带 label）、touch（摸来的 +2）、luck（花幸运补的）。die.fumble:true 是掷出 1 必输；幸运面盖住 1 时仍算赢，不给 fumble。各项相加就是实际加值，合计最多 +6。
- 再掷和认了已经是新规则（花体力，见 engine/flow.js 的 offer/again），不要改它的意思。
- 差一点：die.canNudge、die.nudges，动作 act {type:'nudge',payload:{at,seq:die.nudges}}。重掷的回应没到之前不许发 nudge。体力用到 0 时 canNudge 仍可能是 true。
要做的：
1. 掷之前的原因：宠物旁边一两行，每行「原因 +2」「原因 −1」，label 是服务器给的，原样用；加的和扣的分得开（不靠颜色一样）。最多两行，超过两样把绝对值大的两样写出来，其余仍在下面那排图标里。hp、deed、clue、side 仍是现在的图标。不挡骰子、不挡宠物的话、不挡「摇一摇手机」。
2. 优势、劣势：真的两颗骰子一起掷、一起落地、互相会碰，落定后留下的那颗往前、亮起来，另一颗暗下去退到旁边但看得清点数。优势留大的，劣势留小的，两颗的点数都按服务器的 rolls。why 用第 1 条的样子写一行。加值仍只飞到留下的那颗上。两颗一起掷时帧率和内存不能比一颗差出一截：共用一块画布、一份几何和贴图，掷完再掷不越积越多（写一条掷 20 次显存对象不涨的测试）。
3. 图标那排：n 为负时往下扣，飞出去、数字往下掉的方向和加的相反，合计对得上 total；thought 用一颗念头的图形、mod 用一张小纸条、touch 和 luck 用现有的幸运星。图形用代码画，和现在那几颗同一套厚度和高光。
4. 掷出 20 照旧；掷出 1 且 fumble：专门一段动作，骰子磕一下歪倒、光暗下去、宠物先愣住再乐，比普通输长不到 1 秒，点一下能快进。不加血腥、不加新声音。宠物的句子不要自己新写，用现有输的那几句。
5. 差一点花幸运：没过又 canNudge 时，问的那一屏上，「再掷 ⚡n」旁边放「+1 ★n」（★是立体幸运星，n 是手里剩几点幸运），一共三个可点的：再掷（或去摇球）、+1、认了，320 宽也放得下，最显眼的只有一个。点一下幸运飞一颗到骰子上，合计 +1，够了马上转成赢的那一段；没够就还停在这一屏，可以接着点。连点只算一次。
6. demo.js 加上这些场景，每一样四套外观都能单独打开。
