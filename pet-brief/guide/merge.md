# 15 号：把宠物组的支并成一支 `dice/merge-pet`
从 `dice/merge-a`（并-甲，#893）最新头切。按这个顺序合进来，全部用 merge 提交，不压扁、不重写历史：
`dice/dg-shake` → `dice/dg-verdict` → `dice/dg-duel` → `dice/dg-hp` → `dice/dg-points` → `dice/dg-bubble` → `dice/ai-mp` → `dice/dg-still` → `dice/dg-fast` → `dice/dg-fit`。后面几支已经含了前面的一部分，先用 `git merge-base --is-ancestor` 看，含了就跳过。`dg-fit` 还在做，先合它现在的头，收工前再合一次；16 号的 `dice/dg-light`、17 号的 `dice/dg-scene` 交了也合进来。

合冲突的规矩：
- 分点那屏的图形和条，以 `dg-points` 的 `run-points/engine/solid.js`、`glyph.js`、`dust.js` 为准（整块实色、一道高光）。恢复球、扣点、答对那几处都从这一份取，别留第二份。
- 画布倍数以 `merge-a` 的 `utils/canvas-scale.js` 为准，各支里自己写的 `Math.min(dpr, …)` 改用它。
- 骰子的着色和大小以 `merge-a` 里的为准；引导、较量、赢输的动作以 `dg-duel` 为准；气泡的量字、拆句以 `dg-fit` 为准；落定不晃以 `dg-still` 为准。
- 两边都有道理、合不到一起的，不要挑一边扔掉：写进 PR，标出文件和行，继续合别的。
- 不调高任何登记数、不加白名单、不删测试。
- 只有 base 能改 app.json、project.config.json、pages/play/index.*、app.js、core/、skins/、run-stage。我们的支里带来的这类改动（`skins/bubble.wxss`、`core/pet-words.js`、`core/hp.js`）照合，别的新增改动写成补丁放 `docs/delivery/dice-run/`。

合完在自己机器里跑，每样分开并行，把通过数、失败数、失败的名字写进 PR：
- `chengyinhub-xcx/tests/playrun/` 全部，和 `pages/playrun/components/*/test/`、`pages/playrun/core` 的测试
- `m7-aa/same.test.js`、每屏先后那几份、护栏那几份、按钮按下那份
- 546 份模板编译那份
红的先在 `dice/merge-a` 上跑同一份：那边也红就写明「原来就红」，不修；是我们带来的就修好。
**不要派 GitHub 上的整套检查**，那由 base 派。

分步推：每合一支推一次，别等全合完。开一份草稿 PR，目标 `dice/merge-a`，标题「[并-乙] 宠物组合成一支」，开头写 `STATUS:`。做完写 `STATUS: 可以交 base`，附一段：带来了什么、四套各一张分点和赢的图、没验的。
