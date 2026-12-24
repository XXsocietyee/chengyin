# size-h

你在公开仓库 XXsocietyee/chengyin 里给微信小程序减包体。只做这一件，不加功能。用中文写注释和总结。

起点：`git fetch origin dice/integ-1224`，从它切分支 `dice/size-h`。小程序在 chengyinhub-xcx/。
量法（全仓就认这一个）：`cd chengyinhub-xcx && node -e "const g=require('./scripts/lib/package-graph.js');const e=g.estimate(g.build());let t=0;for(const k in e)t+=e[k];console.log((t/1024).toFixed(1));console.log(e)"`。它已经去掉注释和缩进，所以删注释、压缩排版不算数；登记线在 scripts/baselines/package-size.json 的 total，现在超约 320 KB，四个人分头减，你这份目标至少 130 KB。

范围：分包之间的副本。同一份东西在两三个分包各放一整份，合起来多出约 510 KB（算文件内容一样的）。分包之间不能同步互相引用，所以做法是「副本只留用得到的部分」：
1. cy-illus（规范源 pages/playkit/components/cy-illus，副本在 subpackageJourney、subpackageP3，每份约 54 KB）：两处各只用到几张插画（Journey：trophy、sparkles、star、envelope；P3：badge、stamp、gem；自己再 grep 核一遍，认不出名字时回落的 clue 也要在）。让 scripts/gen-shared-copies.js 支持按名单生成：图形、时间表、wxss 里 .ib--名字 的规则都只留这几张。
2. 其余副本：两份以上内容一样的 js（theme-look、discover-search、category-sheet、marketing-consent-entry、circle-theme、team-event-command、voice-enrollment-journal、merchant-official-channel、chapter-flip-data、playkit-questo、timeline、dot-qr 等，用内容哈希自己列全）。每份副本只留本分包真的调用到的导出和它们依赖的函数，由生成器做，登记进 scripts/shared-copies.json，不要手删。没用到的变量块也一样：pages/publish/fabu/look-tokens.wxss 里有 49 个变量发布页没读。
3. 三份一样的小图标 svg（images/tags/*）如果某个分包根本没引用，去掉那份。
可写路径：scripts/gen-shared-copies.js、scripts/shared-copies.json、上述副本文件、对应测试。规范源不动。

一定守住：
- 画面、动作、文字、流程、接口一处不变。删任何东西以前，用 grep 加依赖图证明玩家和发布者走不到，或它有等价的另一份；证明写进提交说明。拼出来的类名、动态 require、分包异步加载、wxml 里 data-/bind 引用都要查到。
- 不许改 scripts/baselines、不许调上限、不许加白名单、不许删测试、不许放宽断言。副本「逐字相同」这类测试，如果你把副本改成由生成器按用到的部分生成，就把测试改成等强的：重新生成一遍和仓库里的一样，且用到的每一项和规范源输出一样。
- 主包 est 不许变大（主包已接近上限）；每个分包都不许超过 2 MB。
- 不降图片画质，不压图，不删登记的图片出处和许可文件。
- 不碰别人的文件，只写你的范围。
- 不写密钥、服务器地址、手机号、真实路线剧情。

检查：改到的组件自己的测试、tests/unit 里提到这些文件的测试、`node scripts/skyline-compile-check.js`（没有这个脚本就写没跑）、scripts/gen-shared-copies.js 的核对模式。慢的拆开并行跑。跑了什么、红几条，照实写；原来在 dice/integ-1224 上就红的另列。
每减一块就提交并推一次（提交说明写减了几 KB），怕中途停掉丢活。结束时开一个 PR，base 是 dice/integ-1224，标题「减包 size-h：…」，正文第一行 STATUS: DONE 或 PARTIAL，接着一张表：动了什么、减几 KB、怎么证明画面不变、哪些测试绿。没做到目标就写还差多少、卡在哪，不要凑数。

# size-i

你在公开仓库 XXsocietyee/chengyin 里给微信小程序减包体。只做这一件，不加功能。用中文写注释和总结。

起点：`git fetch origin dice/integ-1224`，从它切分支 `dice/size-i`。小程序在 chengyinhub-xcx/。
量法（全仓就认这一个）：`cd chengyinhub-xcx && node -e "const g=require('./scripts/lib/package-graph.js');const e=g.estimate(g.build());let t=0;for(const k in e)t+=e[k];console.log((t/1024).toFixed(1));console.log(e)"`。它已经去掉注释和缩进，所以删注释、压缩排版不算数；登记线在 scripts/baselines/package-size.json 的 total，现在超约 320 KB，四个人分头减，你这份目标至少 60 KB。

范围：pages/playrun 里骰子、结算、地面、恢复球、开场、故事这几块：components/run-win、run-die、run-die-film、run-ground、run-ball、run-card、run-open、run-duel、run-feel、run-hint、story-*，和 core/、skins/、story/。
找这些目录之间重复的：着色器里同样的噪声、光照、抗锯齿片段；同样的矩阵、缓动、随机数、取色、画布初始化、纹理载入函数；同样的样式块。抽到 pages/playrun/core 里一份共用，各处引用。只有完全等价的才合，数字差一点的不合。着色器合并后，拼出来的最终源码字符串要和原来逐字一样（空白除外），写测试证明；纯函数用一批输入证明新旧输出逐位一样。
不许碰：run-pet、run-pet-mode、run-points、run-stage、q-* 开头的目录（别人在改）。

一定守住：
- 画面、动作、文字、流程、接口一处不变。删任何东西以前，用 grep 加依赖图证明玩家和发布者走不到，或它有等价的另一份；证明写进提交说明。拼出来的类名、动态 require、分包异步加载、wxml 里 data-/bind 引用都要查到。
- 不许改 scripts/baselines、不许调上限、不许加白名单、不许删测试、不许放宽断言。副本「逐字相同」这类测试，如果你把副本改成由生成器按用到的部分生成，就把测试改成等强的：重新生成一遍和仓库里的一样，且用到的每一项和规范源输出一样。
- 主包 est 不许变大（主包已接近上限）；每个分包都不许超过 2 MB。
- 不降图片画质，不压图，不删登记的图片出处和许可文件。
- 不碰别人的文件，只写你的范围。
- 不写密钥、服务器地址、手机号、真实路线剧情。

检查：改到的组件自己的测试、tests/unit 里提到这些文件的测试、`node scripts/skyline-compile-check.js`（没有这个脚本就写没跑）、scripts/gen-shared-copies.js 的核对模式。慢的拆开并行跑。跑了什么、红几条，照实写；原来在 dice/integ-1224 上就红的另列。
每减一块就提交并推一次（提交说明写减了几 KB），怕中途停掉丢活。结束时开一个 PR，base 是 dice/integ-1224，标题「减包 size-i：…」，正文第一行 STATUS: DONE 或 PARTIAL，接着一张表：动了什么、减几 KB、怎么证明画面不变、哪些测试绿。没做到目标就写还差多少、卡在哪，不要凑数。

# size-j

你在公开仓库 XXsocietyee/chengyin 里给微信小程序减包体。只做这一件，不加功能。用中文写注释和总结。

起点：`git fetch origin dice/integ-1224`，从它切分支 `dice/size-j`。小程序在 chengyinhub-xcx/。
量法（全仓就认这一个）：`cd chengyinhub-xcx && node -e "const g=require('./scripts/lib/package-graph.js');const e=g.estimate(g.build());let t=0;for(const k in e)t+=e[k];console.log((t/1024).toFixed(1));console.log(e)"`。它已经去掉注释和缩进，所以删注释、压缩排版不算数；登记线在 scripts/baselines/package-size.json 的 total，现在超约 320 KB，四个人分头减，你这份目标至少 60 KB。

范围：pages/play 和 pages/playkit（不含 cy-illus、look-tokens.wxss、theme-look.js、utils/ 里登记在 scripts/shared-copies.json 的副本和规范源、index.wxml 的结构、utils/play-order.js、utils/play-fly.js、utils/dice-run.js，别人在改）。
1. pages/play/index.wxss（约 300 KB）和它引的几份：同一个选择器被后面同权重的规则整条盖掉的、同一份声明写了好几遍可以把选择器并成一条的（并的时候层叠先后不能变）、类名在全仓 wxml/js/wxs 里已经没有的。写一个小脚本证明：对每个出现过的类名组合，新旧样式表算出来的最终声明一样。
2. pages/playkit 各玩法组件之间一样的样式块和工具函数（play-stage、playkit-*、gk-*.wxss），同一个分包里能抽成一份引用。
3. pages/play/index.js（约 680 KB）里逻辑一模一样的重复片段、永远走不到的分支。这一条宁可少做，不确定就不动。

一定守住：
- 画面、动作、文字、流程、接口一处不变。删任何东西以前，用 grep 加依赖图证明玩家和发布者走不到，或它有等价的另一份；证明写进提交说明。拼出来的类名、动态 require、分包异步加载、wxml 里 data-/bind 引用都要查到。
- 不许改 scripts/baselines、不许调上限、不许加白名单、不许删测试、不许放宽断言。副本「逐字相同」这类测试，如果你把副本改成由生成器按用到的部分生成，就把测试改成等强的：重新生成一遍和仓库里的一样，且用到的每一项和规范源输出一样。
- 主包 est 不许变大（主包已接近上限）；每个分包都不许超过 2 MB。
- 不降图片画质，不压图，不删登记的图片出处和许可文件。
- 不碰别人的文件，只写你的范围。
- 不写密钥、服务器地址、手机号、真实路线剧情。

检查：改到的组件自己的测试、tests/unit 里提到这些文件的测试、`node scripts/skyline-compile-check.js`（没有这个脚本就写没跑）、scripts/gen-shared-copies.js 的核对模式。慢的拆开并行跑。跑了什么、红几条，照实写；原来在 dice/integ-1224 上就红的另列。
每减一块就提交并推一次（提交说明写减了几 KB），怕中途停掉丢活。结束时开一个 PR，base 是 dice/integ-1224，标题「减包 size-j：…」，正文第一行 STATUS: DONE 或 PARTIAL，接着一张表：动了什么、减几 KB、怎么证明画面不变、哪些测试绿。没做到目标就写还差多少、卡在哪，不要凑数。

# size-k

你在公开仓库 XXsocietyee/chengyin 里给微信小程序减包体。只做这一件，不加功能。用中文写注释和总结。

起点：`git fetch origin dice/integ-1224`，从它切分支 `dice/size-k`。小程序在 chengyinhub-xcx/。
量法（全仓就认这一个）：`cd chengyinhub-xcx && node -e "const g=require('./scripts/lib/package-graph.js');const e=g.estimate(g.build());let t=0;for(const k in e)t+=e[k];console.log((t/1024).toFixed(1));console.log(e)"`。它已经去掉注释和缩进，所以删注释、压缩排版不算数；登记线在 scripts/baselines/package-size.json 的 total，现在超约 320 KB，四个人分头减，你这份目标至少 90 KB。

范围：pages/publish、pages/publishkit、pages/topic、pages/merchant、pages/club、subpackageMember（不含 */shared/ 目录、*/utils/publish/theme-look.js、pages/publish/fabu/look-tokens.wxss、subpackage*/components/cy-illus，别人在改；pages/publishkit/components/run-try 也别动）。
1. pages/topic：components/project-host 和 components/project-join 的 wxss、wxml 有约 18 KB 一样的规则，还有 topic 其他页，抽成同分包一份 @import（wxml 用 template 或 include）。
2. pages/publish：fabu/index.wxss、temp/index.wxss 同样的声明；fabu/index.js、temp/index.js、utils/publish 里重复的函数；没人调用的方法（例如 _reorderNode、showAddChapter、onTicketPriceChange、onTicketModeChange、toggleChapterCollapse、onEditTicketModeChange，自己再核一遍 wxml 和动态调用）。
3. pages/topic/index/index.wxss 里约 6 KB 没人用的规则（.sticky-tab-wrapper、.sticky-nav-bar 等）、merchant/decor/ai-npc、merchant/ledger 里没人用的规则。
4. subpackageMember、pages/club、pages/merchant 里同分包重复的样式和函数。

