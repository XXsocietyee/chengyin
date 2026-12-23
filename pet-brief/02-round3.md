# 第三轮公共部分（M4-p、M4-g、M4-h 都先读这一份，再读自己那份）
业主再次强调：现在和网页差得还多，要做到一样，一处不漏。网页原版在 `origin/proto/dice-run` 的 `proto/run/site`（下面写作「网页」），要看的是 `play3d.js`、`pet.js`、`legs.js`。`00-common.md` 仍然有效，和这份冲突的以这份为准。

## 起步
```bash
git fetch --depth 1 origin proto/dice-run dice/pet-integ dice/pet-brief dice/m2-contract
git worktree add /tmp/proto origin/proto/dice-run
git checkout -B dice/<你的编号> origin/dice/pet-integ
git show origin/dice/pet-brief:pet-brief/web/serve.py > /dev/null   # 下面说的几个文件都这样取，放 /tmp/web/，不进仓库
```
## 怎么和网页比
`pet-brief/web/` 里有一套逐帧比对的办法：`serve.py` 把网页原版套上一个假时钟（`clock.js`），`plan.js` 是手势表，`plan-web.js` 用真的指针事件在网页上做一遍，每个时刻把画面取下来。小程序这边用 `run-pet-mode/test/` 里的假环境，在无头浏览器里跑真组件，做同一套手势、取同样的时刻。拼成「上网页、下小程序」的连续图，自己打开看过，差的地方先改再拍。浏览器一次最多开两个，用完关掉。
- 网页一进宠物模式常常正赶上它在刨东西，先让时钟走 9 秒，点它一下把东西收下，再走 4 秒，再开始做手势。
- 手势要像真手指：快速一甩至少连着 8 次移动，因为快慢是按最后 6 个点算的。
- 云端可能取不到五个宠物的图。取不到就用网页自带的阿蓬图，图上写明；另外四个由组长在本机看。

## 规矩
- 只改自己那份列出的文件和那几段。看到别处有错，写进 PR，不顺手改。
- **不许自己再建任何定时任务、复查任务、提醒**，也不订阅 PR。做完就停。
- 不改别人的测试来让自己通过；断言确实过时才改，写明为什么。测试没跑就写没跑。
- `run-pet-mode/index.js` 有四个人在改不同的段：每次提交前先把 `origin/dice/pet-integ` 最新的合进来，只动自己那一段，不重排、不格式化。
- 震动名字只用 `core/haptic.js` 的 `TABLE` 里有的（`press`、`hit`、`tick`、`win`、`lose` 等）。表里没有的发了等于没震。
- 边做边推。结束开草稿 PR 到 `dice/pet-integ`，第一行写 `STATUS: DONE` / `PARTIAL 还差…`，带上连续对比图（放 `chengyinhub-xcx/tests/playrun/pet/shots/<编号>-*.jpg`，每张 200 KB 以内），逐条写：网页怎样、现在怎样、还差什么。
