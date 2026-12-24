# run-duel 怎么接

整场掷骰只放这一个组件：地面和宠物（`run-ground`）、骰子（`run-die/engine`）、输赢（`run-win/engine`）都在里面。两块画布：下面一块二维，上面一块 WebGL。

```xml
<run-duel id="duel" show="{{on}}" hold="{{falling}}" look="{{look}}" pal="{{pal}}" pet="{{run.pet}}" reduced="{{reduced}}" run="{{run}}" result="{{result}}" data="{{duel}}" bind:act bind:done bind:feel />
```

- `data`：`{kind:'first'|'mid'|'end', from:{x,y,w}, icons:{clue, side}}`。`kind` 不给就按 `run` 自己认；`from` 是正文里小骰子的位置。没给图、图取不到用爪印；线索没给图就用 `run.clue` 的字缩成小纸条。
- `hold`：真的时候照常淡入、骰子照常落地，但不能抓、没有箭头、不示范。变成假才轮到玩家。故事页那一页倒下去的 560 毫秒用它。减弱动态不用倒，直接给假。
- **它不铺底色。** 故事页的背景要一直在后面，正文要由故事页自己藏：先把那一页倒下去、字淡到 0，再把 `hold` 放开。不藏，字会从地面后面透出来。
- `act`：`start {}`、`roll {at}`、`reroll {at}`、`accept {at}`、`nudge {at, seq}`、`refresh {}`。拿到新的一局状态就放进 `run` 或 `result`，两个都放也只演一次。
- **没成要告诉它**：`selectComponent('#duel').fail(why)`，或者把 `{errorCode}` 放进 `result`。`core/run-api.js` 的 `ok:false` 直接传 `why`。它自己数 35 秒（`beat.js` 的 `NET.wait`，和 `run-stage` 的 `HOLD` 一样长）；这段时间里小写的 `slow`、`net` 不理，骰子接着滚，别的（`login`、`update`、`conflict`、`refused`）马上收。
- `feel {name, step}`：`step` 是加成那几下比平常高几级音（扣的往下），`core/haptic.js` 换成播放速度交给 `onCue`；现在没有接声音，只有震动。`name`：`stomp grab shake bounce slam crit tick last leap hit win big close luck lose burn press gain`。
- `done`：`{kind, n, total, need, ok, crit, lucky, rerolled, extra, base}`。另有 `off`（没开掷骰）、`blocked`（现在掷不了，照 `run` 重新决定演哪个）、`resumed`（回来接着分点）。
- 路上、结尾：`done` 以后自己淡掉，路上那颗在 420 毫秒里飞回 `from`；请等 460 毫秒再拆组件。开局：`done` 以后画面留着给 `run-open`、`run-points`，`show` 变假才收。
- 开局赢了又有线索：输赢那段演到交接的时候就发 `done`，灯还亮着，自己慢慢收。从 `done` 起宠物听 `run-open` 的。开局两行大字也归 `run-open`，这里不画。
- 盖在上面的组件：`geo()` 给 `{die, rival, pet}`；`cue(who, what, args)` 让 `die`、`rival`、`pet` 做事，`cue('cam', 'to'|'by', [{dz, dx}])` 挪镜头。`throw / land / abort / free` 不许从外面叫。

## 自己会处理的
- 页面隐藏、来电：没松手的骰子放回手里，不发请求；回来接着演。
- 显卡丢了：先换成平面的两颗接着走，同时换一块新画布，等手上没动静再变回立体的；换两次还不行就一直用平面的。没有 WebGL、写不出数字也是平面的，步骤一步不少。
- 骰子那块画布从头到尾盖整屏，一次都不换大小。只有一边最多 1365 的老手机（`utils/canvas-scale.js`）平时只盖屏幕下面约七成；骰子出了这一段、输赢的光、按返回，自己换回整屏，停稳了再收回来。
- 手里那颗占屏宽三成三，镜头是它自己那套平的；扔出去 0.7 秒里换成场景的镜头和大小（`run-die/engine/die.js` 的 `hand`）。能按的地方还是原来那么大。
- 中途换 `look`、`pal`：同一块画布重画，演到哪还在哪。`reduced` 只在打开那一刻看。

## 依赖
`index.json` 指着 `../run-ground/index`。

## 按返回
`data` 里多给 `back: true`（`kind`、`from` 照旧），留 600 毫秒再拆。骰子缩回 `from`，快到时换成正文里那张图；没给 `from` 就两颗都不缩，整层 400 毫秒淡完，中途补给一次也认。减弱动态 200 毫秒淡掉。收的时候什么都不报，只有「扔出去了、还没问过服务器」会补发那一次 `roll` / `start`，总控要放行。

### 只有一只宠物
台上那只能自己走到右下角、变小，620 毫秒，和故事页那一只对上。故事页要接两句：
1. 按返回时先别露右下角那只（连它的气泡、小箭头）。量好它的 `box()`（屏幕坐标 `{x, bottom, h}`），放进 `data.corner`；没量好可以晚点补给。那一页没有它、或者结局把它藏着，就不给，台上的跟着这一屏淡掉。
2. 收到 `bind:cue` 的 `{who:'page', do:'home'}` 就露出它本人，小箭头用 180 毫秒淡进来。`run-duel` 过 80 毫秒才拆，总控要等到 700 毫秒。

