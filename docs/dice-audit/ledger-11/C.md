# ledger-11 · C 份（故事页和面板）

核的代码：`432e849fb0e5e8572bdca9ffd27157a7c6fa9107`。只查代码，没跑测试、没截图、手机没验。

## 合计

| 状态 | 条数 |
|---|---|
| 一致 | 4 |
| 有代码、手机没验 | 54 |
| 没做 | 11 |
| 业主后来改了 | 10 |
| 不做 | 6 |
| 合计 | 85 |

## 还没写代码的

| id | 是什么 | 玩家看得见吗 | 要动哪个文件 | 估 KB（进小程序包） | 大小 | 差在哪 |
|---|---|---|---|---|---|---|
| L2-008 | 掷骰时顶栏字后面的淡影压到场景图上面，并按场景图顶上的颜色量深浅 | 看得见 | chengyinhub-xcx/pages/play/dice-top.wxml、index.wxss、utils/dice-bar.js | 1 | 小 | 写了没接上：淡影（数值同网页）写进 index.wxml:239 的 .dice-shade（z-index 1），但掷骰画面 .dice-stage 是 z-index 107、铺满（index.wxss:2508），淡影被压在底下看不见。量的也是故事页底色，不是掷骰场景图顶上的颜色。bff630844 以后这几行没改。开局、分点两屏是否也完全盖住要真机看。 |
| L2-030 | 章末骰子：滑到底停稳自动掷（接 arrive()）；去掉「掷最后一次」那行，读屏改念「进入结局」 | 看得见 | pages/playrun/story/（页面接线）、components/story-die/index.wxml、index.js、index.wxss | 0.5 | 小 | 滚进来、480 度、46 像素一致。仍差两处（bff630844 以后没改）：骰子下面多一行看得见的「掷最后一次」（story-die/index.wxml:9，提交 c3bfa6702 加的，没找到业主要这行字的出处），网页只有骰子（echo.js:77、echo.css:29）；读屏念的是「掷最后一次」或宠物问话（index.js:43），不是「进入结局」。 另漏一处：网页最后一章滑到底停稳 170 毫秒会自动掷（echo.js:81，同下一章那套 leaveChapter）；小程序 story-die 留了 arrive()（components/story-die/index.js:130、HOOK.md 第 3 条），全仓没有调用，写了没接上，只能点。 |
| PN-017 | 本局线索里列做完的站：大字玩家答案、小字站名 | 看得见 | chengyinhub-xcx/pages/playrun/components/panel-items/index.js | 1.2 | 小 | 掷骰局的本局线索里没有做完的站（没有「你的答案／站名」）。提交 923f2b6b9 有意去掉（panel-items/index.js:28 注释），提交说明和文档里找不到业主要求 |
| PN-018 | 赢来线索的小字改成「宠物名 · 线索」 | 看得见 | chengyinhub-xcx/pages/playrun/components/panel-items/index.js | 0.1 | 小 | 赢来的线索进了表，名字跟宠物走；小字第二段写「开局／路上」（panel-items/index.js:68），网页是「宠物名 · 线索」。没找到改它的依据 |
| PN-040 | 我的状态第三格「行动次数」 | 看得见 | chengyinhub-xcx/pages/playrun/components/panel-run/index.js | 0.2 | 小 | 雷达、三条、走过的站、一次答对已读 run；「行动次数」这一格在掷骰局通常没有（主题没配玩法运行时就没有这个数），只剩两格。chengyinhub-xcx/tests/playrun/m7-g/COMPARE.md:34 记了差别，无业主依据 |
| L5-618 | 赢了那一站后零件从背包消失、不再占格 | 看得见 | chengyinhub-system/.../DiceRunExtras.java（可不动小程序） | 0 | 小 | 进背包、不能丢、聊天给的也在、6 格都有；缺「赢了那一站零件自动消失」：服务器 view 和 panel-items 都不按 deeds 去掉零件，还占着格子。 |
| L5-619 | 零件格浅黄底、图缩到 86% | 看得见 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml、index.wxss | 0.2 | 小 | 小图和名字有；缺浅黄底（网页 hands.css:158 #efe4c9、图占 86%），小程序 .pb-art--img 没有底色、铺满。 |
| L5-620 | 零件详情补「装到某某上。」，来自写「路上」 | 看得见 | chengyinhub-xcx/pages/playrun/components/panel-items/index.js | 0.3 | 小 | 大图、名字、「第 N 站用」、占格 1、只有「收着」都有；缺「装到某某上。」（content 取 TIP[id]，零件没有）；「来自」写的是站名，网页写「路上」。 |
| L5-622 | 空背包那句和网页不一样 | 看得见 | chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxml | 0.1 | 小 | 掷骰局写「还没有」，网页写「背包还是空的」。提交 923f2b6b9 有意改的，没写是业主要的，请组长确认。 |
| PN-013 | 背包线索页放照片卡、两列 | 看得见 | chengyinhub-xcx/pages/playrun/components/panel-items/index.js、chengyinhub-xcx/pages/play/theme-backpack.wxss | 0.3 | 小 | 网页是照片在前、后接线索，两列卡片。掷骰局的线索页不放照片（提交 923f2b6b9，panel-items/index.js:28），且一条占一行（提交 541fb33fb，theme-backpack.wxss:99）；两次提交都没写业主依据 |
| PN-014 | 任务页做完的站带上玩家的答案 | 看得见 | chengyinhub-xcx/pages/playrun/components/panel-items/index.js | 1.0 | 小 | 三种状态都有，但做完的站只写「已完成」，不带玩家的答案（提交 923f2b6b9 有意去掉，无业主依据）；另多支线一行、做完的排到最后 |

