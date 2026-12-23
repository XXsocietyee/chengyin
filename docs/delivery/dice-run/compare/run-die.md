# 网页对照表 · run-die（骰子）

原型 `proto/run/src/die.js`、`skin.js`，小程序 `components/run-die/`。

| 网页元素 | 原型 | 小程序 | 做到没有、差在哪 |
|---|---|---|---|
| 二十面体、编号、1～5 围成一朵 | `die.js:9`–`27` | `engine/geom.js` | 齐 |
| 刚体、磕地、碰边、那点不平 | `die.js:33`–`49` | `engine/sim.js` | 齐 |
| 力气决定抛多高、转多快 | `die.js:55` | `engine/roll.js` `launch` | 齐 |
| 能停的地方、不压对手 | `die.js:60`、`:183` | `sim.js` `spot`、`roll.js` `field` | 齐 |
| 先算好再放 | `die.js:71`、`:186` | `roll.js` | 有意不同：松手时还不知道点数，先滚着，点数到了从磕地那一下接上去 |
| 编号换一套等价的，不硬扭 | `die.js:194` | `roll.js` `lock` | 齐 |
| 翻最后一条棱时放慢 | `die.js:198` | 同上 | 齐 |
| 倒角、棱、角 | `die.js:86` | `engine/body.js` `geo` | 齐 |
| 数字的样子：星尘、城市圆体，末世窄体 | `die.js:76` `FONT` | `engine/glyph.js` | 同一串字体名。iPhone 上取到的是同一种；安卓和这次截图的机器没有圆体，和原型在同一台机器上一样 |
| 数字的样子：纸本霞鹜文楷 | `die.js:76`、`index.html:2191` | `engine/digits.js` | 齐。0～9 的轮廓 3.7 KB，直接放在代码里，不用下载；逐点和浏览器画的比过 |
| 6 和 9 的脚线 | `die.js:81` | `glyph.js` `bar` | 齐 |
| 刻痕、透光、四种肚子里的光 | `die.js:93`–`141` | `engine/shader.js` | 齐 |
| 地上的影子和漏光 | `die.js:143` | 同上 `GV/GF` | 齐，影子色跟配色走（`stage.js:48`） |
| 颜色、看不清就推深推浅 | `skin.js:204`、`:227` | `skins/index.js` `dieLook` | 齐，走底座 |
| 幸运 1～5 颗：越来越暖，满 5 颗才是金 | `skin.js:226`、`die.js:153` | `body.js` `setLuck` | 齐，0～5 并排看过 |
| 纸本满 5 颗，金边有碎点 | `die.js:116` | `shader.js` | 原型也有，照旧 |
| 幸运烧光 | `die.js:166` | `setLuck(0, {burn})` | 齐 |
| 数字换一个：边沿烧化再长出来 | `die.js:168` | `morph` | 齐 |
| 输赢的颜色从数字往外漫 | `die.js:170` | `tint` | 齐 |
| 落定后一盏一盏亮 | `die.js:178` | `light` | 齐 |
| 拎着：皮筋吊着、停手还晃 | `die.js:222` `carry` | `die.js` `pull` | 齐 |
| 对手那颗：蹦、滚出新数 | `die.js:249` `rest` | `restDie` | 齐 |
| 对手那颗压灭 | `win.js:181` | `restDie.dark` | 齐 |
| 对手那颗被推过来 | `win.js:255` | `restDie.place` | 齐 |
| 自己抬一下（业主追加，原型没有） | — | `hint(p)` | 几秒一次由 `core/nudge.js` 数 |
| 减弱动态 | `still` | `reduced` | 齐：不滚，直接是结果 |
| 声音 | `SFX.play('die')` | — | 先不做 |

落点：20 个面各 50 次，单独一颗和接成以后各跑一遍，朝人的面都等于给的数；点数晚 0、0.3、2、7.9 秒，重掷，减弱动态都在里面。
