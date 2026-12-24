# size-11：`pages/play` 从 1953 KB 减到 1850 KB 以下

起点 `dice/base-11`（7e248908 或更新），在支 `dice/size-11` 上做，只推这一支。小程序在 `chengyinhub-xcx/`。

现在 `pages/play` 按仓库里测试的算法是 1953.2 KB，自己的上限 1950，目标 1850。看 `tests/unit` 里算体积的那几条（「主包与每个分包 est ≤ 1950KB」「pages/play 留出 ≥ 25KB 余量」「全部包合计 est」「主包静态资源与源码总字节不超过棘轮基线」），用它们的算法量。

规矩：不调上限、不调基线、不调登记数、不删功能、不降画质、画面不变。注释和提交说明用中文、中性。仓库公开，不写密钥、地址、真实路线文字。

做法按这个次序找：
1. 没有任何地方用到的文件、样式类、函数、图片（要证明：全仓搜引用，包括拼出来的路径和类名；拿不准的不删，写进报告）。
2. 只有点开以后才用的整块代码，搬到 `pages/playkit`，照现成的 `pages/playkit/utils/any-pass.js` 那种按需取的写法。普通分包之间不能同步 require；副本用 `scripts/shared-copies.json` 和 `scripts/gen-shared-copies.js --write`。别的分包也不能因此超 1850。
3. 大注释不算进包的先查清楚算不算，不算就别动。
4. 图能换更省的写法且逐像素看不出差别的（手机上包里自带的 webp 画不出，不许换成 webp）。

不碰：`dice-next.js`、`dice-seat.js`、`story-tail.js`、`dice-*.js` 里宠物组正在改的逻辑（只许整块搬，不许改行为）。`pages/play/index.wxml` 要保持 1942 个换行。

每搬一块：相关测试跑过再推一笔。报告写 `docs/delivery/dice-run/size-11-done.md`：每笔减了多少、现在每个分包多少、跑了哪些测试、结果。约 50 分钟内交。
