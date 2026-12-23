# pet 组公共部分（四个代理都先读这一份）

你在公开仓库 `XXsocietyee/chengyin` 里做小程序的「阿蓬」。你是云端代理，一次大约 15～25 分钟就会停，所以**先推能跑的，再补细节**，每完成一小块就提交并推送。

## 先做这几步
```bash
git fetch --depth 1 origin proto/dice-run dice/pet-integ feat/dice-run dice/pet-brief
git worktree add /tmp/proto origin/proto/dice-run      # 原型，只读
git ls-remote --heads origin dice/<你的编号>            # 已有就接着做，没有就新建
git checkout -B dice/<你的编号> origin/dice/pet-integ   # 新建时
```
若分支已经存在：`git fetch origin dice/<你的编号> && git checkout -B dice/<你的编号> FETCH_HEAD`，读草稿 PR 第一行的 STATUS，接着做没做完的。

必读：`/tmp/proto/RULES.md` 全文；`/tmp/proto/plan/小程序方案.md` 第 2.2 节和第 4 节 M4；`chengyinhub-xcx/pages/playrun/components/run-pet/API.md`（接口，**不许改名改含义**；要加东西写在 PR 里）。
原型跑起来：`python3 -m http.server 8811 --bind 127.0.0.1 --directory /tmp/proto/proto/run/site`，控制台里 `RP.set(0,'stardust','default')`、`RP.go('start','')`、`RP.q('order')` 能跳到任何一步。外观、动作、节奏以跑起来的原型为准，比例和数值照抄，不自己重新设计。

## 大家都要守的
- 只写自己名下的路径。`app.json`、`pages/play/*`、`core/`、`skins/` 归 base 组，不碰。
- `core/`、`skins/` 可能还没推。先看 `origin/feat/dice-run` 里有没有；没有就在自己目录里放一个小文件（例如 `_local.js`），写明「等 skins 到了换掉」，不停工。
- 纯计算写成不依赖微信的 CommonJS 模块（`require` 就能在 node 里跑）；画图的函数只收 `ctx` 和数据，`wx.*` 只出现在 `index.js`。这样同一份绘制代码能放进无头浏览器截图。
- 语法用现有小程序的写法，看 `chengyinhub-xcx/AGENTS.md`。Skyline 不支持 clip-path、混合模式；一个元素只写一种毛玻璃。
- 二维画布宽高都不超过 1365 像素：清晰度取 `min(dpr, 2, 1365/最长边)`。组件离开就停钟、放图。
- 计时用时间戳算进度，不用帧数。页面隐藏就停，回来接着走。
- `reduced` 时直接到结果，流程一步不少，Promise 照样 resolve。
- 不加说明性小字，不加新页面，不用 emoji。阿蓬说的话不带剧情、不带地点名，只用写好的句子。看到「示例文字」不要抄进产品。
- 不写密钥、服务器地址、真实路线内容。样例只用《最后一件失物》。
- 不合并、不碰别人的分支、不跑部署、不上传小程序、不执行 SQL。
- 测试没跑就写没跑。截图自己打开看过再说好。

## 交付
- 同目录 `demo.js`：导出每个状态的假数据。
- 草稿 PR，目标分支 `dice/pet-integ`，标题「<编号> 中文说明」。正文第一行 `STATUS: DONE` / `STATUS: PARTIAL 还差…` / `STATUS: BLOCKED 因为…`，下面写：做了什么、跑了哪些检查和原始输出、没验的、接口上想加的。如果没有建 PR 的工具，就把这些写进 `chengyinhub-xcx/tests/playrun/pet/notes/<编号>.md` 一起推上去。
- 推送 `dice/<编号>` 被拒绝，就推到 `claude/dice-<编号>`，并在结尾说明。
- 最后用中文写三五句总结。

## 业主 2026-12-23 追加（优先于上面任何一条）
先重读 `/tmp/proto/RULES.md` 第 8 节（在 proto/dice-run 最新提交里）。落到本组：
1. **网页里有的全部要做。** 做不到的不许悄悄省掉，写进汇报：是什么、为什么、换成了什么。
2. **五个宠物**：`peng` 阿蓬（默认）、`douya` 豆芽、`gudu` 咕嘟、`mashu` 麻薯、`mian` 绵绵。组件都收 `pet` 属性；图按 `resolve(pet, 动作, 档)` 取；代码、注释以外的地方不写死「阿蓬」，句子里的名字写 `{pet}`，名字表放 `run-pet/pets.js`（M4-a 写）。五个的动作表、格子、脚底位置相同。素材由 pets5 组做，没到之前其余四个用阿蓬的图顶着，只在测试里。任务书里说到「阿蓬」的地方，都是指当前这一个宠物。
3. **玩家随时知道现在该做什么**：每个画面只有一件当前要做的事；能动的东西自己先示范一下（扔球示范扔、摇示范摇），五秒没动再示范一次；下一步的按钮最显眼；选了、等结果、赢、输各有清楚的样子，进度看得见。靠画面和动作，不加说明小字。`reduced` 时示范换成静止的高亮。
4. 交付时附「网页对照表」：你负责的网页元素逐条列出（出处文件和行、对应的小程序文件、做到没有、差在哪），放 `chengyinhub-xcx/tests/playrun/pet/notes/<编号>-map.md`，这个文件允许你写。

