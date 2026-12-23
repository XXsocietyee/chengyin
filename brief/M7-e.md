# M7-e 正文里的骰子 · `components/story-die/` · 分支 `dice/m7-e`
原型：`run.js` 的 `mid()`、`die()`、`epilogue`、`leaveChapter`；`dice.js` 的 `D20`；`run.css`、`echo.css` 里 `.dz-dot`、`.dz-die`、`.ec-d`。
只写 `components/story-die/` 和 `tests/playrun/m7-e/`。掷骰的大画面是 dice 组的，你只做故事正文里看得到的那几样：
1. **路上那一掷的入口**：指定那一段的句号换成一颗小骰子，跟在字后面，不换行、不撑高行距，点按区 ≥ 44px。点了发一次 `act {type:'open-roll', payload:{kind:'mid', from:{x,y,w}}}`，`from` 是它在屏幕上的位置，大骰子从这里长出来。点过就锁住，失败由页面把状态改回来。
2. **掷完**：同一个位置留下点数（赢、输、幸运三种颜色），后面接没过时的那句 `miss`，或者把支线放出来（`act {type:'side-ready'}`）。
3. **结尾那一掷的入口**：最后一章尽头的骰子，发 `payload:{kind:'end'}`。
4. 重进页面：掷过的直接是点数，没掷过的是入口。
5. 滑到它露出来那一刻发一次 `act {type:'mid-seen'}`，页面让宠物说那句话。
6. 示范：骰子自己歪一下再落回去，五秒没点再来一次。
`data = { kind:'mid'|'end', text, state:'idle'|'opening'|'done', die, miss }`；`die` 见共同约定，输赢只认它。静态小骰子的画法和 M7-d 的 `die-mini.js` 同一套，没推之前用替身。
测试：长短句尾、句尾是引号或叹号时的排版；连点只发一次；露出来只发一次；五种屏；四主题 × 五配色 × 入口／赢／输／幸运的截图和数字对比度。

补充（和 dice 组约定）：大骰子从 `from` 飞出、掷完再飞回 `from`，由 dice 组的 `run-duel` 画。所以 `state:'opening'` 期间你的小骰子要藏住但**位置照留**，正文不许重排；页面收到对方 `done` 以后才把 `state` 改成 `done`，这时再显示点数。`from` 取自藏住的那个占位，飞回时位置一样。
