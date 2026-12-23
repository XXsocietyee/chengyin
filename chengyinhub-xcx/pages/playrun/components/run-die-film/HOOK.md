# run-die-film 怎么接

放图的那颗，手机跑不动 WebGL 时用。方法、事件、点数的规矩和 `run-die` 一样。图和清单由 `tools/run-die-film` 出，格式以那边的 `README.md` 为准；清单先过 `node tools/run-die-film/check.js`。

## run-duel
`engine/stage.js` 已经接好，多收一样 `film: {pick, manifest, base}`；不给就和原来一样（平面的两颗）。
**还差外壳**：`run-duel/index.js`、`index.wxml`、`parts.js` 要打 `tools/run-die-film/duel-index.patch`（9 行）。`git apply tools/run-die-film/duel-index.patch`。没打以前，真机上还是换平面的两颗。
打完以后，总控在 `data` 里多给一样：`data.film = {manifest, base}`。`manifest` 是取回来的 `manifest.json`，`base` 是图片地址前缀，到 `<look>-<pal>/` 为止，例如 `…/playrun/die-film/v1/stardust-default/`。

- 换的情况：没有 WebGL、数字写不出来、画的时候出错、上下文丢了、平均一帧超过 40 毫秒。换了就记在 `pr-die-1`，这台手机下次直接用放图的。
- 换的时候先是平面的两颗顶着，新的二维画布一到马上换上放图的，不等手上停下来。点数、位置、幸运、换过的字都带过去，不再问服务器。
- 一块画布只能拿一种上下文，所以换一定要换新的 `<canvas>`。
- 图没来、下不来：代码画的那颗站着等，点数一到直接出结果。

## 自己接
```js
const S = createFlat({canvas, W, H, dpr, look, pal, reduced, clock, canvas2d, film: {manifest, base}});   // engine/flat.js，canvas 是 type="2d"
const die = makeFilm(S, {luck}), rival = restFilm(S, {n, d, x, scale});                                    // engine/film.js
```
- `S.gl` 一直是 `null`，`S.film` 是真。别的东西要画在同一块画布上：layer 写 `draw2d(ctx, view)`。只会画 WebGL 的 layer（输赢的光、尘土）自动不画。
- 单独一颗半路换：`engine/pick.js` 说该不该换，`engine/link.js` 换；样例看 `index.js` 的 `mount`。

## 单独放一颗
`<run-die-film show look pal reduced run="{{run}}" data="{{ {at:'mid', film:{manifest, base}} }}" bind:act bind:feel bind:done />`

`stub/`、`test/`、`demo.js` 不进包。