## 总负责答复（2026-12-23 17:05 UTC，已定）
- 宠物模式：不打字、不按住说话、不接 AI。原型 `pet.js` 里 `KNOW` 写好的问答**全部**做成能点的选项（跟当下有关的先出，一排放不下就横滑），回答用写好的句子。对照表里这一条记「换了做法」。带剧情、地点名的问答改成不带的。
- 「听故事」那一面用现有的，不在这里做；网页有而你看到现有小程序没有的，逐条写进对照表，标「给 audit」。
- 小游戏奖励（幸运或提示 +1）由服务器发：每站一次，重复提交不多给。合同由 backend 组加在 `contract/dice-run/`。组件发 `act {type:'pet.play', payload:{play, win, stop}}`，等 `run` 里回来的结果再演「幸运 +1」或「提示 +1」那一下；没回来之前按钮保持等待的样子，断网能再点一次，不自己加。M4-c 做这一段，M4-v 查：连点十次只发一次、回来两次只演一次、不回来不卡死。

## 接口第 3 版（和 dice 组对齐）
先把 `origin/dice/pet-integ` 最新提交合进自己的分支。多了两个方法：`put({x, near})` 直接到位、可以每帧调；`shade({dark, rim, color})` 压暗和描边，照原型 `proto/run/src/win.js` 的 `PET_FS` 做出同样的样子（画布里不用混合模式）。`space.js` 的 `duel` 地平线已按原型改正，以最新的为准。`run-pet`（M4-a）和 `run-ground`（M4-b）都要有。

## 合同（backend 组已定稿）
一局的状态 `run` 长什么样，以分支 `dice/m2-contract` 的 `contract/dice-run/` 为准：`README.md` 字段，`samples.json` 21 个状态的完整回应，`demo.js` 直接从它取样。句子里宠物名字的写法统一是 `{pet}`（和服务器一致），不是 `{name}`。`run.pet` 就是这一局的宠物。

## 底座已到（base 组），先合再写
`origin/dice/pet-integ` 已合入 `feat/dice-run` 的骨架。先读 `docs/delivery/dice-run/base-iface.md`，然后：
- 时钟用 `core/clock.js`（`canvasClock` 真机、`fakeClock` 检查）；动画和计时全走它，不直接用 `setTimeout`、`Date.now`。注意 `clock.free()` 之后还在 `wait` 的 Promise 不会结束，我们的方法要自己把它 resolve(false)。
- 组件带上 `core/base-behavior.js`；颜色从 `skins/index.js` 取，自己放的临时颜色表删掉；画布尺寸用 `core/canvas.js`。
- 五个宠物的名字用 `core/pet.js` 的 `petOf`、`petLine`，不再另写 `run-pet/pets.js`；默认句子放 `run-pet/engine/lines.js`。
- 目录：不碰 `wx` 的代码放组件自己的 `engine/`，测试放 `test/`，要总控怎么接写 `HOOK.md`。`clips.js`、`space.js` 位置不变。
- 体积：整个 pet 组的代码（不算 `demo.js`、`test/`、`*.md`）目标 60 KB，写紧凑，不重复造；做完报实际数字，超了不删功能，写出来。
- 小游戏奖励：组件发 `act {type:'pet.play', payload:{play, win:true, stop}}`（输了不发），总控去调合同里的 `deed`；回来的 `run.gifts` 里多一条 `{stop, k:'hint'|'luck', n}`，按它演「提示 +1」或「幸运 +1」，`n` 为 0 就只演做成了，不演加东西。饼干只在手机上算。

## 假服务器
`dice/m2-contract` 的 `contract/dice-run/mock-server.js`。M4-c 的「玩完等奖励」和 M4-v 的断网、连点、重复回应用它，不自己另造一套。

## 网页和规则对不上的，已定（别照抄网页）
- 宠物模式不写站名，只留箭头和米数。
- 五秒没动再示范一次：网页没有，要新做。
- 开了掷骰，主题自己的角色按钮收起，出场的是玩家选的那个宠物。
- 声音这一版不做，不留声音开关；原型里小游戏的提示音换成画面和震动（`feel`），对照表记「业主说先不做」。
- 减弱动态时待机停在第 12 帧（第 4 帧是闭眼的），`clips.js` 已改在 `dice/pet-integ`，自己的检查里写死 4 的改掉。
- 宠物多一张 `<pet>/still@small.webp` 静图可用。
- `talk` 改成往返播放（首尾接不上），`clips.js` 已改；M4-v 比对原型动作表时这一条按 `clips.js` 为准。

## 宠物图已上传
地址只在 base 组的 `core/pet.js` 里写一次（`petArt(pet, act, tier)`，已请他们加）。自己的文件里不写域名和前缀；它还没到之前，`run-pet/_local.js` 是唯一的临时出口，到了就删。五个宠物、13 个动作、两档都有，另有 `still@small`。

## 底座更新（以这里为准，盖过上面两条）
- 宠物图从 `skins/assets-manifest.js` 取：`petArt(pet, 动作, 'stage'|'small')`、`petStill(pet)`；`run-pet/_local.js` 删掉。
- 示范用 `core/nudge.js`（进来一次、五秒没动再一次），手势用 `core/touch.js`，不自己写。
- 和截图比时，纸本用 `paper` + `yellow`；`default` 是深底金字。
- `clock.free()` 以后没等完的 `wait` 给 false。
