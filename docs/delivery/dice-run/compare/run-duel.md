# 网页对照表 · run-duel（较量）

原型在 `proto/dice-run` 的 `proto/run/src/`，小程序在 `components/run-duel/`。「齐」是做到了，没有看得出的差别。截图在 `shots/r2-a/`、`shots/r5-duel/`。

## 图和字
| 网页元素 | 原型 | 小程序 | 做到没有、差在哪 |
|---|---|---|---|
| 地面、宠物 | `dice.js:50`、`stage.js:72` | `index.wxml` 的 `run-ground` | 接好了。画归 pet 组，截图用的是它的真代码 |
| 不铺底，故事的背景透出来 | `stage.js:2` | `index.wxss` `.dz` | 齐。城市五种配色并排看过 |
| 故事的字怎么藏 | `stage.js:102` `tip`、`:108` `enter` | 不在这里 | 归故事页：那一页倒下去、字淡到 0，再放开 `hold`。这里不藏，写在 `HOOK.md` |
| 地上那摊光跟着骰子、宠物 | `stage.js:82`、`:83` | `engine/lamp.js` → `run-ground.glow` | 齐 |
| 骰子和地一样亮时脚下变色 | `stage.js:59` `under`、`:61` `look1` | `engine/lamp.js` | 齐。取一次亮度，按同一个亮度比挪 |
| 骰子磕地荡一圈 | `stage.js:82` | `engine/lamp.js` `hit` → `ripple` | 齐 |
| 末世进场水面荡两圈 | `stage.js:109` | `engine/stage.js` `open` | 齐 |
| 开局两行大字，逐字升起 | `dice.js:57`、`run.css:38` | `dz__lead` | 齐 |
| 宠物的气泡，跟着头走 | `dice.js:48`、`pet.css:36` | `engine/bubble.js`、`engine/ui.js` | 有意不同：只往上长，最多四行，放不下就缩字，让开胶囊。原型小屏会盖住脸 |
| 自带短句 | `dice.js:29` `SAY` | `engine/beat.js` | 齐 |
| 心 | `dice.js:58` | `engine/art.js` | 齐 |
| 做成的事、支线的物件图 | `run.js:42` | `data.icons` | 齐：同样 42 像素（多于 8 件时 36），图本身就是斜的，不另转。没给、取不到用爪印 |
| 线索缩成的小纸条、+2 | `dice.js:58`、`duel.css` `.dz__slip` | `dz__slip` | 齐，斜 4 度 |
| 箭头 | `dice.js:116` | `dz__arrow` | 齐，换成普通视图 |
| 再掷（几颗星）、认了 | `dice.js:165`、`duel.css` | `dz__star2`、`dz__quit` | 齐 |
| 平面小骰子（飞进来、飞回去） | `dice.js:14`、`:113`、`:191` | `dz__dot` | 齐 |

