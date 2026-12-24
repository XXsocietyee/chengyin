# M4-w 把三支并成一支，再消掉路上那一面的差别
先读 00-common、02、03、04-round5、05-gate。网页原文：`dice/web-yi` 的 `proto/run/site/`（`pet.js`、`play3d.js`、`hands.css`）。

## 第一步：并成一支（先推这一步，别等第二步）
1. 从 `dice/m4-u` 切 `dice/m4-w`。依次并入 `dice/pet-next`、`dice/m4-t`、`dice/m4-v`。
2. 冲突逐处看两边为什么改，两边的意思都留住，不许整文件选一边。`sheets.js`、`actor.js`、`store.js`、`clips.js` 是 `dice/pet-next` 今晚新写的图片下载，以它为底，把 m4-t 的改动（动作做到下一个动作才停、点下去当格就变）加上去。
3. 示范的节拍：把 `tests/playrun/pet/notes/m4-u-index-m4-t.patch` 的内容落到 `run-pet-mode/index.js`、`index.wxss`，落完把 notes 里两份 `.patch` 删掉。落完并排拍一次：圈、箭头跟网页同一刻同一个位置。
4. 全部跑过再推：`run-pet/test/`、`run-ground/test/`、`run-pet-mode/test/`（`comp.test.js` 可以 `node comp.test.js 0/3` 这样分三份同时跑）、`node chengyinhub-xcx/tests/playrun/pet/run.js`、`node --test chengyinhub-xcx/tests/unit/playrun-*.test.js chengyinhub-xcx/tests/unit/motion-*.test.js chengyinhub-xcx/tests/unit/press-feedback-coverage-contract.test.js`。动画条数那一条主线本来就红（137 条，上限 101），并完不许比 137 多；其余要绿。断言不许放宽，登记数不许调高。
5. 推，标题写「M4-w 三支并一支」。这一笔 25 分钟内要到远端。

## 第二步：m4-v 查出来的差别，一条一个提交，改完并排拍了再推
差别表在 `tests/playrun/pet/notes/m4-v-map.md`（并进来就有），数字以它为准。按这个先后：
1. **气泡压住头上的信**（咕嘟、麻薯、绵绵最明显，阿蓬、豆芽低 21 到 30）：`run-ground/scene.js` 的 `lay()`，气泡的底取「信的上沿」和「头顶」里高的那个，五只都对到网页的 344 左右。
2. **到站那一排的问话被零件按钮压住**：`run-pet-mode/index.wxss`，那一排在零件按钮前面收住，四种外观、320 和 390 都看。
3. **扔球头 0.3 秒**：先转身、闪回站着 0.13 秒、再转身。`run-pet-mode/index.js` 的 `throwBall`，球还在脚边时不要算「到了」。
4. **球晚 70 毫秒才从信后面露头**：`run-pet-mode/ball.js`。
5. **远处的钟面发灰**（赛博、星尘 210，末日 229，网页是白的）：`run-ground/things.js` 的 `haze`，自己发光的面不吃雾。
6. **末日的饼干数字看不清**：`run-pet-mode/index.wxss` 的 `.rm__n`，照网页的近黑。
7. **赛博的砖地亮了约 6**：`run-ground/themes.js`。先多取几个点确认不是砖缝错位。
8. **刚到站那 0.6 秒**：网页从镜头底下钻过去，小程序从左下角进来；**追上来的快慢和停在哪**（`lag`，高 11、停得远一点）：`run-ground/scene.js`、`run-pet-mode/index.js` 的 `reach`。
9. **路上那句按第几站选**：第 3 站是「走累了就叫我。」，照网页；别每次从第一句轮。
10. **没验的补上**：豆芽、咕嘟、麻薯、绵绵的睡、侧着走、转身走。图已经放进 `dice/pet-art`（`sleep`、`walk`、`walks`）。

## 留着不改（组长定）
喂饼干和举东西按各自的个头；点头按各自的个头分；拎起来抓着头顶；松手直着落下；快到了边闻边说；没有输入框；清晰度 1.6 倍。

## 不能动
`core/`、`skins/`、`app.json`、`pages/play/`、`run-pet/store.js` 的下载规则（出发页先下、4 秒没动静重取、最多三次、没到先画包里那张）、登记表和白名单。不许新加 `@keyframes`。赔率不动：玩家每把 47.75%。

## 交
图放 `docs/shots/m4-w/`，不超过 6 MB，左网页右小程序；连续帧上网页下小程序。草稿 PR 开到 `dice/pet-next`，正文第一行 STATUS，差别表只写还剩的。还能分出左右的写清差多少，不许写「一样」。
