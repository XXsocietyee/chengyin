# 护照组件整块挪进 subpackagePass（最前，包等着它）
掷骰分包并进题和故事页以后 2079 KB，超过微信一个分包 2048 KB 的上限，第 8 包出不来。只做「挪」，不改样子、不改内容。
分支 `dice/passport-move` 已开好。**动手前先并 `origin/dice/base-9`（9209735f，四套护照的新内容都在里头），再读 `artifacts-move/LEAD-1240.md`。** 第 9 包等着它。

1. `pages/playrun/components/run-passport/` 整个 `git mv` 到 `subpackagePass/run-passport/`，**一定用 git mv、第一笔只改名不改内容**，这样别的支后面能直接并进来。第二笔再改路径。
2. **不加页面**，`app.json` 的 pages 不动。`skins/passport*.js` 五个只有护照用的，也 `git mv` 过去；别处还有人用就写明是谁，留在原处另带一份。
3. 普通分包之间不能同步 require。它现在要的外头的东西：`core/{assets, base-behavior, canvas, clock, die-mini, tint}.js`、`skins/index.js`、主包的 `utils/geo.js`（主包的可以照旧 require）。每一样先看能不能由总台当参数传进来；要不到的才带一份副本，副本放 `subpackagePass/run-passport/lib/`，并写一条单测：副本和原件逐字节一样，谁改了一边就红。`skins/index.js` 会牵出四套全部配色，别整份带，只取护照要的几项。
4. `run-passport/model.js` 总台要用，**留在原处**（`pages/playrun/components/run-passport/model.js`）；护照里也要用它的，由总台把算好的结果传进来，或带副本加同样的逐字节单测。
5. `wxss` 的 `@import`、`index.json` 的 usingComponents、测试和截图脚本里的路径一起改。原处不留旧文件（除了 model.js）。
6. playrun 那头的占位、`componentPlaceholder`、一进游戏就预下载、没下完时票夹和结局照旧等，由 base 接；你在 `BOOK.md` 开头写清：组件的新路径、怎么引、什么算下完了。为了测试跑得通，可以在自己这支里先接一个最小的，单独一笔，标题写「给 base 换掉」。
检查：`tests/playrun` 里护照相关的、`tests/unit` 里提到 run-passport 的、静态门、`scripts` 里算分包大小的那条；四套护照从出现到清点，和挪之前逐点比差 0（每套 6 格）；算出挪前挪后两个分包各多少 KB。
先推能并的一笔，**25 分钟内**，标题写「给 base：挪好」，不用等逐点比；比完再推一笔结果。
