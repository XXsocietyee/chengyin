# M4-a 阿蓬本体
分支 `dice/m4-a`。只能写 `chengyinhub-xcx/pages/playrun/components/run-pet/`（`API.md` 不改，`clips.js`、`space.js` 发现错可以改并在 PR 里说明）。

对应原型：`proto/run/site/pet.js` 的 `actor()`、`mount()`、`tick()`、`hop()`；`proto/run/src/buddy.js` 全部；`proto/run/src/run.css` 里 `.by-ok` `.by-bad` `.by-in` 那几段；`proto/run/site/pet.css` 的 `.pt*`；`proto/kinds/*/pet.js`（看各种题怎么传参数）。

要写的：
1. `actor.js`（纯逻辑）：现在是哪个动作、第几帧、叠化到哪；`act(name, ms)`、`pose(name, frame, {flip})`、到时间回待机、被打断。同一动作重复调不重头闪。
1b. `pets.js`：五个宠物的代号、名字、各自的默认句子（除阿蓬外先用同一套，句子里名字用 `{name}`）。
2. `sheets.js`：取图和放图。`loader` 从外面注入（微信里是 `canvas.createImage`，浏览器里是 `Image`），图的地址由 `resolve(pet, name, tier)` 给，不写死域名。**同时在用的图不超过两张**：正在播的和要换过去的；叠化完立刻放掉旧的（`src=''`、去掉引用）。待机是例外要不要常驻，你量过再定，但总数仍不超过两张。新图没到，停在旧动作的帧上继续播，不闪空、不跳位置。加载失败重试一次，再失败就停在待机。
3. `painter.js`：`paint(ctx, actorState, sheets, rect, {flip, squash, lean, hop, shadow})`。**run-ground 会直接 require 它**，在自己的画布里画阿蓬，所以不要依赖组件。先把这个文件和 `actor.js` 推上去，M4-b 等着用。
4. `mover.js`（纯逻辑）：`to({x,near})` 的加减速（照 `play3d.js` 第 73 行 `go()`）、选朝向（`space.heading`，170 毫秒内不来回换）、到了 resolve(true)、被打断 resolve(false)。run-ground 也用它。
5. `index.*`：`corner` 和 `quiz` 两种模式，一块小画布，尺寸只够装下它。气泡用普通文字和 view，不画在画布里；位置按 `box()` 算，320～430 宽都不盖住它的脸、不出屏；最长两行。
   - `corner`：右下角，`tuck(true)` 收到边上只露一点，点一下出来；点它发 `act {type:'pet.tap'}`；久不动会睡（照 `tick()` 的时间）。
   - `quiz`：`good()` / `bad()` / `gone()`，时间和动作照 `buddy.js`：答对从右边跑进来、欢呼、跳两下；试过才对就走进来点头；答错从底下探出半个身子垂着头，过一会儿自己缩回去；连着错两下只来一次；`hint:true` 时留下来等点；只剩一颗心换那一句。
6. `demo.js`：每个动作、每种模式、最长的一句、`reduced`。

算完成：node 里能证明 13 个动作两两切换（169 种）没有空帧、没有位置跳变，任何时刻在用的图 ≤ 2；来回换 30 次后图的数量不涨；快速连调 `to`、`good`、`bad`、`gone` 不留下没 resolve 的 Promise 和没清的计时器。
切图用 `/tmp/proto/proto/run/site/pet/*.webp`（每格 480×508）试，正式的两档尺寸在 `clips.js` 的 `TIER`；格子大小按图的实际宽度除以 8 算，别写死。图不提交。
