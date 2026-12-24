# run-stage 怎么接（故事页 M0-a）

```xml
<run-stage id="stage" look="{{look}}" pal="{{pal}}" pet="{{petPicked}}" page="{{stagePage}}" bind:run="onRun" bind:view="onStageView" bind:page="onStagePage" />
```
进到开了掷骰的主题才挂。挂好以后 `selectComponent('#stage').start({ send, topicId, activityId, sessionId })`，`send(url, method, data)` 用故事页现有的请求函数。结局正文讲到一半退出的，重进时多传 `taleDone: false`，先走 `read`，页面讲完照旧说 `ending-bottom`；讲完了传 `true`，不传等于讲完。`passport`：`true` 没看过护照，结局讲完接着演；`false` 看过了，走完的重进直接是翻开、盖好章的那一页，不重演、不再过结局。离开页面自己收。`stop()` 提前收，换一局再 `start` 一次。

## 它说的
- `run {run}`：故事页该显示的那一份。掷骰演完才给，正文不会提前露出点数。`story-die`、`story-side`、三项数值都用它。
- `view {scene, step, kind, focus, canvas, pet}`：
  - `scene`：`boot` 读取中、`off` 不掷骰、`open` 开局、`points` 分点、`story` 看故事、`duel` 掷骰、`ball` 恢复球、`quiz` 做题、`pet` 宠物模式、`ending`、`read` 结局正文、`passport` 护照。不是 `story`、`read`、`off` 时锁住滚动。
  - `focus`：现在该动的是谁。`stop` 去下一站、`mid-die` / `end-die` 正文里那颗骰子、`side` 支线、`ending-text` 往下看结局、`memento` 收下护照，这几样在故事页上，照它把那一个做成最显眼的。其余在总控里：`die points clue ask ball question pet passport notice still`；`wait` 等服务器，`watch` 看着就行。
  - `canvas`：总控已经占了几块画布。是 2 的时候故事页别再开。
- `page {type, payload}`：
| type | 故事页做什么 |
|---|---|
| `die-idle {kind}` | 现在掷不了，把那颗 `story-die` 改回 `idle` |
| `kitaction` | 交给现有 `onPlayKitAction({detail: payload})`，做完 `tell('stopped')` |
| `question-done {stop, image, said…}` `question-closed {stop}` | 收题：成品图摆进故事 / 什么都不做 |
| `question-fallback {stop}` | 题的外壳坏了，这道题用现有 `cy-playkit`；支线交题用 `tell('act', {op:'side', args:{payload}})` |
| `hint` | 开现有提示；用幸运换：`tell('act', {op:'hint', args:{stop}})` |
| `quiet {on}` | 恢复球进出，正文退下去 / 回来 |
| `shake` | 不在题里的时候掉了心：故事那一页抖 300 毫秒。题里的抖总控自己做 |
| `drift` `overflow {text}` | 照 `story-ending/HOOK.md` |
| `tale-done` | 结局讲完、点了收下，还有护照要演：照 `play-order.js` 的 `AFTER` 往下走，轮到护照了 `tell('passport')` |
| `passport-done` | 护照演完，停在票夹那一格 |
| `share {path}` `share-failed` | 护照盖好章那一页底下点了「分享」：`path` 是画好的本地临时图，拿去分享；没画成提示一句，按钮还能再点 |
| `again` `record` | 同一处的「再走一条线」「这一趟的记录」 |
| `pet.take` `pet.story` `pet-done {anchor, snack}` | 照 `run-pet-mode/HOOK.md` |
| `login` `update` `leave` | 重新登录、更新小程序、返回 |
| `off` | 照没有骰子的样子玩 |

## 题开着的时候（数都照网页 `proto/run/src`）
- 掉心：等题组件说「坏掉了」（震动名 `wrong`）才演；抖 300、红边 600，心等 330、飞 260 再碎（`feel.js:46-55`）。题一直没说，6.5 秒后照演。
- 得星：题收好以后 650（`feel.js:78`）。服务器要到站才给，这里照网页先演，真给的时候不演第二遍；满五颗也亮一下。
- 心没了：先过 900（`base.html:8449`），还在题里再等 1900，不在题里或减弱动态再等 500，当场来球；体力没了等回到故事，从点「继续」起 1700（`ball.js:80`）。
- 球盖在题上时 `scene` 还是 `quiz`，`step` 是 `ball`。题一直挂着，做到哪一步还在哪一步。
- 这时画布比平时多：碎心、拼星那两秒 3 块，球在的时候 4 块。

## 告诉它的：`stage.tell(name, payload)`
| name | 什么时候 |
|---|---|
| `open-roll {kind, from}` | `story-die` 点了。归零的会先进恢复球，恢复完自己接着掷 |
| `question {stop, kit, from, name, hints, hintOn}` | 打开一道题；支线 `stop: 0`，剧情选择不用给 `kit`，别的题型给转好的 `kit`。变了用 `question-update`，要收用 `question-close` |
| `stopped` | 走完一站、答错、看了提示：现有接口改过这一局，它去重读 |
| `act {op, args}` | `hint {stop}`、`item {do, stop}`、`side {payload}` |
| `mid-seen` | 路上那颗露出来 700 毫秒还没点，宠物说话 |
| `pet-open` | 从别处进宠物模式 |
| `ending-bottom` | `focus` 是 `ending-text` 时，原结局滑到底 |
| `tale-early` | 掷结尾那颗时说：这一页会在收场那一步（`view.tale` 是 `wait`）就把结局铺好，铺好说 `tale-laid`，没有结局那一章说 `ending-bottom`。说过才等，骰子留着慢慢暗；没说过照常收 |
| `tale-laid` | 见上 |
| `memento` | 故事页上点了收下 |
| `passport` | 轮到护照了（路线图收掉以后）。看过的直接是盖好章的那一页 |
| `back` | 玩家按了返回（左上角、左边缘侧滑、安卓返回键同一个出口）。开局、分点、掷骰、恢复球、宠物、结尾、护照都认；题由故事页自己收：组件的 `data.back` 变成 `true`、`view` 的 `step` 变成 `leave`，600 毫秒后落回 `story` 停着，不自己再开；掷出去的照算。在故事里不归它管 |

