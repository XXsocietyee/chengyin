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
| `anchor` | 故事读到哪，`done` 里原样还回去 |
| `art` | 图的底址 `{base, ext?, map?}`。`tools/run-assets/pet-props/` 里四个文件夹整批放上去：`paper/` `snow/` `night/` 各 92 张，画在地上用，跟着地面选（灯不一样）；`pic/` 44 张，按钮和故事角落头顶那张用。按 `base + paper/o-clock.webp` 取；会动的层是 `o-clock-min.webp` 这样，球和饼干是 `x-*.webp`。旧的那批内容换过，要用新前缀。取不到就不画，流程照走 |
| `voice` | 可不给。故事能朗读时给 `on` / `off`，才出现「再讲一遍」「先别讲」「接着讲」 |
| `snack` | 可不给。饼干还剩几块，默认 3，只在手机上算 |

## 返回
业主定的：先回故事，再按才离开。页面左上角返回和手机返回键都先调 `this.selectComponent('run-pet-mode').back()`：返回 `true` 就是它自己收起、回故事了，页面别动；返回 `false` 才走离开那一套。玩着小游戏时按也是直接回故事。

## 事件
- `done {anchor, snack}`：回到故事。
- `act {type:'pet.play', payload:{play, win:true, stop}}`：玩成了，每站一次，输了不发。总控去调 `deed`，把回来的整份状态放进 `run`；`run.gifts` 里有了这一站就演。六秒没回来玩家能再点一次，这时会再发一遍，`deed` 重复发没事。
- `act {type:'pet.take', payload:{stop, part}}`：捡到那一块，外面记到 `leg.got`。
- `act {type:'pet.story', payload:{do:'again'|'pause'|'play'}}`：问答里点到的，没有朗读就不用管。
- `feel {name}`：`tap` `tick` `hit` `bad` `win`。

`dice`、`d20` 赢了不发奖励（M4-d 任务书定的）。
