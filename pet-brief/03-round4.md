# 第四轮公共部分（M4-i、M4-j、M4-k、M4-l、M4-n）
先读 `00-common.md`、`02-round3.md`（起步、怎么和网页比、规矩都照旧），再读自己那份。补充：
- 直接从最新的 `dice/pet-integ` 切；第三轮四支（按压、拎扔、小游戏、到站光圈）都已在里面。提交前再合一次最新的。
- `tools/run-assets/pet-props/` 的图现在分四个文件夹：`paper/` `snow/` `night/` 画在地上用，`pic/` 给按钮。取图走 `run-pet-mode/art.js src(art, 代号, 哪一套)`。
- 网页那边拍连续图：`run-pet-mode/test/` 和 `tests/playrun/pet/notes/m4-g-map.md`、`m4-h-map.md` 里写了前几位是怎么拍的，照用。
- 震动名字只用 `core/haptic.js` 的 `TABLE` 里有的，点一下用 `press`。
- 只跑和自己有关的测试：`run-pet/test`、`run-ground/test`、`run-pet-mode/test`、`run-pet-mode/games/extra-demo.js`，外加 `node chengyinhub-xcx/tests/playrun/pet/run.js`（7.4、8.1b、8.1c 三条原来就没过）。PR 里写清跑了哪几个、结果是什么；没跑写没跑。
