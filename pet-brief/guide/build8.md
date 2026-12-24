# 24 号：把宠物组剩下的几支叠到第 7 包上，凑 build-8（小程序）
从 `dice/pack-7`（b39fb504，真机现在在测的那包）切 `dice/merge-pet-8`。一支一支合，每合一支就跑相关测试、推一次，别攒着。只解冲突、改对不上的测试，不加新功能，不顺手改别的。

## 按这个次序合
1. `dice/merge-pet-67`：`merge-pet` 到 44ff0fddc 的三处补丁、`dg-wait` 到 cd2b37fce。`run-ground/scene.js`、`dice-plain.js`、`run-stage/index.js` 以 pack-7 的为准（base 解过）。
2. `dice/dg-gear`（48，含 `dg-petmode`）：开设置、背包、状态卡，宠物模式停在后面不换页。历史对不上，共同点是 209ab5503，会有十几处冲突：`run-pet-mode/index.*`、`run-ground/*`、`run-hp/*`、`pages/play/index.wxml/.wxss`、`dice-top.wxml`。先读它的 `docs/delivery/dice-run/gear-patch.md` 和 `dg-petmode`（#909）、`dg-gear`（#918）的 PR 正文，弄清每处要的是什么再解，两边的功能都要留。
3. `dice/dg-letter`（输赢大字四套材质、65 宠物不出屏）：最新头还在动，合的时候取当时的头，合完记下提交号。
4. `dice/dg-scene`（#912，宠物模式站在场景图上）：最新头，同上。`run-ground`、`pic.js` 以 pack-7 里 `scene/mp` 较新的写法为准。
5. 物理和落地那两支（`dice/dg-heft`、`dice/dg-thud`）这一趟**不合**，等点头。

## 两条测试要改（定了：测试改，行为不动）
业主的规矩是 30 秒以内一律不许放弃：请求断了，骰子接着滚，隔 2、4、8 秒重读，没掷就用同一个编号补发；满 35 秒才出「再试一次」。
- `tests/playrun/story-page/tap.test.js:37`：断了以后按钮仍是「等着」，再点只晃一下、不多发；到点补发的那一次参数和编号与第一次一字不差；一直不好，满 35 秒才换成「再试一次」；离开以后不再写（这句留着）。
- `tests/unit/tap-feedback.test.js:186`：同一条规矩，`netFail` 之后 `act.start` 仍是 `wait`，用假时钟走到 35 秒才是 `again`；`c.stop()` 后清空（留着）。
改了以后故意把补发的编号换掉，要能红。

## 检查
- 每合一支：`run-pet-mode、run-ground、run-duel、run-die、run-die-film、run-stage、run-hp、run-win`、`tests/playrun`、提到掷骰的 `tests/unit`、wxml 节点数、体积三条，和 `dice/pack-7` 原样对照，只报新红。掷骰分包已经约 2026 KB，上限 2048：合完量一次，超了先告诉我大在哪，不许调上限、不许加白名单。
- 出图：四套 × 宠物模式、宠物模式开着设置、赢、输、分点，各一张，和 pack-7 并排，每张自己打开看过。放 `docs/shots/guide/24/`。
- 根目录任何「先读-*.md」合完去掉。

第 1、2 步合完 30 分钟内先推。草稿 PR 目标 `feat/dice-run`，标题「[merge-pet-8] 宠物组第 8 包」，第一行 STATUS，写清每支合到哪个提交。测试没跑就写没跑。
