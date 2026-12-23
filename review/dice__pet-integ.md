分支：dice/pet-integ　提交：a9abd5fe254123d0dc10d6b4ec617428904f8196　PR：没有
结论：改完再合（先补第 1 条，或者排在 dice/base-fonts #628 之后合；其余都可以「记后补」）

范围：run-pet、run-ground、run-pet-mode 全部代码，加上和 feat/dice-run（e0232bf89）合起来的样子。
跑过（在 598c35f0a 上；最新的 a9abd5fe2 只改了 art.js 和 HOOK.md，又补跑了 mode、comp、die，都过）：
- run-pet/test/run-pet、flesh，run-ground/test/scene、carry，run-pet-mode/test/mode、comp、die，games/extra-demo → 全过
- tests/playrun/pet/run.js → 过 78、没过 3（7.4 体积，8.1b、8.1c 五只大小不同）、未验 1，和 PR 写的一样。8.1b、8.1c 是因为五只本来就不一样高，不当错算
- git merge-tree 对 feat/dice-run、对 dice/base-fonts → 都没有冲突；和 feat 合好以后 scene、comp、die 全过，run.js 多一条 7.6「旧文件没动」，那是基线变了，不是坏了
- 截图：320×568 十四个玩法加到站、390×844、五只宠物，在和 feat 合好的代码上重拍并看过；一个浏览器，已关
- tests/unit 里三份覆盖检查（减弱动态、按下反馈、动画属性）→ 三份都不过，点名了这三个目录；feat/dice-run 上同样点名，不是这次新带来的
没跑：真机、微信开发者工具、小程序全量测试。

### 1. [重要] 地上的东西改从公共清单取地址，可清单里没有这个地址，先合进去就全都不显示
- 位置：chengyinhub-xcx/pages/playrun/components/run-pet-mode/art.js:4、:8；chengyinhub-xcx/pages/playrun/skins/assets-manifest.js:28
- 触发：只合 pet-integ（或 pet-integ 合进当前 feat/dice-run），外面不给 `data.art`，进宠物模式。大钟、邮筒、球、饼干、接的纸、藏身的柱子、头上的纸全是空的，也不报错。「接」「藏」看不出在玩什么
- 应该：HOOK.md 写着「已经传好，不给 art 就用它」。PROP_BASE 要和用它的代码一起到
- 证据：在 a9abd5fe2 上跑 → `BASE= "" src= ""`。全部 dice 分支里只有 dice/base-fonts 的清单有 PROP_BASE；`|| ''` 把缺失吞掉了，所以测试照样全过
- 把握：跑出来的
- 怎么改：先合 #628，或者把那一行一起带进来；再加一条「不给 art 时 src 不为空」的检查

### 2. [重要，已派给 M4-j] 作者配在问话里的东西永远送不出去
- 位置：chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js:296（tapOption）、games/ask.js；接的一头 chengyinhub-xcx/pages/playrun/components/run-stage/engine/flow.js 的 ACT 里也没有
- 触发：某一站 `play=ask`，其中一句带 `give`。玩家问了这一句，什么都没得到，背包也没有
- 应该：合同第 1 节 `ask`：每问一句交一次 `{stop, i}`，服务器决定给不给
- 证据：脚本问完一句，组件发出的 act 是 `[]`
- 把握：跑出来的。第四轮任务书 m4-j 第 6 条已经写了要做；那边做完时 run-stage 也要加一行转发，不然还是到不了服务器

### 3. [重要，等接线] 服务器给的字段名和组件认的不一样，没有人转
- 位置：合同 README 第 2 节 `leg.paper`；chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js:126、:270、:303 读的是 `leg.carry`；chengyinhub-xcx/pages/playrun/components/run-stage/engine/dress.js 只把 `page.petMode` 原样递进去
- 触发：接线的人直接把 `run.leg` 当 `data.leg` 传：头上没有纸，赢了没有盖章，「接」「投」用的纸一律变成明信片
- 应该：总控或故事页转一次 `carry: leg.paper`，并在 HOOK.md 写明
- 把握：读代码追到的。现在还没有人给 `petMode`，所以是提醒，不是已经坏了

