# run-die-film 怎么接

放图的那颗，手机跑不动 WebGL 时用。方法、事件、点数的规矩和 `run-die` 一样（`dice-iface.md` 第 4 节）。

## run-duel 换过来
```js
const {createFlat} = require('../run-die-film/engine/flat.js');            // 代替 createScene，画布是 type="2d"
const {makeFilm, restFilm} = require('../run-die-film/engine/film.js');    // 代替 makeDie / restDie（也以这两个名字导出）
const scene = createFlat({canvas, W, H, dpr, look, pal, reduced, clock, canvas2d, film: {manifest, base}});
```
- `scene.gl` 一直是 `null`。`run-duel/engine/stage.js` 里「没有 gl 就用 flatDie / flatRest」那一行，要改成 `scene.film` 为真时用这两个。
- `film` 不给，或清单里没有 `<look>-<pal>`，就是代码画的那颗，照样能玩完。`base` 是图片地址前缀。
- 别的东西要画在同一块画布上：layer 写 `draw2d(ctx, view)`，单位是页面像素。只会画 WebGL 的 layer 自动不画。
- 清单到了先跑 `require('./engine/art').check(manifest, 'stardust-default')`，回空数组才算合格。

## 该用哪一颗，半路怎么换
```js
const pick = createPick({store: {get, set}, onSwap: why => 换一块新画布重搭});   // engine/pick.js
pick.kind                          // 'gl' | 'film'，先看它决定画布 type
const S = createScene({..., onLost: () => pick.lost()}); pick.watch(S, clock);
const die = linkDie(makeDie(S, {luck}), {luck, hidden});                         // engine/link.js，外面一直拿着它
die.swap(o => makeFilm(新场景, o)); S.free();                                    // 新场景好了再叫；旧场景最后收
```
- 一块画布只能拿一种上下文，所以换的时候一定要换新的 `<canvas>`。样例看 `index.js` 的 `mount`。
- 换以前旧骰子照样往前走，点数、没回的 Promise、幸运、颜色、位置都带过去。对手那颗自己用 `restFilm` 重造。
- 太慢的线是 `pick.js` 的 `SLOW_MS`（现在 40，没有真机数字）。改了把 `KEY` 的号加一。
- 选择存在 `pr-die-1`：`gl`、`film:none|error|lost|slow`。

## 单独放一颗
`<run-die-film show look pal reduced run="{{run}}" data="{{ {at:'mid', film:{manifest, base}} }}" bind:act bind:feel bind:done />`，和 `run-die` 的组件一样，自己会换。

`stub/`、`test/`、`demo.js` 不进包。
