# 支线、下一章 · 接线

**放哪里**：故事流（`.chfull__scroll` 的 scroll-view）里，不用再包边距。支线放在路上那一掷后面；带 `way` 的那一个必须是 scroll-view 里最后一个东西，后面不留垫高，它靠最底下那条线判断「滑到底」。可以同一章放两个实例，一个管支线，一个管 `way`。

**传**：`look` `pal` `reduced` `run`；`font` = 手写字体名，`wx.loadFontFace` 成功以后才传，`scopes` 要带 `native`，没装好传空。
`data = { title, lines, gift, state: 'idle'|'opening'|'done', said, way }`；`fresh: true` = 刚赢来，一句一句浮上来，恢复进度时不传。接服务器的 `side`：`title` `lines` `gift` 照抄，`done` 为真就是 `done`；`said` 取 `echo` 里 `stop` 为 0 的那句，支线不是剧情选择时改传 `answer`。`misses`、`clean` 同 `story-echo/HOOK.md`。
`way = { kind: 'next'|'fin', k: '第二章 · 主题名', title, hold }`；这一章还有玩家看得见、没做完的站就不传 `way`（藏起来的站不算）；任何半屏、弹层、题目开着时 `hold: true`。没有 `title` 就不显示也不走。最后一章的尽头不归这里：不传 `way`，放 `story-die` 的 `end`（见它的 `HOOK.md` 第 3 条）。

**收**：
- `act {type:'open-question', payload:{where:'side'}}`：把 `state` 改成 `opening`，打开 `q-story`。失败改回 `idle`；做完写入 `said` 并改成 `done`。
- `act {type:'next', payload:{kind, from}}`：`next` 换章，`fin` 去纪念卡。`from = {x,y,w,h,fs}` 是名字此刻在屏幕上的位置，可能是 `null`。没走成不用重置，离开底部再回来、或再点一下就会再发。
- `feel {name:'press'}`；支线在眼前做完时 `feel {name:'cheer'}`；`done`：支线做完、手写字也画好了，报一次。

**名字走到下一章标题**（`carry.js`）：
1. 收到 `next` 记下 `from`，换章，关掉新一章标题自己的入场。
2. 量 `.chh__t` 的 `to = {x, y, fs}`。`seen(from, {h: 窗口高})` 为假就直接显示。
3. 在 `MS`（760）毫秒里每帧 `css(carry(from, to, 已过时间 / MS))` 写进标题的 `transform`，`transform-origin: 0 0`。Skyline 用 worklet 驱动时把 `carry` 的结果先按 24 格算好再插值。
4. `reduced` 不搬。换章时不放 `chapter-dissolve` 和章节门，否则两段转场叠在一起。

**要别人配合的**
- 底座：`skins/table.js` 纸本 blue 的底色和故事页 `look-tokens.wxss` 的 `#B08C62` 不一样。这里先按故事页的量，写在 `model.js` 的 `GROUND`；`table.js` 改好以后删掉它。
- 故事页：「第 N 章」这行取 `skins` 的强调色（末世是橙），下一章自己的 `.chh__k` 取 `--lk-a`（末世是紫），换章时颜色会变。
- `story-ending`：「收下」那一行的字号、折行取自它的 `model.js` 的 `last()`，它改了这里跟着变。位置还差一步：网页四套主题停稳后这一行正中都在 844 屏的 630，这里已经是；`last()` 的 `base` 用屏高的 0.27，算出来是 588，高了 42px。它把 0.27 改成 0.2204，两行就重合。
- `fin` 要放在 scroll-view 最底下，scroll-view 的底边就是屏幕底边，位置才准。

**可选**：scroll-view 的滚动回调里叫 `selectComponent('#…').moved()`，手还在动时会重新数停稳；不叫也能用。
