# run-stage 怎么接（故事页 M0-a）

```xml
<run-stage id="stage" look="{{look}}" pal="{{pal}}" pet="{{petPicked}}" page="{{stagePage}}" bind:run="onRun" bind:view="onStageView" bind:page="onStagePage" />
```
进到开了掷骰的主题才挂。挂好以后 `selectComponent('#stage').start({ send, topicId, activityId, sessionId })`，`send(url, method, data)` 用故事页现有的请求函数。离开页面自己收。`stop()` 提前收，换一局再 `start` 一次。

## 它说的
- `run {run}`：故事页该显示的那一份。掷骰演完才给，正文不会提前露出点数。`story-die`、`story-side`、三项数值都用它。
- `view {scene, step, kind, focus, canvas, pet}`：
  - `scene`：`boot` 读取中、`off` 不掷骰、`open` 开局、`points` 分点、`story` 看故事、`duel` 掷骰、`ball` 恢复球、`quiz` 做题、`pet` 宠物模式、`ending`、`read` 结局正文、`card` 纪念卡。不是 `story`、`read`、`off` 时锁住滚动。
  - `focus`：现在该动的是谁。`stop` 去下一站、`mid-die` / `end-die` 正文里那颗骰子、`side` 支线、`ending-text` 往下看结局、`memento` 收下纪念，这几样在故事页上，照它把那一个做成最显眼的。其余在总控里：`die points clue ask ball question pet card notice still`；`wait` 等服务器，`watch` 看着就行。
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
| `drift` `overflow {text}` | 照 `story-ending/HOOK.md` |
| `share {path}` `share-failed` `again` `record` | 照 `run-card/HOOK.md` |
| `pet.take` `pet.story` `pet-done {anchor, snack}` | 照 `run-pet-mode/HOOK.md` |
| `login` `update` `leave` | 重新登录、更新小程序、返回 |
| `off` | 照没有骰子的样子玩 |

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
| `memento` `back` | 故事页上点了收下；从纪念卡或最后一屏返回 |

## `remote`：这一页拿不到画布
挂的时候给 `remote="{{true}}"`（`start` 之前定下）。`scene` 是 `open points duel ball quiz pet ending card` 时它什么都不建，只发一次 `page {type:'visit', payload:{tell}}`。
1. 故事页打开普通页面。那边挂同一个组件，`remote` 为假，`start` 以后马上 `tell(...tell)`（`null` 就不叫）；还没读到这一局也可以叫，读到再接着演。
2. 那边 `scene` 变成 `story` `read` `off` 就返回。**从 `duel` 变成 `ending` 也要返回**：结局由故事页再发一次 `visit`，不返回会演两遍。
3. 故事页回来 `tell('stopped')`（页面 `show` 时组件自己也会叫一次，重复没事）。服务器往前走了就照新的走；还在原处就回到 `story` 并发 `die-idle`，等玩家再点。开局、分点停在原处时，总控自己出一个按钮，点了再发 `visit`。
- `tell` 除了上面表里的名字，还有 `['ending', {step}]`，原样带过去就行。
- 从结局回来到 `read`：滑到底叫 `ending-bottom`，点收下叫 `memento`，会再发 `visit`。
- `story` 里角落的宠物还是照常挂，它也要一块画布。

## `page` 属性（故事页的资料，都可以不给）
`{ ending, card, petMode, petAt, icons, ball }`：分别并进 `story-ending` 的 `page`、`run-card` / `run-pet-mode` / `run-pet` 的 `data`、`run-duel` 的 `data.icons`、`run-ball` 的 `data`。三颗骰子、编号、日期、写过的话不用给，从 `run` 取。

## 换掉替身
- `index.json` 里那一行改成真组件的路径，例如 `"run-duel": "../run-duel/index"`。十行全换完删 `ph/`。
- `parts.js`：`core/haptic.js` 到了换掉那一行。
- `engine/dress.js` 的 `side()`：`q-shell/side.js` 到了换成 `sideKit`。
- `run-ground` 不在这里挂：`run-duel` 和 `run-pet-mode` 自己带着。