### 4. [一般] 图下载失败一次，这一次进来就再也不取
- 位置：chengyinhub-xcx/pages/playrun/components/run-ground/things.js:24（onerror 只记 bad）；chengyinhub-xcx/pages/playrun/components/run-pet-mode/sprites.js:13（onerror 后空画布留在池里）
- 触发：信号抖一下，某张图没下来。网好了也不会再出现，要退出宠物模式再进。最难受的是「对」：灰影子没了，玩家不知道往哪拖；「藏」：三根柱子没了
- 应该：和宠物自己的图（run-pet/sheets.js：马上重试一次，五秒后再试）一样；还是不行就画一块写着名字的牌子
- 证据：脚本让第一次失败，之后网络正常再摆 50 次：things 一共只取了 1 次、拿不到；ghost 同样 1 次
- 把握：跑出来的。不挡做题，随时能退回故事

### 5. [一般] 赢了以后六秒内收起，又没送到，再赢一次会一直转
- 位置：chengyinhub-xcx/pages/playrun/components/run-pet-mode/reward.js:12（还在等就不再发）、index.js:307 和 pay()（六秒的闹钟收起时被清掉）
- 触发：组件一直挂着、只切 `show`（HOOK.md 写的用法）；赢一局时断网，六秒内点「回到故事」；再进来点那样东西再赢一局。三个点一直跳，没有重试按钮，这一站的奖励拿不到
- 应该：重新进来时，把还在等的改成「可以再点一次」
- 证据：脚本走完上面几步，再等一分钟，pet.play 一共只发了 1 次，gift 仍是 `{st:'wait'}`
- 把握：跑出来的。现在的 run-stage 用 wx:if 拆装，每次都是新的，所以那条路碰不到；别的接法会碰到

### 6. [一般] 连着说几句时开始小游戏，后半段会在玩的时候冒出来
- 位置：chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js:59（speak）、:253（start 只收了气泡，没作废后面几句）
- 触发：问一个要答两三句的，马上点「开始」，玩到一半又冒出第二、第三句。同时还是只有一句
- 应该：start() 里让 `this.talk` 加一
- 证据：脚本里「一」说在外面，「二」「三」都说在小游戏里
- 把握：跑出来的

### 7. [一般] 点故事角落的宠物、点提示气泡，没有震动
- 位置：chengyinhub-xcx/pages/playrun/components/run-pet/core.js:168、:172；chengyinhub-xcx/pages/playrun/components/run-ground/scene.js:186、:187
- 触发：点一下。发的是 `tap`，core/haptic.js 的表里没有，等于没震。宠物模式里已经改成 press，这四处漏了
- 应该：`press`
- 把握：读代码追到的

### 8. [一般，已派给 M4-i] 读屏和减弱动态没做全
- 位置：chengyinhub-xcx/pages/playrun/components/run-pet/index.wxml:4、:5、:7，chengyinhub-xcx/pages/playrun/components/run-ground/index.wxml:2、:4 写的是 `role=`，全仓其他地方用 `aria-role=`（3151 处对 14 处）；画布的名字写死「和宠物玩」，没念它的名字；run-pet-mode/index.wxml 的「掷」「拍」「按住往前走」没有角色，刨到的那块没有名字
- 减弱动态：chengyinhub-xcx/pages/playrun/components/run-pet/index.wxss:10 的气泡弹出（rp-say）没有关；run-pet-mode 的 `.rm__slot.is-no` 没有关
- 把握：读代码追到的；`role` 在真机读屏上认不认没试

### 核过、没问题的
- 名字、图、毛色都从属性来，这一局用 `run.pet`，外面中途换了不生效；四只有自己的说法。五只各拍一张，纸都贴着头
- 同时只有一句；手碰出来的话 700 毫秒内只说第一句；台词没有剧情和地点
- 奖励只看服务器：赢了只发一次 pet.play，回来才演，幸运满了不说加
- 离开时画布缩成 1、贴图、离屏画布、定时器、动画循环都收了；页面藏起来就停。宠物模式最多两块画布，边长压在 1365 以内
- 骰子的 WebGL 拿不到、编不过、半路丢了，都换成画好的那张，走得完
- 320 宽：按钮、问答、东西都不出屏；「数秒」的数字例外，见 dice__m4-h.md