## `remote`：这一页拿不到画布
挂的时候给 `remote="{{true}}"`（`start` 之前定下）。`scene` 不是 `boot story read off` 时它什么都不建，只发一次 `page {type:'visit', payload:{state}}`，用法见 `core/visit.js`。
- 普通页面：`start({ send, topicId, activityId, sessionId, state })` 从那一步接着演；`scene` 到了 `story read off` 就走；走之前拿 `state()`。
- 故事页：`resume(state, left)`。`left` 是玩家半路按了返回，不会马上又发 `visit`：开局、分点发 `leave`；掷骰、恢复球回 `story` 并发 `die-idle`；做题发 `question-closed`；宠物发 `pet-done`；结局、护照回 `read`。
- 没按返回、但停在要画布的一步就回来了（要重新登录、再走一条线），也照上面停住，只是不发 `leave`。这时开局、分点总控自己出一个按钮，点了再发 `visit`。
- 在外面演的时候，对故事页这边的总控 `tell` 不管用，要用 `visit.tell`。
- `story` 里角落的宠物还是照常挂，它也要一块画布。

## `page` 属性（故事页的资料，都可以不给）
`petMode` 只用给 `way`：`{m, m0, arrived, turn}`，还有几米、到没到；不给就当到了。立着什么、玩哪个，总控自己从 `run.leg` 取。

`passport`：`{ play: {topicName, nodes}, ticket, actions }`，`actions` 不给就是「分享」「再走一条线」「这一趟的记录」；走过的站和回来那张票上的字。结局最后一屏的字停住了就拿它在底下备护照（`wait: true`），轮到了才放开，所以开局就要给齐，别等点了收下再给。
`{ ending, petMode, petAt, icons, ball }`：分别并进 `story-ending` 的 `page`、`run-pet-mode` / `run-pet` 的 `data`、`run-duel` 的 `data.icons`、`run-ball` 的 `data`。三颗骰子、编号、日期、写过的话不用给，从 `run` 取。

## 等服务器的样子：子组件的 `waiting(op, state, no)`
掷、分点、恢复球的请求由总控发，等着的样子归各组件画。组件有 `waiting` 方法就会被叫，没有照旧：
| 谁 | `op` |
|---|---|
| `run-duel` | `start` `roll` `reroll` `accept` |
| `run-points` | `points` |
| `run-ball` | `heal` |
- `state`：`''` 平时、`'wait'` 0.6 秒还没回、`'again'` 没成或 8 秒没回，那颗按钮的字换成「再试一次」。照 `cy-btn` 的 `act` 画，不改大小。
- `no`：`true` 是等着的时候又点了，轻轻晃一下，300 毫秒后变回 `false`。震动总控已经给了。
- 不用自己拦连点：一模一样的一步还在路上，总控不会再发。
总控自己的 `data.act[op]` 是同一份。提示条没了，`'again'` 也跟着收。

## 断网那条提示
- `note-top`：提示条的 top（带单位）。故事页给顶栏底下的位置，见 `pages/play/utils/wxs/note-top.wxs`；不给就贴着状态栏下面。
- `net-off`：故事页自己已经挂着「网络断了」，这里的「断网了」「还没回来」就不出。
- `heard()`：故事页任何一条请求回了话就叫一声，断网那条自己收、自己重读。

## 换掉替身
- 十个都是真组件了。测试里要替身用 `test/stand-in.js`，不进包。
- `parts.js`：`core/haptic.js` 到了换掉那一行。
- `engine/dress.js` 的 `side()`：`q-shell/side.js` 到了换成 `sideKit`。
- `run-ground` 不在这里挂：`run-duel` 和 `run-pet-mode` 自己带着。
- `run-pet-mode` 到了：宠物模式开着时按返回，先叫它的 `back()`，回 `true` 就不离开。末世水纹叫 `run-ground.ripple({x, near, v})`。
- `question` 的 `hints`：外壳的 `hint` 发给故事页，故事页用 `question-update {hints}` 放回来，不弹价格确认。

## 骰子提前备好（`engine/ready.js`）
故事页不用接。挂上还没 `start`（出发页开着）就备开局那颗；读故事时 `run.canRoll` 有了、那颗离屏幕不到一屏再备。点开停手，滑开两屏、换场、拆掉就放。
量位置要故事页的 `.chfull__scroll` 和 `story-die` 的 `.sd__die`，改名要一起改；量不到就当在眼前。
它给 `run-duel/parts.js` 的 `createScene` 包了一层，让数字图先从备好的里找。

## 宠物模式里说点别的（`engine/chat.js`）
外面一行都不用加：开关从 `app.globalData.features.petNpcChat` 读（`app.js` 启动时已经把 `/api/config/features` 的回应并进去），请求用 `start` 给的 `send`，发 `POST /api/ai/npc/pet-chat {topicId, text, pet, stop, v:1}`。
这一句不进流程，不改这一局，没说成也不出提示条。打字时 `tell('back')` 先收输入框，再按才离开。`remote` 的普通页面，左上角返回由系统直接退页，那里收不住。
