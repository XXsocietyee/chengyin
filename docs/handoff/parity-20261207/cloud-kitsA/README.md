# cloud-kitsA · 原型参考截图(问答 + 推理 9 个玩法)

由 `prototype/web/mp.html`(origin/design/prototype-web)在 390×844、`OVR={style:null,pal:null}; startGame(GAMES[0])`(一猫三主 · 星尘 · 默认)后经设置面板「玩法」同一入口 `tryGame(key)` 打开,Playwright 截图。
文件名 `proto-<原型 key>-<状态>.jpg`:g0 = 初始;opt1/sel = 选中;bad = 判错;ok = 判对瞬间;won = 判对 750ms 后收起;end = 分支结局;link = 连上一条;one = 放进 / 换掉一项。

| 原型 key | 小程序组件 | DevTools 状态 |
|---|---|---|
| qaPick | playkit-qa(mode=pick) | 玩家页故事流内嵌选项题 |
| qaText | playkit-qa(mode=type) | 内嵌文字题 |
| music | playkit-qa(pick + audioUrl) | 内嵌听歌识曲 |
| hangman | playkit-hangman | 内嵌逐字猜词 |
| branch | playkit-branch | 居中弹窗分支 |
| sort / match / classify / barter | playkit-sort / -match / -classify / -barter | 内嵌 |
