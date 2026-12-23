# M7-t 对照表 · 文字按钮路

网页没有「画面起不来」这一条路；左边放的是同一步的网页画面。网页出处在 `proto/dice-run` 分支 `proto/run/src/`，字的出处是 `pages/playrun/components/run-stage/engine/`。小程序文件：`pages/play/dice-plain.wxml`、`pages/play/utils/dice-plain.js`、`pages/play/utils/dice-run.js`。

| 元素 | 网页出处 / 字的出处 | 小程序文件 | 状态 | 差在哪 |
|---|---|---|---|---|
| 「骰子没拿到 · 再试一次」 | 网页没有；字照任务书 | `index.wxml` 末行，`cy-offline-banner` | 新加 | 用现有提示条；有按钮要点时才在，读故事时收起 |
| 开局那一掷 | `dice.js`；`view.js`「掷」 | `due` START | 有差别 | 没有骰子、宠物和倒下的那一页，只有台词和「掷」 |
| 开局结果、线索、分点 | `open.js:12`、`open.js:52`；`view.js`「就这样分」 | `due` POINTS | 有差别 | 三步并成一屏；点数用服务器建议的，不能自己改 |
| 路上那一掷 | `run.js:53`；`view.js`「掷」 | `due` canRoll=mid，位置 `midAt` | 有差别 | 跟在同一段后面，不进句子里；那一段不在这一章时，放在下一站前面，没有下一站就放章末 |
| 要不要重掷 | `dice.js:166`；`view.js`「重掷」「认了」 | `due` ASK | 做到 | 没有震动和动画 |
| 掷完的点数、没过接的那句 | `run.js:46` | `blocks` mid | 有差别 | 数字单独一行，写「过了」「没过」 |
| 支线正文、选择、礼物 | `run.js:49`、`echo.js:56` | `blocks` side | 有差别 | 只有「选一个」的题能按；别的题型只给正文，不挡通关 |
| 支线的提示 | 合同 `hint` stop=0 | 无 | 没做 | 画面里已有的字没有这个按钮，不做也走得完 |
| 幸运换提示、背包用东西 | 合同 `hint`、`item` | 无 | 没做 | 同上 |
| 恢复球 | `ball.js:80`；`view.js`「恢复」 | `due` zero | 有差别 | 点一下恢复一样，不用撞 |
| 结尾那一掷 | `run.js:76`；`view.js`「掷」 | `due` canRoll=end | 有差别 | 同开局 |
| 结局的字 | `run.js:78` | `endingChapter` | 有差别 | 当普通正文读，没有手写和散字；遗憾版换字留图 |
| 纪念卡 | `run.js:81`；任务书：点数、编号两行 | `blocks` card | 有差别 | 只有两行字，没有卡，不能分享 |
| 通关面板 | 现有 | `_diceFinish` | 做到 | 点「完成」以后打开 |
| 断网、登录过期、要更新 | `flow.js` NOTE | `_plainNote` | 做到 | 按钮留着，再按就是再来 |
| 宠物、五秒示范、震动 | `buddy.js` | 无 | 没做 | 分包里的东西，这条路不取 |
| 读屏 | — | `dice-plain.wxml` aria-live | 做到 | 没在真机听过 |

截图在 `shots/`，左网页右小程序，四套主题。右边是真的 `dice-plain.wxml` 和真的页面样式放进无头浏览器里的小台子（`page-box/`），不是真机，也不是整张故事页：主题的背景图没有画。
网页那边停在故事里或者掷骰刚开始，5 和 8 没有等到问重掷、掷结尾的那一刻；3 的网页是掷出骰子那一刻，不是分点条。左边只用来对照同一步的气氛。
