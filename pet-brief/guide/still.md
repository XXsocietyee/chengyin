# 落定不晃、等的时候不抖（业主 12-24 真机提的，每个代理都守）
原话：after making a selection, elements tend to wobble from side to side.
- 等服务器回话时，东西的位置一点不动：稳稳按住。0.6 秒还没回，只做很慢的明暗呼吸。不许有 `Math.sin(t*大数)*小数` 这种抖。
- 落定一次到位：阻尼比不低于 0.9，过冲不超过 2%，0.35 秒内停死，停了以后一个像素都不动。`exp(-at)·cos(bt)` 这种来回摆的换掉。
- 答错、掷输不整屏左右晃。
- 示范动作最多两次，碰过就再也不出。
- 这几样不算晃，照留：宠物自己的呼吸和走动；球、骰子还在空中飞和在地上弹（停下来以后不许再颤）；拎着、摇着时跟手的摆；心在跳（原地变大变小，不左右）。
- 规则、判分、随机、送给服务器的东西都不改。
分点那屏：把手、三颗图形、条落定都照这条。骰子等服务器时可以在手里翻，不许抖着等；停下后不颤。

## 8 号 · 查一遍再改，分支 `dice/dg-still`，从 `dice/m4-w` 切
1. 八样小游戏（`run-pet-mode/games`、`run-pet`、`run-ground`、`run-ball`）和掷骰（`run-duel`、`run-open`、`run-feel`）逐个查：弹簧、`sin`、`cos`、`exp(-`、`shake`、`quake`、`spring`，列成表：文件和行、现在怎样（阻尼比多少、摆几下、多久停）、改成怎样，或为什么留。放 `docs/delivery/dice-run/still-table.md`。`run-points` 归 1 号，不碰。
2. 改。`run-duel`、`run-open`、`run-feel` 正有别的分支在动（`dice/dg-shake`、`dice/dg-verdict`）：这三个目录的改动单独一条分支 `dice/dg-still-duel`，从 `dice/dg-verdict` 切、并进 `dice/dg-shake`，只改弹簧和抖那几行。
3. `core/`、`skins/` 归 base，要改的写成补丁放表里，不自己动。
4. 测试：落定以后逐帧取位置，连取 3 秒，横向变化为 0；等服务器 0.1 秒和 3 秒各一次，等的时候位置不变。把旧的那种弹簧放回去，测试要会红。
5. 网页同一处（`proto/run/src`、`proto/run/site`）对照列在表里，不改网页。
草稿 PR 目标：`dice/m4-w` 和 `dice/dg-verdict`。
