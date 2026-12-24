# r7-jia 量字、比图用的脚本

只给复查用，不进包。`DICE_SHOT` 指到 `chengyinhub-xcx/scripts/dice-shot`；`<站>` 是网页的 `proto/run/site`。

- `node scan.js <站> <出图目录> [主题/配色,…]`：二十套配色走等你扔、递纸条、分点，每屏拍一张有字的、一张字透明的；`node ball.js <站> <目录> <配色> ink` 同样量恢复球。`python3 ctab.py <目录>…` 出对比表，`hollow.py` 量空心。
- `node back.js <站>`：每一步按一次返回，看回到哪、算没算。
- `node edge.js <站> 主题/点数/横甩`：停稳以后骰子外沿离屏边多少。`still.js`：推近时顶上那几样动没动。`bub.js`：三种宽度真画出来的每一行。
- 并排图用 `dice/r6-duel` 的 `run-open/test/kit/film.js`、`run-duel/test/film.js` 和 `pin.js`，改前的小程序是 `c4b2fc055`，改前的网页是 `a33f66d32`。`ballm.js` 是恢复球小程序那半边，`sheet.py` 把几张原尺寸的图左右接起来，不缩。
