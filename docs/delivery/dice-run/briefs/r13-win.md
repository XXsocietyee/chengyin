# r13-win 小程序：开局第二版搬进较量和输赢

分支 `dice/r13-win`，已从 `dice/r11-zi` 拉好。草稿 PR 目标 `dice/dice-integ`。只归你改：`run-duel`、`run-win`、`run-die`。别碰 `run-ground/ground.js` 的纸本画法（r13-di 在改）和 `run-points`、`run-open`（r13-dian 在改）。

## 先做：把 `origin/dice/r8-win` 合进来
冲突有六个文件：`run-duel/engine/stage.js`、`run-duel/index.js`、`run-duel/test/stage.test.js`、`run-ground/scene.js`、`run-win/engine/shaders.js`、`run-win/engine/win.js`。
- 两边的东西都要留。r11-zi 这边留：按返回缩回去（`gone`、`back`、`home.js`）、画布晚到时先开（`WAIT`）、掷出 20 的 `cr`、宠物两张图交替的 `cel2`、`fade`、`soon`、`turnTo`、卡片挂的位置、气泡不盖标题的 `top`。r8-win 那边留：`lamp.probe` 新的画法、`capPose`、`tall`、`lead`、`under`、地面补光 `floorAt`、`gainBuf`、释放 `glow`。
- `stage.js` 的 `cam` 两边参数次序不同，先看调用的地方再定，用「快停时镜头往前压、不往旁边偏」那条测试核。
- r8-win 可能还在推。你收完以后它再有新提交，最后再合一次。
收完、测试过，马上推一次，别等后面的。

## 再搬
1. **同一颗骰子**：从等着扔到停稳都是同一套暗刻字，粗细、大小、深浅不变；没点灯时刻痕边留一线余光，停稳后只有朝人那一面亮。末世、纸本的暗刻字比网页现在再亮一成，隔一步也看得见。
2. **赢了不发灰**：光只在骰子脚边和光走过的那段，一秒内雨、星、纸都回来；掷出 20 的碎片 1.5 秒退干净。末世、纸本、城市、星尘的数照 r10-bing.md 的表。
3. **先收后出**：纸条收完，骰子碎，光点落定，数字停住，再过 0.3 秒「出发」才浮上来。输的时候也等它把纸塞回去才碎。
4. **小屏**：宽 320、高 568 时气泡不压阿蓬的眼睛。宽 390 的位置不变。
5. 末世滚动时的数字由网页 `dice/web-gun` 在改。它的 `status/r12-gun.md` 写了 DONE，你还在做就照抄数；没写就跳过，在说明里写一句。

并排图：四套主题各三张（等着扔、停稳那一刻、赢后 1000 毫秒），再加末世和纸本掷出 20、末世输了、320 宽末世等着扔。

## 对着哪一版搬
- 网页开局第二版：`origin/dice/web-bing`（32cd388e），画面已经定了，照着搬，不重新设计。逐条说明、改过的数在那一支的 `docs/delivery/dice-run/status/r10-bing.md`，改了什么看 `git diff origin/proto/finale...origin/dice/web-bing -- proto/run/src`。
- 掷出 20 的字以 `origin/dice/web-zi` 为准，小程序这边 `dice/r11-zi` 已经做好，别改回去。
- 圣诞颂歌不动。不新增页面、不加说明性小字。

## 交什么
- 左网页、右小程序，同一颗随机种子、同一毫秒、同一尺寸（390×844，三倍图），拼成一张。左右各自的原尺寸图也留着。
- 每张并排图自己看过，写清哪里还不一样；没看过就写没看过。
- 量数：骰子脚边、远处左右、地面左下右下各取一块，两边的亮度列表。
- 图放 `docs/delivery/dice-run/shots/<编号>/`，说明写 `docs/delivery/dice-run/status/<编号>.md`，第一行 STATUS，末尾写没跑的和最差的三处。
- 改了哪个组件就跑哪个组件的测试，用 `node --test --test-force-exit`，分开并行跑。
- 样式里不写 `cubic-bezier(`，用 `style/tokens.wxss` 里已有的 `--cy-ease-*`。包体快到上限：不加图片，能画的用代码画。不加白名单，不调高任何门禁的登记数。
- 20 分钟内先推第一张并排图，以后最多隔 10 分钟推一次。
