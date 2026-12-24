# old-look-2：老样子剩下的几处，配上四套自己的样子

起点 `dice/base-11`，在支 `dice/old-look-2` 上做，只推这一支。小程序在 `chengyinhub-xcx/`。先读 `docs/delivery/dice-run/old-look.md`（上一支查出来的表）和 `tests/playrun/old-look/`（现成的截图台）。

规矩：只管开了掷骰的主题（`dice.on`），没开的一个像素不变。不改文案、不加字、不加页面、不加小说明。照同一套里现成的样子做，不另创一种。不放宽门、不加白名单、不改基线数。注释和提交说明中文、中性。仓库公开，不写密钥、地址、真实路线文字。不碰 `dice-next.js`、`dice-seat.js`、`story-tail.js`、`story-next/`、`run-passport`、`run-map`、`run-duel`。`pages/play/index.wxml` 要保持现在的换行数（`tests/playrun/m7-i/page.test.js` 查），`pages/play` 的包体（`scripts/lib/package-graph.js` 的 est）不能比起点多 3 KB，多的放 `pages/playkit` 或 `pages/playrun`。

手机跑 Skyline：背景图不能叠几层；包里自带的 webp 画不出；没有 `min()`；`wx:key` 不能重复、不用 `*this`；一个框写了 `catchtouchstart`，里面的点按就收不到，用 `bindtouchstart`；弹性盒写明方向；不用 `position:fixed` 的老写法以外的新 fixed；`clip-path`、混合模式别用。

1. **解锁徽章的掉落卡**：换成和「得到收藏那张小卡」（`proto-bag`）同一套料子、同一种进出。「查看收藏」留着，点得到（至少 44 高）。停的时间和现在一样。
2. **每站完成的灰白彩片**：掷骰里不出。题自己答对时已经有庆祝。
3. **「第 N 章完成」**：四套各自的样子。章号用这一套章节开场的字体和料子（星尘灯丝、纸本宋体和印泥色、末世大数字、城市点阵），去掉绿勾，用时和站数照旧，「轻点 · …」换成这一套的主按钮。进出沿用章节开场的那一种。
4. **「换个方式开局」半屏、「等待放行」、「队伍集合中」**：用同一套里「更多」那张半屏的料子和按钮。
5. **结局章最后的「完成」**：主按钮用这一套的颜色，和其他主按钮一样。
6. **活动倒计时、已结束**：换成断网那一条的样子和位置（上一支给「路线没同步上」用的就是它）；断网、同步那条在时让它们。下一站的卡要让开它：`dice-next.js` 里 `clear()` 已经会让「重试」那条，这一处**允许**在 `clear()` 里加一个条件，别的不动。

每处：四套各截一张改后（390×844），改前一张，拼成一张大图放 `docs/delivery/dice-run/artifacts-old-look-2/`。自己逐张看：有没有半行字、压住、看不清（对比低于 4.5）、点不到。每处补一条测试；现有测试要求留着的都留着。跑相关测试（`tests/playrun/old-look`、`m7-i`、`m7-s`、`compass`、`guard`、徽章和章末的那几份、包体那份），模板动过要编一遍。

报告 `docs/delivery/dice-run/old-look-2-done.md`：每处一行，改了哪、图名、跑了什么、结果；没做成照实写。做完一处推一处，约 60 分钟内交完。
