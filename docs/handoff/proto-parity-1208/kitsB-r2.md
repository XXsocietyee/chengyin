# proto/kitsB-r2-1208 — kitsB 跟进(#124 合入之后)

车道:kitsB · 分支 `proto/kitsB-r2-1208`(自 master `b333d3c5`)· 2026-12-08。上一份报告:`kitsB.md`。
仍然没有小程序侧截图(云端没有微信开发者工具);数值是照原型源码与 games-r2 热力图里量的。

| 项 | 原型 | 之前 | 现在 | 仍未完成(原因) |
|---|---|---|---|---|
| 整屏玩法底边距(react / shake / countdown / stopwatch,及安静 / 喊 / 输入 / 计步 / 走路的整屏档) | `.gk--full` padding-bottom 40px,量在 390×844 画框上(不另加安全区) | `安全区 + 77rpx`:有底部横条的机型上色块 / 圆钮整体高 34px(games-r2 `survival-default-react-start` 里色块 362–592 对原型 388–618) | `max(77rpx, 安全区 + 12rpx)`:横条 34px 的机型 = 原型的 40px;横条更高的机型仍让开它 | 「继续」等贴底按钮离横条区只剩约 6px(与原型画面一致);没有真机量过 |
| 检定 题目 | 内嵌卡有 `.gk__t`「翻过这道矮墙？」(原型 `title = k.title \|\| st.n.name`) | 没有题目行 | 内嵌卡加题目行 = 这一站的名字(`advancedPlay.node.name`,游玩页已有的数据);截图夹具给原型那一句;整屏那份不画 | — |
| 检定 三档都写 DC、掷前的 DC 刻度 | 三档各写 DC 8 / 12 / 16,刻度线掷前就在 | 只在回执后给亮着那一档写 DC | **没改** | 现有下发里没有:`pickJourneyCheck` 的题面只有 skill / tier / mods / 优劣势(`playkit-view.js` 注释写明「题面只搬公开面」),DC 只在 roll 回执的 `receipt.dc` 里;另两档的 DC 任何时候都不下发。要做得后端在题面加字段 |
| 检定 幸运值行 | 掷前就有「幸运值 3 点 · 失败可重掷」 | 回执后才有 | **没改** | 同上:`luck` 只在回执里(`playkit-view.js:442 / 485`),题面没有 |

验证见 PR 正文。