## 拿不准的（sure:false）

- L2-005（业主后来改了）：触发从网页的「量下落速度」改成骰子的撞击事件、干地按 .25 打折：出处是提交 6ba1d3539「骰子落得重」、7e2192762「干地不荡圈」和 run-duel/HOOK.md「骰子落得重（23 号）」。原来的 lamp.js:41 fall 仍没有调用。代码在干地仍画很淡的一圈，和「不荡圈」不完全一致。
- L2-008（没做）：写了没接上：淡影（数值同网页）写进 index.wxml:239 的 .dice-shade（z-index 1），但掷骰画面 .dice-stage 是 z-index 107、铺满（index.wxss:2508），淡影被压在底下看不见。量的也是故事页底色，不是掷骰场景图顶上的颜色。bff630844 以后这几行没改。开局、分点两屏是否也完全盖住要真机看。
- L2-019（业主后来改了）：点「到了」以后直接开题，不再先补这一站的话：story-entry.md 第 3 条「到站通过以后直接开题」、story-in.md「点一下题直接从故事里长出来」。读到就开的站保留 1200+62×字数、最多 9 秒、点一下不等；没有每段隔 260 毫秒出现。任务书没点名说删掉这几句，请组长定。
- L2-104（业主后来改了）：开了掷骰时只写章名、不带主题名（网页是「主题名 · 章名」）。出处只有提交 6f4f01e8c 说明「标题只写章名」（同一提交里另一项注「业主 1224」），这一项本身没写是业主要的，请组长确认。
- PN-017（没做）：掷骰局的本局线索里没有做完的站（没有「你的答案／站名」）。提交 923f2b6b9 有意去掉（panel-items/index.js:28 注释），提交说明和文档里找不到业主要求
- PN-021（有代码、手机没验）：两个标题与网页同，空白处多一句说明。已看过的条目在做题页外只取站点数据 usedHints，刚要的提示要不要等重读才出现没核到
- PN-022（不做）：旧站弹窗：逐条解锁、已解锁、价格都有，「已解锁」不变绿；总控定旧站保持现在的样子（chengyinhub-xcx/tests/playrun/m7-g/COMPARE.md:23-26，明写的是 023、026）。新题型点「提示」直接出一句（业主 12-23，chengyinhub-xcx/pages/playrun/components/q-shell/API.md:20）
- PN-025（不做）：旧站有六下充能，但只在作者配了充能挑战的免费层出现（网页下一条不是答案就一直有）。按总控「旧站保持现在的样子」不改（chengyinhub-xcx/tests/playrun/m7-g/COMPARE.md:23-26，未点名本条）
- L5-622（没做）：掷骰局写「还没有」，网页写「背包还是空的」。提交 923f2b6b9 有意改的，没写是业主要的，请组长确认。
- PN-013（没做）：网页是照片在前、后接线索，两列卡片。掷骰局的线索页不放照片（提交 923f2b6b9，panel-items/index.js:28），且一条占一行（提交 541fb33fb，theme-backpack.wxss:99）；两次提交都没写业主依据
- PN-014（没做）：三种状态都有，但做完的站只写「已完成」，不带玩家的答案（提交 923f2b6b9 有意去掉，无业主依据）；另多支线一行、做完的排到最后

## 交前核过什么

- 脚本：id 不缺不重；`mini` 每个文件和行号在该头上存在；「一致」「有代码」都有 `used`。脚本只核行号在文件范围内，不核行里内容。
- 随机抽 10 条重读代码（L2-108、PN-002、PN-018、PN-012、PN-030、L2-033、L2-112、L2-013、L2-016、PN-026）：改判 0 条。
- 抽查以外：L2-030 补了一处漏掉的差别（章末不会自动掷），状态不变。
- 「业主后来改了」「不做」里，出处不是业主原话的见各条 `diff`。
