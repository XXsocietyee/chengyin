# 网页对照表 · run-duel（较量）

原型在 `proto/dice-run` 的 `proto/run/src/`，小程序在 `components/run-duel/`。「齐」是做到了，没有看得出的差别。截图在 `shots/r2-a/`、`shots/r5-duel/`。

## 图和字
| 网页元素 | 原型 | 小程序 | 做到没有、差在哪 |
|---|---|---|---|
| 地面、宠物 | `dice.js:50`、`stage.js:72` | `index.wxml` 的 `run-ground` | 接好了。画归 pet 组，截图用的是它的真代码 |
| 不铺底，故事的背景透出来 | `stage.js:2` | `index.wxss` `.dz` | 齐。城市五种配色并排看过 |
| 故事的字怎么藏 | `stage.js:102` `tip、108` `enter` | 不在这里 | 归故事页：那一页倒下去、字淡到 0，再放开 `hold`。这里不藏，写在 `HOOK.md` |
| 地上那摊光跟着骰子、宠物 | `stage.js:82、83` | `engine/lamp.js` → `run-ground.glow` | 齐 |
| 骰子和地一样亮时脚下变色 | `stage.js:59` `under、61` `look1` | `engine/lamp.js` | 齐。取样的九个点也一样，城市白色原来没光，修了 |
| 骰子磕地荡一圈 | `stage.js:82` | `engine/lamp.js` `hit` → `ripple` | 齐 |
| 末世进场水面荡两圈 | `stage.js:109` | 不画 | 原型画在写死的坐标上，镜头早走远了，网页上看不见；轻震照发 |
| 跺脚、越过门槛扬起的尘 | `play3d.js:46、136` | `engine/puff.js` | 齐：颜色取地面亮处，大小、快慢、多久散掉同一组数 |
| 开局两行大字，逐字升起 | `dice.js:57`、`run.css:38` | `run-open` 的 `ro__lead` | 这里原来也画了一份，删了，只留 `run-open` 的 |
| 宠物的气泡，跟着头走 | `dice.js:48`、`pet.css:36` | `engine/bubble.js`、`engine/ui.js` | 齐：位置差 1 像素以内，折行时宽 270，末行不剩单个字。有意不同：最多四行，放不下就缩字，让开胶囊；五个宠物贴各自的头顶 |
| 自带短句 | `dice.js:29` `SAY` | `engine/beat.js` | 齐 |
| 心 | `dice.js:58` | `engine/art.js` | 齐 |
| 做成的事、支线的物件图 | `run.js:42` | `data.icons` | 齐：同样 42 像素（多于 8 件时 36），图本身就是斜的，不另转。没给、取不到用爪印 |
| 线索缩成的小纸条、+2 | `dice.js:58`、`duel.css:23` | `dz__slip` | 齐，斜 4 度，四行一样长 |
| 箭头 | `dice.js:116`、`play3d.js:141` | `dz__arrow` | 齐：匀速升 2.4 个单位，1111 毫秒一轮，亮暗走半个正弦。有意不同：重掷以后网页没有箭头，这里有（业主要求该扔时一直看得出） |
| 按钮：再掷（几颗星）、认了，按下去轻震一下 | `dice.js:60、165、166`、`duel.css:11` | `dz__star2`、`dz__quit` | 齐，按下缩到 0.97。再掷那一下震的是烧幸运，不另加轻震 |
| 平面小骰子（飞进来、飞回去） | `dice.js:14、113、191`、`duel.css:7` | `dz__dot` | 齐。收场时别的都淡掉，这颗一直是实的 |

