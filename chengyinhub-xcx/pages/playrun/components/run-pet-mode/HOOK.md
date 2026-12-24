# 宠物模式怎么接

```xml
<run-pet-mode show="{{petOpen}}" pet="{{pet}}" look="{{look}}" pal="{{pal}}" reduced="{{reduced}}" run="{{run}}" data="{{petData}}" bind:done="onPetDone" bind:act="onAct" bind:feel="onFeel"/>
```
铺满整屏，盖在故事页上面。`show` 变真就进，变假或玩家点「故事」就出。

## data
| 字段 | 是什么 |
|---|---|
| `leg` | 玩家正走着的这一段；没有就 `null`，只剩宠物和一块地 |
| `leg.thing` `part` `play` `count` | 代号见 `lines.js` 的 `ON` `PN` `VERB`。没有东西只有两三个字的站用 `leg.word` |
| `leg.stop` | **站的固定序号，从 1 数，必须给**：奖励靠它认 |
| `leg.m` `m0` `arrived` | 还有几米、这一段一共几米、到了没有。外面算，这里不定位。20 米内也当到了 |
| `leg.turn` | 可不给。箭头往哪边转多少度，0 朝前 |
| `leg.got` `done` | 那块拿到没有、玩成没有。下次再进来要给对 |
| `leg.carry` | 纸的代号 `card letter poster sketch notice note ticket`：接、投用的那张，玩成以后盖印 |
| `leg.item` `cover` `dc` `ask` | 个别玩法的：接什么、躲在什么后面（`column` `tree`）、几点以上、跟它聊的句子 |
| `over` | 这一章走完、没有下一站时给 `true`（`leg` 同时是 `null`）：它欢呼一下，说「走完啦，歇会儿？」，出「回到故事」 |
| `anchor` | 故事读到哪，`done` 里原样还回去 |
| `art` | 图的底址 `{base, ext?, map?}`。`tools/run-assets/pet-props/` 里四个文件夹整批放上去：`paper/` `snow/` `night/` 各 92 张，画在地上用，跟着地面选（灯不一样）；`pic/` 44 张，按钮和故事角落头顶那张用。按 `base + paper/o-clock.webp` 取；会动的层是 `o-clock-min.webp` 这样，球和饼干是 `x-*.webp`。已经传好，地址是 `skins/assets-manifest.js` 的 `PROP_BASE`，不给 `art` 就用它；以后换图用新前缀。取不到就不画，流程照走 |
| `voice` | 可不给。故事能朗读时给 `on` / `off`，才出现「再讲一遍」「先别讲」「接着讲」 |
| `snack` | 可不给。饼干还剩几块，默认 3，只在手机上算 |

## 返回
业主定的：先回故事，再按才离开。页面左上角返回和手机返回键都先调 `this.selectComponent('run-pet-mode').back()`：返回 `true` 就是它自己收起、回故事了，页面别动；返回 `false` 才走离开那一套。玩着小游戏时按也是直接回故事。

## 上面盖着面板
`freeze(true)` 停在这一格（钟、地面、骰子、循环动画），`freeze(false)` 接着走；和切后台各算各的，两样都没了才走。

## 事件
- `done {anchor, snack, end?}`：回到故事。`end` 为真是这一章走完了，故事翻到最后。
- `act {type:'pet.play', payload:{play, win:true, stop}}`：玩成了，每站一次，输了不发。总控去调 `deed`，把回来的整份状态放进 `run`；`run.gifts` 里有了这一站就演。六秒没回来玩家能再点一次，这时会再发一遍，`deed` 重复发没事。
- `act {type:'pet.take', payload:{stop, part}}`：捡到那一块，外面记到 `leg.got`。
- `act {type:'pet.story', payload:{do:'again'|'pause'|'play'}}`：问答里点到的，没有朗读就不用管。
- `feel {name}`：`press` `tick` `hit` `bad` `win` `arrive`（走到了、走完一章） `cheer`（小游戏赢了） `bounce` `crit`。

`dice`、`d20` 用 dice 组那颗骰子，玩的时候多一块 WebGL 画布（一共两块），玩完就收；起不来就用画好的那张，照样能玩完。

## 说点别的（默认关）
- `data.chat` 给 `true` 才出现：问话那排最后多一格，点了换成输入框。总控自己从 `getApp().globalData.features.petNpcChat` 读，只认 `true`，页面不用给。
- 发出去：`act {type:'pet.chat', payload:{id, text, pet, stop, v:1}}`。回话叫 `heard(id, {ok:true, line, ai:true})` 或 `heard(id, {ok:false, why})`；不叫也行，三秒到了它自己用现成的台词接上。
- 返回键先叫 `chatFold()`：输入框开着就收起并回 `true`。`back()` 里已经带着。
- `why` 只用来挑台词：`topic` 说不告诉，`unsafe` 说只管玩，`off` `limit` 说路上那几句，其余请他再说一遍。打的字像是心里难受的，一律用「我心里难受」那两句。

## 站在场景图上
- `run-ground` 带 `scene` 和 `dim=0.2`，图、影子、倒影都在它里面；这一屏只铺一层图的平均色，图露出来以前不黑。
- 四套五色都站自己那张图，不借色，也没有老地面那条路。纸本默认色的图是深底，字和控件用浅的那一份（`ink.js` 的 `NIGHT`）。
- 不叫 `road()`：走一截就 `gaze` 压近一点（从打开时的 0 到 1.2），它自己往前走几步再回来。
- 摆件的影子由 `run-ground/pic.js` 的 `stand` 画：贴地一道最黑的、外面一圈软的、顺着主光倒下去一条。到站不再有彩色的圈。
- 截图：`node tests/playrun/dg-scene/shot.js <输出目录> <清单.json>`。

## 摸一件
- `run.canTouch` 是真，托盘里才有那颗星，数字照抄 `run.stat.luck`；没有这个字段就什么都没有。
- 点它或丢给宠物：`act {type:'touch', payload:{stop: run.road.now}}`，一次只发一回。总控去调 `touch`，把整份状态放进 `run`；`run.touched` 里有了这一站才弹出来，收下以后数字才换。
- 没成：`data.touchFail` 加一（从 0 数），星飞回原处能再点。不给也行，10 秒没回它自己回去；晚到的结果照样演一次。
- 切后台、关掉时已经摸到的算收了，不再演。
- 截图：`node test/pluck-shot.js <输出目录>`。