一定守住：
- 画面、动作、文字、流程、接口一处不变。删任何东西以前，用 grep 加依赖图证明玩家和发布者走不到，或它有等价的另一份；证明写进提交说明。拼出来的类名、动态 require、分包异步加载、wxml 里 data-/bind 引用都要查到。
- 不许改 scripts/baselines、不许调上限、不许加白名单、不许删测试、不许放宽断言。副本「逐字相同」这类测试，如果你把副本改成由生成器按用到的部分生成，就把测试改成等强的：重新生成一遍和仓库里的一样，且用到的每一项和规范源输出一样。
- 主包 est 不许变大（主包已接近上限）；每个分包都不许超过 2 MB。
- 不降图片画质，不压图，不删登记的图片出处和许可文件。
- 不碰别人的文件，只写你的范围。
- 不写密钥、服务器地址、手机号、真实路线剧情。

检查：改到的组件自己的测试、tests/unit 里提到这些文件的测试、`node scripts/skyline-compile-check.js`（没有这个脚本就写没跑）、scripts/gen-shared-copies.js 的核对模式。慢的拆开并行跑。跑了什么、红几条，照实写；原来在 dice/integ-1224 上就红的另列。
每减一块就提交并推一次（提交说明写减了几 KB），怕中途停掉丢活。结束时开一个 PR，base 是 dice/integ-1224，标题「减包 size-k：…」，正文第一行 STATUS: DONE 或 PARTIAL，接着一张表：动了什么、减几 KB、怎么证明画面不变、哪些测试绿。没做到目标就写还差多少、卡在哪，不要凑数。

