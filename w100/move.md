# move：宠物模式搬进 subpackagePass（排最前，做好 base 先并）

先读 `common.md`（「目录不搬家」「包体」两条对你不适用）。你的支：`dice/pet-move`，从 `dice/base-11` 的 4186999af 切。
**只搬家，不改行为。** 用 `git mv`，别的支还在原路径上改，合的时候要认得出改名，所以搬过去的文件除了引用路径尽量一个字不动。

1. `chengyinhub-xcx/pages/playrun/components/run-pet-mode/` → `chengyinhub-xcx/subpackagePass/run-pet-mode/`。不开新分包，不加页面，不动 `app.json`，不改任何登记数。`subpackagePass` 现在约 910 KB，票夹进场和护照本来就要下它。
2. **留在骰子分包**的：`entry.js`（没有就按现状找入口那份）和 `panel-items` 同步引的 `art.js`、`lines.js`、`ink.js`，只留真有人同步引的那几份。
3. 分包之间不能互相 `require`。要跨包同步引的**纯算东西**，走 `scripts/shared-copies.json` 加 `scripts/gen-shared-copies.js --write` 生成副本，规范源留在骰子分包。凡是**存着东西**的（宠物大图的池子、`sheets`、`sky`、已经开好的画布、时钟、声音）不许抄第二份，由 `run-stage` 当属性传进去，不然内存翻倍。先列一张表：每个被引的文件是「纯算」还是「存着东西」，凭哪一行判断，写进 README。
4. `run-ground` 在 json 里写绝对路径 `/pages/playrun/components/run-ground/index`，加 `componentPlaceholder`；`scene-pic`、`run-pet` 等被它用到的组件同样处理。`run-stage/index.json` 里 `run-pet-mode` 改成 `/subpackagePass/run-pet-mode/index` 加占位，照 `run-passport` 那样。
5. 点宠物时包还没下到：0.6 秒内要有反应，先出骰子包里那只小宠物走上来，不能空屏；下载失败点一下能重来，照 `run-stage` 现在的 `broken` 那套。故事页空下来时提前下 `subpackagePass`（看护照现在怎么提前下的，照它，不多下一次）。
6. 测试、截图脚本、`ci/playrun-manifest.js`、`pages/playrun/story/host.js` 里写死的旧路径跟着改；测试文件搬不搬以现有清单认得出为准，条目一条不少。
7. 量三个数，搬之前、搬之后各一次，用同一种算法（微信上传会压缩，先用仓库现有的估法，写明是估的）：`pages/playrun`、`subpackagePass`、全部包合计。合计多出来的越少越好，每个副本多几 KB 列出来。单包 2048 KB 上限，两个包都不许超。
8. 检查：wxml/wxs 编译、`node scripts/gen-shared-copies.js`（不带 --write，应当没有差别）、run-pet-mode 和 run-stage 的全部测试、故事页接线的测试；四套各一张进宠物模式的图，和搬之前逐张比，像素应当一样；再给一组「包还没到」的连拍。

交付照 `common.md`，图和结果放 `chengyinhub-xcx/tests/playrun/w100/move/`。先推能跑的，再补图。
