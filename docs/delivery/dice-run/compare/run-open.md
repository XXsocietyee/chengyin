# run-open 对照表
原型在 `proto/dice-run` 的 `proto/run/src/`。小程序路径相对 `components/run-open/`。

| 元素 | 原型 | 小程序 | 做到没有，差在哪 |
|---|---|---|---|
| 字：跟我摇骰子 / 决定你的点数 | `open.js:11`、`run.css:38` | `engine/say.js`、`index.wxml` | 做到，先用服务器的 `say.lead` |
| 动效：字一个个从下面长出来、弹一下 | `run.css:39` | `index.wxss` `ro-lead` | 做到 |
| 动效：出手后字退下去 | `run.css:41` | `is-bye` | 做到 |
| 状态：赢了有线索／要补点／输了收回去／没线索，走哪一条 | `open.js:12-13` | `engine/flow.js` `after` | 做到。赢没赢、补几点只看服务器 |
| 镜头：退到两颗骰子都在纸条上面 | `open.js:19` | `engine/view.js` `back` | 做到，发 `cam`。矮屏（不到 700）多退一点，骰子会变小 |
| 图：纸条，奶白、斜一点、有影子 | `duel.css:19` | `.ro__paper` | 做到 |
| 字：两行断在标点后 | `text-wrap: balance` | `balance` | 做到。长线索字收到 18、16 |
| 动效：走两步、停、再走两步、推到你手里 | `open.js:29-36` | `clue` | 做到，时间一样 |
| 台词：……拿去吧。 | `open.js:7,36` | `say('give')` | 做到 |
| 动效：推完它自己走回去、难过 | `open.js:36` | 同上 | 做到 |
| 按钮：收进背包 | `open.js:24` | `.ro__btn` | 做到，点纸条也行 |
| 动效：纸条往下掉、变小、歪 | `open.js:25` | `engine/handoff.js` `fall` | 做到。原型压扁成薄片，这里改成边掉边淡 |
| 动效：晃两下的那张折纸（tuck） | `open.js:41-43` | `tuck` | 做到。原型是立体的、会被身子挡住；这里画在普通视图上，后半截淡掉 |
| 台词：先不给，路上再问我。 | `open.js:7,42` | `say('keep')` | 做到 |
| 动效：塞回去以后坐扁、扬尘 | `open.js:43` | `cue pet squash / puff` | 做到，尘归 run-ground 画 |
| 顺序：塞的时候就开始分点 | `open.js:43` | `tuck` | 等塞完再开始，晚 220 毫秒：总控一换组件，塞到一半的纸会没了 |
| 台词：我分你 N 点。 | `open.js:47` | `share` | 做到 |
| 动效：光点一颗颗飞，四套主题四种飞法，带尾巴 | `open.js:48`、`dice.js` PATH | `engine/path.js` | 做到 |
| 动效：它那颗暗下去，你的数字涨上来 | `open.js:48` | `rival.heat`、`die.face` | 做到 |
| 台词：没事，路上还有机会。 | `open.js:7,13` | `say('none')` | 做到 |
| 手势：点一下快进 | `dice.js` hurry | `onHurry` | 做到，一步不少 |
| 示范：纸条往背包那边探一下、按钮亮一下 | 原型没有 | `core/nudge.js` | 加的。减弱动态时按钮外面一圈 |
| 震动：递过来、收起来、塞回去 | `open.js:25,36,43` | `feel clue` | 做到 |
| 震动：补一点一下 | `open.js:48` | `feel tick` | 做到 |
| 减弱动态 | `open.js:26,40` | `reduced` | 做到 |
| 读屏：大字、纸条、按钮 | `open.js:23` | `aria-label` | 做到，**未在真机听过** |
| 声音：paper、每点一声 | `open.js:25,42,48` | — | 先不做 |

用时（假时钟，从 run-duel 说演完算起）：线索递到能点「收进背包」1264；补 1～5 点 848～1360；收回纸条 752；赢了没线索 128，输了没线索 704。递纸条时点一下能快进。从骰子落定算的总数见 `status/r2-b.md`。
