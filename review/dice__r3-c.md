分支：dice/r3-c　提交：5fff4d0ff7a412bc68ede48a0edbf4d8efd75462　PR：没有
结论：可以合（已经整个进了 `dice/dice-integ`；多出来的两个只是合并提交，试合以后净变化是 0，可以不用再合）
跑过：`git merge-tree` 对 dice-integ 7ec831a71 → 无冲突、净差异为空；run-die、run-ball 的测试在 dice-integ 上跑，全过。没跑：真机。

没有发现会出错的行为。看了 run-die 的 scene、die、play、glyph、digits：点数只从 `land(n)` 来；没有 WebGL 时步骤照走；显卡丢了换新画布、只补报一次 `done`；幸运 5 颗才转到金色那朵；离开时程序、贴图、网格全放，画布缩到 1×1，边长不超过 1365。
