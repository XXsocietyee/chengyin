# M4-a 网页对照表

网页文件都在 `proto/dice-run` 的 `proto/run/` 下，小程序文件都在 `pages/playrun/components/run-pet/` 下。

| 网页元素 | 出处 | 小程序 | 做到 | 差在哪 |
|---|---|---|---|---|
| 13 个动作、帧率、往返、140 毫秒叠化 | `site/pet.js:3`、`:16` `actor()` | `clips.js`、`actor.js`、`painter.js` | 有 | 网页图没到先换成待机；这里停在旧动作接着放。`talk` 改成往返播放（`clips.js` 已定） |
| 图全部常驻 | `site/pet.js` 末尾预取 | `sheets.js` | 换了做法 | 最多两张在用，待机不常驻；换动作时才取下一张 |
| 右下角站位、影子、点它 | `site/pet.css:1`～`:6` | `core.js` `home()`、`index.*` | 有 | |
| 进场走 1.4 秒、打招呼 | `site/pet.js` `mount()` | `core.js` `enter()` | 有 | |
| 收起来只露一点、箭头钮、横划收起 | `site/hands.css:147`、`:148`、`pet.js` `mount()` | `core.js` `tuck()`、`index.wxml` | 有 | 收起后能点的范围放大了，好点中 |
| 22 秒不动就睡、点醒说一句 | `site/pet.js` `tick()` | `core.js` `step()`、`wake()` | 有 | 组件看不到页面别处的手指，翻页、点别处时要页面调 `act('idle')` |
| 滚动时跟着走 | `site/pet.js` `tick()` | `act('walk', 420)` | 要页面调 | 组件不知道页面在滚 |
| 离下一站近了嗅、到了欢呼、半路说话 | `site/pet.js` `tick()` | 句子在 `pets.js`（`near` `here` `walk`） | 要页面调 | 组件没有距离数据 |
| 角落里答对欢呼、答错难过、给提示 | `site/pet.js` `tick()`、末尾 `openChapter` | `core.js` `good()` `bad()` | 有 | |
| 头上带的那张小图 `.pt__card` | `site/hands.css:159` | 没有 | **没做** | 接口里没有传图的地方，已在 PR 里提 |
| 故事里开小游戏时放大 `.is-game` | `site/pet.css:3`、`:9` | 没有 | **没做** | 接口没有这个状态；题和小游戏改用 `quiz` 或 `run-ground` |
| 聊天（认得的话、问 AI） | `site/pet.js:62` 起 | `run-pet-mode/` | 归 M4-c | 总负责已定：换成能点的选项，不接 AI |
| 提示音 | `site/pet.js` | 没有 | 业主说先不做 | 换成震动 `feel` |
| 气泡 | `site/pet.css:7`、`:8` | `bubble.js`、`index.wxss` | 有 | 一律 12～14 px、最长两行；网页会跟着身子缩放 |
| 跳一下 `hop()` | `site/pet.js` `hop()` | `core.js` `hop()` | 有 | |
| 压暗、描边 `PET_FS` | `src/win.js:87` | `tint.js`、`shade()` | 有 | 网页逐像素算光，这里用一道渐变加一圈亮边近似 |
| 压扁、歪、弹 `flesh()` | `site/play3d.js:42` | `body.js` | 有 | 网页是弯的网格，这里是直的倾斜；按哪儿哪儿陷下去那一下没有 |
| 走路加减速、170 毫秒不换朝向 | `site/play3d.js:73` `go()` | `mover.js` | 有 | 路很远时按距离加快，照网页 `dn * 2.6` 的意思 |
| 答对：跑进来、欢呼、跳两下 | `src/buddy.js` `good()`、`src/run.css:50` | `core.js` `good()` | 有 | |
| 试过才对：走进来点头 | `src/buddy.js` `good()` | `core.js` `good({first:false})` | 有 | |
| 回复长：缩小站到右边，话在脚下 | `src/run.css:54`、`:70` | `good({by:≤.7})` | 有 | 「继续」让位由题组做 |
| 答错：探头、垂头、自己缩回去 | `src/buddy.js` `bad()`、`src/run.css:51` | `core.js` `bad()` | 有 | 还在场时又错，不再闪没重来，原地换一句 |
| 连着错只来一次 | `src/buddy.js` `bt` | `core.js` `bad()` | 有 | |
| 只剩一颗心换一句 | `src/buddy.js` `ONE` | `pets.js` `one` | 有 | |
| 给提示、点了嗅两下 | `src/buddy.js` `bad()` | `core.js` `bad({hint:true})` | 有 | 新加：自己先动一下，五秒没点再动；减弱动态是静止亮边 |
| 答错正垂头时答对 | `src/buddy.js` `enter()` | `core.js` `good()` | 有 | 先缩回去 0.18 秒再跑进来，网页是直接闪走 |
| 各种题的句子、站位 | `kinds/*/pet.js` | `good/bad` 的 `line` `by` `right` `bottom` | 题组传 | |
| 各种题的等待秒数 `wait` | `kinds/*/pet.js` | `bad({wait})` 毫秒 | 答错有 | 答对请题组晚点调；`wait` 不在接口里，已在 PR 里提 |
| 选图答对转一圈 | `kinds/image/pet.js` `spin()` | 没有 | **没做** | 一圈要五张图轮着换、每 105 毫秒一张，和「最多两张」冲突；要做得单出一张转身图 |
| 分类答错拽两下、选择答对先压扁 | `kinds/sorting/pet.js`、`kinds/choice/pet.js` | `lean()` `squash()` | 题组可拼 | 不是逐帧一样 |
| 连线答对后转身看一眼 | `kinds/match/pet.js` | `act('walkq', 1300)` | 题组调 | |
| 剧情选择写完走进来闻一闻 | `kinds/story/pet.js` | `enter()` 后 `act('sniff', 1600)` | 题组可拼 | `enter` 站在固定位置，不会自己找空地 |
| 五个宠物 | 业主追加 | `core/pet.js`、`pets.js`、`pet` 属性 | 有 | 其余四个的图还没到，句子先用同一套 |