## 动效和节奏
| 网页元素 | 原型 | 小程序 | 做到没有、差在哪 |
|---|---|---|---|
| 从正文飞进来 | `dice.js:114` | `ui.js` `arrive` | 齐 |
| 结尾进场它一屁股坐下、震亮骰子 | `dice.js:111` | `flow.js` `open` | 齐 |
| 没动手时逗你三样 | `dice.js:108` | `flow.js` `taunt` | 齐 |
| 把幸运那面转过来 | `dice.js:93`、`:117` | `die.turn` | 齐 |
| 幸运烧完，骰子转回 20 那一面 | `dice.js:93`、`:178` | `flow.js` `again` | 第五轮改对。以前传 20 被骰子截成 5，露出的是 1～5 那一圈 |
| 宠物换动作：直接换，没有叠化 | `dice.js:7`–`12` 的 `actor` | `run-pet/actor.js`（宠物组） | **没做到**：小程序叠 140 毫秒，看得见两个头。补丁在 `status/r5-duel-宠物不叠化.patch`，打上以后逐帧看过，没有了 |
| 宠物的动作到点不回待机，一直做到下一个动作 | `play3d.js:71` 掷骰时 `act.set` 是空的 | `engine/stage.js` `pet.act` | 第五轮改对。以前说完话、戳完、走一步都会先变回待机 |
| 拎着时它盯着、缩一点 | `dice.js:122` | `flow.js` `grab` | 齐 |
| 越滚越坐不住 | `dice.js:103` | `stage.js` `frame` | 齐 |
| 眼睛跟着骰子 | `dice.js:86` | `stage.js` `eyes` | 齐 |
| 走近时让开自己那颗 | `dice.js:88` | `stage.js` `clear` | 齐 |
| 快停时镜头压近、「别停那儿！」 | `dice.js:133` | `flow.js` `slow` | 齐。压近的是骰子和宠物，地面纹理不跟着动（最多半步远，看不出） |
| 落定、停一口气 | `dice.js:138` | `flow.js` `settled` | 齐 |
| 加成飞进去，四套四种走法、拖尾 | `dice.js:35`、`:74`、`:151` | `path.js`、`ui.js` `lob` | 齐 |
| 越过门槛：停、跳、它慌 | `dice.js:148`、`:152` | `flow.js` `jump` | 齐，停 400 毫秒。那一颗不另外提亮（网页没有，第五轮去掉） |
| 幸运面：先得意、再停 | `dice.js:143` | `flow.js` `settled` | 齐 |
| 20：加成自己退下去 | `dice.js:153` | `flow.js` | 齐 |
| 一步步走过来收骰子 | `dice.js:167` | `flow.js` `choose` | 齐 |
| 几颗星一起扑进去、幸运烧光 | `dice.js:178` | `flow.js` `again` | 齐 |
| 加成回到原位 | `dice.js:163` | `dz-refill` | 齐 |
| 飞回正文 | `dice.js:187` | `stage.js` `leave` | 齐 |
| 开局后把灯收掉，宠物和骰子交出去 | `dice.js:184`、`:189` | `flow.js` `finish`、`cue` | 齐 |
| 推镜头（分高下那一下） | `win.js:137` | `ui.js` `lens` | 齐，两块画布一起放大 |

## 状态、手势、震动、读屏
| 网页元素 | 原型 | 小程序 | 做到没有、差在哪 |
|---|---|---|---|
| in / wait / roll / sum / show / ask / done | `dice.js:3` | `flow.js` | 齐，多一个 `net`（等服务器） |
| 拎、拖、甩、点一下就掷 | `dice.js:122`–`125` | `stage.js` `hand` | 齐 |
| 手势被打断 | `dice.js:125` | `flow.js` `release` | 有意不同：放回手里，不算扔 |
| 点一下快进 | `dice.js:71`、`:123` | `flow.js` `hurry` | 齐 |
| 再拎骰子也算重掷 | `dice.js:123`、`:170` | `stage.js` `hand.down` | 齐 |
| 震动 | `dice.js` 各处 `vibrate` | `feel` | 齐：跺脚 `stomp`，手里晃 `shake`，烧幸运 `burn`，越过门槛 `leap` |
| 减弱动态 | `dice.js:13`、`:70` | `reduced` | 齐：每步 ≤120 毫秒，示范换成亮着等加箭头 |
| 没有 WebGL | `dice.js:55` 直接给结果 | `engine/flat.js` | 更好：平面骰子，一步不少 |
| 读屏 | `dice.js:46`、`:58`、`:117`、`:165` | `aria-*` | 写了，真机没听过 |
| 示范（业主追加，原型没有） | — | `core/nudge.js` | 进来一次，五秒没动再一次，手一碰就停 |
| 声音 | `SFX.*` | — | 先不做 |

## 落定到能点下一步（毫秒，假时钟，真骰子真输赢）
开局：赢 2288，险胜 2784，输 2096，20 2864。
路上：赢 2000，越过门槛 3232，差一点 3472，差得远 2432，幸运 3536，20 2704，没有幸运可烧 2480。
结尾：赢 3552，越过门槛 3504，输 2608，20 2944，幸运 3632。
都在 4000 以内。用例：`test/stage.test.js` 第一条。
