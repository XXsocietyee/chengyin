# r3-a 掷骰收尾：压到 4 秒、去重影、真骰子真宠物出图、整套验收

分支 `dice/r3-a`，从 `dice/dice-integ` 拉（第二轮两边都已合在里面），草稿 PR 目标也是 `dice/dice-integ`。
只写 `components/{run-die,run-win,run-duel}/`、`scripts/dice-check/`、`docs/delivery/dice-run/{compare,shots/r3-a,status}/`。
宠物和地面用 `feat/dice-run` 里的；没有就用 `origin/dice/pet-integ` 的 `run-ground`、`run-pet`，只在你本地合，不要推别组的代码。

## 要做的
1. **开局赢了、又有线索：骰子落定到能点「收进背包」≤ 4000 毫秒**（现在险胜约 5130、掷出 20 约 4210）。总负责已同意的做法：**递线索和输赢的余光同时演，动作一个不删，也不加快**。
   - `run-win/engine/timeline.js` 算出一个「可以交接」的时刻：不早于光把二十格亮满、对方那颗灭掉（`tFree`），并且让「落定到交接 + run-open 的递线索 1264」不超过 4000。没有线索的、路上和结尾的，都不变。
   - 到了这一刻 `run-duel` 就发 `done`，画面不停：地上的光、扬尘、骰子的亮照样演到原来的 `tEnd`。**从交接起宠物只听 run-open 的**，输赢那边剩下的宠物动作不再发，不能两边抢着摆姿势；本来在交接以后才做的宠物动作，挪到交接前做完，或由递线索的第一个动作接上，不许跳帧。
   - `done` 仍然只发一次。快进、减弱动态、断网、切后台、余光没演完就拆掉，都要测。
   - 量出所有开局结局的总数，列表写进状态文件：险胜、小胜、大胜、掷出 20（各有、无线索）；没过补点、没过收回纸条到能点「出发」。没过的如果也超 4000，用同一个办法压。
2. `run-duel` 的 `cue` 要认 `cam`：`to({dz, dx})`、`by({dz, dx})`，`dz` 负的是往后退。现在被丢掉，矮屏上纸条和数字会压住骰子。320×568 截图确认。
3. 开场两行大字（「跟我摇骰子／决定你的点数」）`run-duel` 和 `run-open` 都画了，去掉 `run-duel` 的 `dz__lead`，留 `run-open` 的。换完确认开场只有一份、不闪、出手以后退下去。
4. `run-duel`、`run-win` 的 `demo.js` 改成 `scripts/dice-shot/README.md` 里的 `scenes` 写法，让 `scripts/dice-check` 能截到这两个。
5. **真骰子 + 真宠物 + 真地面的并排图**，这是总负责点名要的：上排网页、下排小程序，同一主题、同一配色、同一步、同一时刻。
   - 四套主题的 default；纸本再加一张 `paper + yellow`（网页样例故事写的是黄纸）；城市五种配色各一张，确认没有铺底色变紫。
   - 每张至少：等你扔、滚到一半、落定、加成飞进去、险胜、大胜、掷出 20、幸运面赢、输、问重掷、结尾赢、结尾输、开局赢了递线索、开局没过分点。
   - 宽 320、390、430 和最长台词各一张：气泡不能盖住宠物和骰子。五个宠物各一张。
   - 每张不超过 200 KB，放 `docs/delivery/dice-run/shots/r3-a/`。拍之前等画面停稳。自己逐张看，和网页不一样的先改再交，不要只写进报告。
6. 对照表补齐（`scripts/dice-check` 第 15 条要全过）：较量缺 dice.js 60、111、140；输赢缺 win.js 190、198、204、208、217。按现在的原型重新核一遍行号。
7. 最后把三个组件的测试、`scripts/dice-check/run.js`（带 `--proto`、`--shots`）和 `--selftest` 整套跑一遍，结果原样写进 PR。较量 1000 局要跑满。
8. 合并组要求补的门禁，三个组件都查一遍，以检查脚本不报为准：
   - `run-die/index.wxml` 整块能点，没有按压反馈登记：写 `hover-class`（骰子自己会动，写成条件式）。
   - `run-win` 的 `label` 只给读屏用：放进会显示的对象里，或直接写在 wxml。
   - `run-duel` 有 `setData` 传变量的，改成明写字段。
   - 查法：`node chengyinhub-xcx/scripts/setdata-dead-field-lint.js`、`node chengyinhub-xcx/tests/lint/ui-integrity.js --warn-as-error`、`node --test chengyinhub-xcx/tests/unit/reduced-motion-coverage-contract.test.js`。底座上本来就红、不是这七个目录的，写进报告，不要去改。
9. **默认跑在故事页（Skyline）里**，普通页面（WebView）只是退路。真机已验：安卓 14 的 Skyline 页拿得到 WebGL 画布，骰子画得出、在滚；帧数和其余还没结果。
   - 三个组件的 wxml、wxss、手势逐项对照微信官方的 Skyline 支持文档，不支持的写法换掉，两边都要能用；画布的层级、透明、触摸也查。
   - 拿不到画布、画布丢失时的退路照旧，不许因为默认 Skyline 就删掉。
   - 云端测不了 Skyline，查了什么、没验什么分开写进状态文件。

`run-win` 的「赢了就亮满要够的格数」、恢复球「6 秒没撞到往空格偏」、每帧 16 毫秒线都不许改回去或放宽。
做成一块推一次，第 1 条先做先推。
