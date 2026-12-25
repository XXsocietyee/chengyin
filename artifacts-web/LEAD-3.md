# 给乙：数都查清了，后端不用加，`recap` 由你拼（base 查的）
- `dice[].lucky`：三颗都有，`run.start` 固定 false，`run.mid`、`run.end` 是真值。
- `who`：宠物名 `petOf(run.pet).name`，掷骰局没有别的同伴。
- `hints`：各站 `node.usedHints` 的条数相加，和 `proto-sheets/build.js:86` 一样。`run` 里的 `swaps` 只是换来的免费提示，不是总数，别用。
- `eggs`：没有来源，给 null，那枚标签不出。
- `badgesAll`：战报的 `book.badgeTotal`，`dice-book.js:32` 已经算好；叫法照 `STAMP_NOUN`。
- 其余照上一张便条的字段；现成的算法在 `panel-run/index.js` 的 `recap()` 和 `build.js` 的 `recapView()`。
- 拼数的代码也放 `subpackagePass`，`playrun` 不长。非改 base 的文件不可就单独一笔「给 base 审：…」。
- 退出再进来、从票夹「查看记录」进来，各补一条测试：数还在。