减弱动态不走，也不发 `home`：台上的直接收，右下角那只 240 毫秒淡进来。

## 引导和摇手机
- 轮到你掷就出「摇一摇手机」，不能摇就出「往上划，掷出去」。开局要等 `run-open` 的 `cue('guide', 'open')`，6 秒没等到自己出。问要不要再掷那一步不出。总控不用做什么。
- 手一按上骰子（或摇起来），开局那两行马上退：两个组件用 `run-open/engine/touched.js` 直接通气，总控不用接。
- 满 35 秒没回，骰子才回手边，这句换成「再试一次」；再扔走的还是原来那条路，服务器认得，不多掷。那以后结果才到，直接演，不用再扔。
- 切到后台的那一段不算进 35 秒。
- 等回话时再点，只轻震一下，不重复发。
- 字和时间在 `engine/guide.js`，摇的门槛在 `engine/shake.js` 的 `RULE`，大小位置在 `index.wxss` 的 `.dz__guide`、`.dz__ph`。
- 监听走 `utils/play-shake.js` 的 `holdAccelerometer`：全小程序一份，读数只给最后开的那个。故事里的硬币、骰子同时开着也不抢，这边放手它们接着听。恢复球和掷骰不同时出现。
- **别在掷骰盖着的时候让底下的组件重新开监听**：后开的在最上面，读数会被它拿走。
- 第一次开会走 `pages/play` 自己的 `showPrivacyGate()`，是页内弹窗，不换页。弹着时画面照常。

## 加成那几条
停住先顿一拍，再一条一条飞进骰子，数字跳一次、震一下；过门槛那条前面停半口气，骰子当场变成过的颜色。时间表在 `beat.js` 的 `sum`，从停住到出输赢不超过 1.5 秒。点一下跳到底（`flow.js` 的 `dump`）。`icons.deed` 不再用。
路上和结尾，等你掷的时候镜头会自己退一点，让骰子不压着下面那行字；外面用 `cue('cam', …)` 叫过镜头就照外面的。

## 宠物不出屏、开局的底
- 谁挪宠物都走 `pet.place`：按这只、这个动作最宽的那一格（`engine/reach.js`）往屏里收，放不下再站远一点，最多小到九成。换了宠物的图要重量那张表，测试用的逐帧宽度在 `test/reach.json`。
- 开局（连着分点）自己垫一块整屏的实色（场景图还是 run-ground 铺），故事页后面是什么都透不出来；路上、结尾不垫。总控那边能省的见 `docs/delivery/dice-run/cover-patch.md`。

## 骰子落得重（23 号）
- 数只在 `engine/thud.js`：影子、颗粒、沉、震动等级。和网页 `proto/run/src/thud/core.js` 一个字节不差，改一边就两边一起换。
- 影子两处画：`run-die/engine/shadow.js`（骰子那块画布）和 `run-ground/pic.js` 的 `dice`（场景图上）。溅在 `engine/puff.js` 的 `thuds`。
- 听骰子的 `hit {i, k, wall, x, z}`、`reach {ms}`、`flick`；22 号没到以前听老的 `bounce {i, v}`，第一下当 1，后面照比例。
- 震动用现成的名字：第一下 `stomp`，第二下 `bounce`，再往后不震。结果还没到、一直在滚的时候不震。

## 旧 d20 的六样、花幸运补点
没有下面这些字段，除了加成那几条用自带的原因，画面和以前一样。
- 门槛大于 20：它那颗上写 18，旁边挂 `need-18`（`fields.js` 的 `rivalOf`）。
- 掷之前：`run.ahead`（整份状态最外层，算给 `canRoll` 那一颗）或 `run.mid.ahead`、`run.end.ahead`，`{bonus, mode, why}`。全部加成写在宠物右边，一样一条：图形、原因、「+2」。原因用服务器的 `label`，没有就用 `core/pet-words.js` 的 `WHY`；`mode` 有 `why` 再多一行，放在最上面。放不下只露三条，往上滚一遍。
- 掷完：`rolls`、`mode`、`why`、`fumble`，`bonus` 里的 `thought`、`mod`（`n` 可以是负数）、`touch`、`luck`。扣的先走。`fumble` 只在 `ok` 是假的时候演。
- 两颗：`run-die/engine/pair.js`。外面照旧只跟 `die` 说话，它是留下的那颗；`die.mate` 是另一颗，点数从 `land(n, {other})` 给。加了主从以后 `die.land` 会换成新的，要先接上再取。
- 差一点：`canNudge` 且手里有幸运，问的那一屏多一个「+1 ★n」。点了发 `nudge {at, seq: nudges}`，8 秒没回可以再点，还是同一个 `seq`。没成照旧叫 `fail(why)`。
