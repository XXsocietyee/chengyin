# m3-a 骰子 · 只能写 `chengyinhub-xcx/pages/playrun/components/run-die/`
原型：`proto/run/src/die.js`（全部）、`skin.js`（二十套配色）、`proto/run/site/play3d.js` 的镜头（`EYE`、`f`、`proj`、`spawn`）。
**另外三个代理等着你的场景，先做第 1 步，15 分钟内推上去。**

1. `engine/view.js`、`engine/scene.js`、`engine/die.js` 的外壳：形状完全照接口文件第 2～4 节，先能画出一颗静止的骰子。推。
2. 用原生 WebGL1 重写外层，着色器和数字贴图照搬：二十面体网格、`OES_standard_derivatives`（没有这个扩展要有退路）、数字贴图用二维画布生成一次。不带 three.js。
3. 拎、转、甩、滚、撞、停照搬 `sim / launch / judge / seek / rollBody`。原型是先知道点数再滚；这里要改成**先滚，点数后到**：`throw` 时不知道点数，`land(n)` 到了再朝它减速，靠换等价编号对准，不许最后硬扭。10 毫秒就到和 6 秒才到都要自然。`abort()` 停回手里。
4. 幸运 0～5 颗：1～N 那几面亮，颜色由暖到亮，只有满 5 颗是金色；`luck(0,{burn:1})` 一次烧光。
5. `restDie`（阿蓬那颗）、`face`（换字，能显示 21 以上的合计）、`glow`、`heat`、`at`。
6. `index.*` 是单独能用的骰子组件，`demo.js` 给出每个状态。

算完成：
- node 里 20 个面 × 每面 50 次共 1000 次：`land(n)` 之后**从最终朝向反算出来**朝人的面等于 n，1000 次全对；反算要独立写，不许直接返回 n。
- 停下的位置都在画里，左右留 12 像素，不压到阿蓬那颗。
- 每帧计算（不含绘制）在 node 里平均 ≤ 2 毫秒；一把的预计算不能一次卡超过 16 毫秒，要分帧做。
- `free()` 之后没有剩下的定时器、贴图和程序对象。连建连拆 30 次不涨。
