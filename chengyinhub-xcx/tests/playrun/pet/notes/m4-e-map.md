# M4-e 网页对照表：路上的东西会动

出处在 `proto/dice-run` 分支 `proto/run/site/`。小程序文件在 `chengyinhub-xcx/pages/playrun/components/run-pet-mode/`。图在 `tools/run-assets/pet-props/`，106 张共 612 KB。
图是斜 20 度拍的一个角度；角度、快慢、幅度都是原型的数，写在 `move.js`。

| 网页元素 | 出处 | 小程序文件 | 做到没有 | 差在哪 |
|---|---|---|---|---|
| 留声机：摇把、唱片、喇叭 | props.js `gramo` | move.js `gramo` | 换了做法 | 摇把是侧面转的，用「杆变短、把手走扁圈」画；原型的唱片一圈一样，转了看不出来，加了一小片反光跟着转 |
| 电报机：杆压下、灯亮 | props.js `telegraph` | move.js `telegraph` | 做到 | |
| 大钟：平时走真时间、敲时指针跟着走、铜钟晃着停 | props.js `clock` | move.js `clock`、games/strike.js | 做到 | 钟面外多一圈标出「到顶上敲」，网页没有 |
| 路牌转 | props.js `sign` | move.js `sign` | 换了做法 | 正反两张压扁，没有近大远小 |
| 大门：敲时一震、对一串开三分之一 | props.js `gate` | move.js `gate` | 换了做法 | 门扇压扁，没有近大远小；开到底左扇看不见（网页剩一条边） |
| 梧桐树：树冠摆 | props.js `tree` | move.js `tree` | 做到 | |
| 保险柜：转盘、把手 | props.js `safe` | move.js `safe` | 换了做法 | 转盘是正面拍的一张在斜着的柜面上转，比网页宽一点点 |
| 老井：辘轳、桶、绳 | props.js `well` | move.js `well` | 换了做法 | 摇把同留声机；木轴本身不转，转了也看不出 |
| 电表：旋钮、铝盘 | props.js `meter` | move.js `meter` | 换了做法 | 铝盘一圈一样，转的是盘边那块红记号 |
| 收音机：旋钮、红针、喇叭 | props.js `radio` | move.js `radio` | 做到 | |
| 老船：晃、三团烟 | props.js `boat` | move.js `boat` | 做到 | 减弱动态时烟停住 |
| 大印章：砸下再起 | props.js `seal` | move.js `seal` | 做到 | 网页松手会再砸一次，这里只在按下时砸 |
| 套娃：晃，说话时小跳 | props.js `doll`；play3d.js `askIt` | move.js `LEAN`、games/ask.js | 做到 | |
| 机器人：发条、眼睛、手、头 | props.js `robot` | move.js `robot` | 换了做法 | 头是五张连续的图；手前后摆用变短表现；发条压扁 |
| 放映机：片盘、光束 | props.js `projector` | move.js `projector` | 做到 | |
| 绿信筒投中一缩 | play3d.js `toss` `P.hop` | index.js `whole` | 做到 | |
| 石柱、被选中时抖 | props.js `column`；play3d.js `seek` | games/hide.js | 做到 | 补了图，不再拿树顶替 |
| 相机、画架、石桥栏、石柱廊、木箱 | props.js | — | 不动 | 任务书定的。太空里都跟着轻轻浮 |
| 东西永远在宠物身后，走近一点点变大 | play3d.js `setLeg` `road` | index.js `stage` | 做到 | |
| 没有东西只有字的站 | play3d.js `wordOf` | index.wxml `rm__word` | 没改 | 仍是 wxml 的平字，会在宠物上面 |
| 刨到的那块：转着浮着，点了飞进托盘 | play3d.js `part` | index.js `stage` `take` | 做到 | 网页在头顶，这里在手边，躲开气泡；转用压扁 |
| 头上顶着的纸，做成后带章 | play3d.js `card` | index.js `wear`、sprites.js `stamp` | 做到 | |
| 盖章：纸飞过来、落章、一震 | play3d.js `play` 收尾 | index.js `stage` | 做到 | |
| 球：四种样子、飞、弹地扬尘、叼着 | play3d.js `ball` | index.js `throwBall` `stage` | 做到 | 弹地不震动。托盘里那颗仍是样式画的，纸本那颗是圆的，扔出去是折纸的 |
| 饼干：跳进嘴、三口吃掉 | play3d.js `eat` | index.js `eat` `stage` | 差一点 | 没有掉渣：地面的扬尘不能换颜色，也不能离地 |
| 拎起来、跳的离地 | play3d.js `lift`、`hopg` | index.js | 做到 | 用 `raise(h)` |
| 接、投：水滴溅开、落点扬尘 | play3d.js `grabs` `toss` | games/catch.js、toss.js | 差一点 | 扬的是地面颜色，不是水的蓝色 |
| 跳：四块垫子，踩到亮 | play3d.js `hopg` | sprites.js `pad` | 做到 | 当场画，不要图；踩下去不往下沉 |
| 对：影子 | play3d.js `fit` | sprites.js `ghost` | 做到 | 影子用待机第一帧 |
| 拍：相片 | play3d.js `pose` `snap` | sprites.js `shot` | 做到 | 相片要再取一次小图，慢的话先空一下 |
| 摇：画着圈转 | play3d.js `turn` | games/turn.js | 换了做法 | 网页要绕着摇把画；这里在哪儿画圈都算，小屏上摇把靠边，绕着它画不开 |
| 问、木头人、比大小、数秒 | play3d.js | games/ | 只保证能跑 | 任务书定的。字和骰子还是 wxml |