## 动效和节奏
| 网页元素 | 原型 | 小程序 | 做到没有、差在哪 |
|---|---|---|---|
| 进场：整场晚 200 毫秒淡入 340 毫秒，地平线从低 49 像素处抬上来 | `stage.css:6`、`play3d.js:119` | `index.wxss` `dz-in`、`stage.js` `low` | 齐，每格差 3 像素以内 |
| 开局的骰子从高处掉下来 | `die.js` `make` | `flow.js` `open`、`run-die` | 齐，原来直接在地上 |
| 从正文飞进来，它的眼睛跟着那颗 | `dice.js:114` | `ui.js` `arrive`、`flow.js` `watch` | 齐 |
| 结尾它从半空坐下来，震一下（`stomp`）、震亮骰子 | `dice.js:91、111` | `flow.js` `enter`、`pet-port.js` `drop` | 高矮齐。个头差 9.7%，要宠物组给缩放 |
| 没动手时逗你三样 | `dice.js:108` | `flow.js` `taunt` | 齐 |
| 把幸运那面转过来 | `dice.js:93`、`:117` | `die.turn` | 齐 |
| 幸运烧完，骰子转回 20 那一面 | `dice.js:93`、`:178` | `flow.js` `again` | 第五轮改对。以前传 20 被骰子截成 5，露出的是 1～5 那一圈 |
| 宠物换动作：直接换，没有叠化 | `dice.js:7`–`12` 的 `actor` | `run-pet/actor.js`（宠物组） | **没做到**：小程序叠 140 毫秒，看得见两个头。补丁在 `status/r5-duel-宠物不叠化.patch`，打上以后逐帧看过，没有了 |
| 宠物的动作到点不回待机，一直做到下一个动作 | `play3d.js:71` 掷骰时 `act.set` 是空的 | `engine/stage.js` `pet.act` | 第五轮改对。以前说完话、戳完、走一步都会先变回待机 |
| 拎着时它盯着、缩一点 | `dice.js:122` | `flow.js` `grab` | 齐 |
| 越滚越坐不住 | `dice.js:103` | `stage.js` `frame` | 齐 |
| 眼睛跟着骰子 | `dice.js:86` | `stage.js` `eyes` | 齐 |
| 走近时让开自己那颗 | `dice.js:88` | `stage.js` `clear` | 齐 |
| 快停时镜头压近、「别停那儿！」 | `dice.js:133` | `flow.js` `slow` | r6 才真的齐：以前两个数传反了，镜头是往旁边挪，不是压近。地面纹理不跟着动 |
| 落定、停一口气 | `dice.js:138` | `flow.js` `settled` | 齐 |
| 加成飞进去，四套四种走法、拖尾 | `dice.js:35`、`:74`、`:151` | `path.js`、`ui.js` `lob` | 齐 |
| 越过门槛：停、跳、它慌 | `dice.js:148`、`:152` | `flow.js` `jump` | 齐，停 400 毫秒。那一颗不另外提亮（网页没有，第五轮去掉） |
| 幸运面：先得意、再停 | `dice.js:143` | `flow.js` `settled` | 齐 |
| 20：加成自己退下去 | `dice.js:153` | `flow.js` | 齐 |
| 一步步走过来收骰子，走到以后每 1.5 秒动一下 | `dice.js:167` | `flow.js` `choose` | 齐，宠物位置每格差 1 像素以内（骰子停的地方不一样的那几格除外） |
| 几颗星从按钮上一起扑进去（震 `burn`）、幸运烧光 | `dice.js:173、176、178` | `flow.js` `again`、`ui.js` `burn` | 齐，星的大小和排法跟按钮上一样 |
| 加成从飞到的地方一样接一样退回原位 | `dice.js:163` | `ui.js` `refill`、`ease.js` | 齐，同一条曲线 |
| 飞回正文 | `dice.js:187` | `stage.js` `leave` | 齐 |
| 开局后把灯收掉，宠物和骰子交出去 | `dice.js:184、189` | `flow.js` `finish`、`cue` | 齐 |
| 推镜头（分高下那一下） | `win.js:137` | `ui.js` `lens` | 齐，两块画布一起放大 |

## 状态、手势、震动、读屏
| 网页元素 | 原型 | 小程序 | 做到没有、差在哪 |
|---|---|---|---|
| in / wait / roll / sum / show / ask / done | `dice.js:3` | `flow.js` | 齐，多一个 `net`（等服务器） |
| 拎、拖、甩、点一下就掷 | `dice.js:122`–`125` | `stage.js` `hand` | 齐 |
| 手势被打断 | `dice.js:125` | `flow.js` `release` | 有意不同：放回手里，不算扔 |
| 点一下快进 | `dice.js:71、123` | `flow.js` `hurry` | 齐 |
| 再拎骰子也算重掷 | `dice.js:123、170` | `stage.js` `hand.down` | 齐 |
| 震动 | `dice.js` 各处 `vibrate` | `feel` | 齐：跺脚 `stomp`，手里晃 `shake`，烧幸运 `burn`，越过门槛 `leap` |
| 减弱动态 | `dice.js:13、70` | `reduced` | 齐：每步 ≤120 毫秒，示范换成亮着等加箭头 |
| 没有 WebGL | `dice.js:55` 直接给结果 | `engine/flat.js` | 更好：平面骰子，一步不少 |
| 读屏 | `dice.js:46、58、117、165` | `aria-*` | 写了，真机没听过 |
| 示范（业主追加，原型没有） | — | `core/nudge.js` | 进来一次，五秒没动再一次，手一碰就停 |
| 声音 | `SFX.*` | — | 先不做 |

## 落定到能点下一步（毫秒，假时钟，真骰子真输赢）
开局：赢 2288，险胜 2688，输 2096，20 2688。
路上：赢 2000，越过门槛 3744，差一点 3472，差得远 2432，幸运 3536，20 2704，没有幸运可烧 2480。
结尾：赢 3856，越过门槛 3856，输 2608，20 2944，幸运 3632。
开局险胜、掷出 20 各被看门狗截掉了末尾约 100、180 毫秒的余光，好给递线索的 1264 毫秒留够；`run-win` 会叫 `onHand` 以后就不截了。
都在 4000 以内。用例：`test/stage.test.js` 第一条。

## r6 改的（`shots/r6-duel/`）
| 项 | 原型 | 小程序 | 现在 |
|---|---|---|---|
| 结尾它说的话 | `dice.js` `SAY.end` | `engine/fields.js` `STOCK` | 服务器给的是默认那句时说「这回，我可不让你。」；作者自己写过的照作者的 |
| 宠物多大 | `dice.js` `g.pu` 186／204 | `index.js` `TALL` | 平常 186、结尾 204 像素，和屏幕多高无关。要 `run-ground` 收 `data.tall`，补丁在 `status/r6-duel-宠物大小.patch`，没打上之前还是老样子 |
| 骰子脚下那摊地的颜色 | `stage.js` `look1` | `engine/lamp.js` | 取样点的间距改成按深度算，和网页取在同样的九个点 |
| 掷完骰子飞回去时它抬头看 | `dice.js` `out` `eyes(p.x)` | `stage.js` `leave` | 补上了 |
