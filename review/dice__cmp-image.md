分支：dice/cmp-image　提交：fb1887e62b3128b7d42003a7752031ed0f473e6c　PR：#643
结论：可以合（这次的增量没有新错；下面第 1 条是选图组件原来就有的，要在 `dice/questions-integ` 合进 `feat/dice-run` 之前改掉）
跑过：`m5-4/image.test.js` → 15 项都过；`m5-4/wire.test.js` → 7 项都过；`m5-0` 的 machine / payload / pet / shell / side 五份 → 37、10、10、31、7 项全过；和 `dice/questions-integ` 试合并 → 无冲突
没跑：`cmp-image/six.js` 没重拍，只看了提交里的图；真机、微信开发者工具

### 1. [严重] 选图题有 5～6 张图时，只画前 4 张；正确的在第 5、6 张就做不完（原来就有）
- 位置：`chengyinhub-xcx/pages/playrun/components/q-image/engine/run.js:19`（`Math.min(4, options.length)`）
- 触发：发布一道 6 张图的选图题。后端允许：`AdvancedGameConfigValidator.validateQa` 写明每个选项都有图时可以到 6 张。外壳照样选中 `q-image`，但屏上和读屏按钮都只有 4 张。选项由服务器洗牌，正确的那张大约三次里有一次不在屏上，怎么圈都错，掷骰的局每次还扣一颗心。
- 应该：5、6 张都摆出来；着色器一时放不下，就在 `contract.kindOf` 里让 5 张以上退回现有组件，不能悄悄少画。
- 证据：6 张图的题 `kindOf= image 下发 6 张`；`读屏圈第5张后 ph= play 画了 4 张`；重进时正确的是第 5 张：`Cannot read properties of undefined (reading 'w')`。PR 正文「未验」里也写了「组件现在最多 4 张」，但没列成要改的。
- 把握：跑出来的

### 2. [一般] 没交上以后，判错的结果才到：画面不动，外壳要等 6 秒才说话（原来就有，记后补）
- 位置：`q-image/engine/model.js:269`（只认 `wait`，不认 `off`）
- 触发：圈好以后超过 8 秒没回应，外壳显示「再交一次」；这时判错的结果到了。圈一直松着口，不碎、不发 `settle`；外壳进 `wrong` 后只能等 6 秒兜底（`q-shell/machine.js` 的 `wrongMax`）才显示那句话。
- 应该：`off` 时收到判错也照样演错，并发一次 `settle`。连线已经这么做。
- 证据：脚本输出 `选图 off 后收到判错：ph= off settle 次数 0 圈还在= 1`
- 把握：跑出来的

### 到代码里核过的说法
- 「停 0.55 秒再示范」：`model.js` 的 `shown + 0.55`，对。
- 「镜片最高 78」：`index.js` 的 `SKY = 78`。画布变高以后仍走 `sizeCanvas`，单边不超过 1365，对。
- 手的感应区跟着画布往上伸，盖到题面那一带；题面层级更高（`qs__q` z-index 2，题组件 1），长题面照样能滚，返回和提示照样能点。只读了代码。
- 末世「答错」那张图：碎块、裂缝、压暗和网页一致；掉心、气泡高低这两处差别，正文如实写了。

### 待核实
- 真机上 WebGL 画布最大约 1.8 倍，低端安卓的帧数没验。
