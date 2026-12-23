# M4-b 地面
分支 `dice/m4-b`。只能写 `chengyinhub-xcx/pages/playrun/components/run-ground/` 和 `tools/run-assets/pet-props/`。

原型用三维库画脚下那块地。小程序**不用三维库**，改用二维画布，外观对着跑起来的原型一比一做。对应原型：`proto/run/site/play3d.js` 开头的 `GROUND` 四种地（纸、石板、雪、太空）、`BY`（主题对应哪种地：paper→纸，stardust→太空，survival→雪，cyber→石板）、`mount()` 里画地、灰尘、脚印、影子、扬尘的部分、`petBox()`；`proto/run/src/dice.js` 开头和 `proto/run/src/stage.js`（掷骰时地面怎么来、怎么走）；`proto/kit/mat.js`（纹理）。

要写的：
1. `ground.js`：`paintGround(ctx, view, theme, t, camera)`。地面有透视，走动时纹理往后退（相机往前走，不是阿蓬原地踏步）。纹理先在离屏画布里做好一次，不每帧重算。上缘自然融进故事页的底色，看不出一条边。
2. `themes.js`：四种地 × 五种配色（default、red、yellow、blue、white）的颜色。先看 `skins/` 有没有；没有就从原型取值放这里。五种配色的取值看 `proto/run/src/skin.js` 和原型里换配色后地面变成什么样。
3. `fx.js`：脚印、影子、扬尘、雪和星点。数量上限写成常量；`reduced` 时全部不动。
4. `things.js`：在地面上放一张图（东西、球、饼干），给 `{x, near, img, scale}`，按远近排前后，画影子。宠物模式要用，接口写在文件头。
5. `index.*`：组件，方法和 `run-pet` 完全一样（见 `run-pet/API.md`），内部用 `run-pet/` 的 `actor.js`、`mover.js`、`painter.js`、`sheets.js`。这几个文件由 M4-a 写，开工时先 `git fetch origin dice/m4-a` 看有没有；还没有就先做 1～4，用原型的切图直接画一帧顶着。**整个组件只有一块画布**，地面和阿蓬都在里面，只盖地平线以下加上它的头那一块，长边不超过 1365 像素。镜头 `duel`（掷骰）、`free`（宠物模式）、`arrive`（到站）三种，切换时平滑移动。气泡规则同 API.md。
6. `tools/run-assets/pet-props/`：一个脚本，用无头浏览器打开原型，把 `PLAY3.pic('o'|'p'|'c', 名字)` 的每一样（名字见 `proto/run/site/legs.js` 的 `ON`、`PN`、`CN`）存成带透明的 webp，和一份 `list.json`（名字、中文名、宽高、字节数）。大件长边 480，小件和纸 240。总共不超过 700 KB。图可以提交在这个目录，不放进小程序包。
7. `demo.js`：四种地 × 五种配色 × 三种镜头，阿蓬站在 near 0.3 / 0.6 / 1。

算完成：四种地和原型同一状态并排截图，构图、明暗、颜色对得上；每帧绘制在无头浏览器里平均 ≤ 4 毫秒；`reduced` 不动；`space.toScreen` 算出来的脚和画面上的脚差不超过 1 像素；停下以后不再重画。
