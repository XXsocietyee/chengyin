# 第四轮公共部分（M4-i、M4-j、M4-k、M4-l）
先读 `00-common.md`、`02-round3.md`（起步、怎么和网页比、规矩都照旧），再读自己那份。三处补充：
- 切分支后先把 `origin/dice/pet-m2b` 合进来再动手（已经进了 `dice/pet-integ` 就不用）。提交前再合一次最新的 `dice/pet-integ`。
- `tools/run-assets/pet-props/` 的图现在分四个文件夹：`paper/` `snow/` `night/` 画在地上用，`pic/` 给按钮。取图走 `run-pet-mode/art.js src(art, 代号, 哪一套)`。
- 只跑和自己有关的测试：`run-pet/test`、`run-ground/test`、`run-pet-mode/test` 里动到的，外加 `node chengyinhub-xcx/tests/playrun/pet/run.js`。PR 里写清跑了哪几个、结果是什么；没跑写没跑。
