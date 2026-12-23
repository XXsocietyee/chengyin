# M4-c 网页对照表：宠物模式

出处都在 `proto/dice-run` 分支 `proto/run/site/`，行号是函数名附近。小程序文件都在 `chengyinhub-xcx/pages/playrun/components/run-pet-mode/`。

| 网页元素 | 出处 | 小程序文件 | 做到没有 | 差在哪 |
|---|---|---|---|---|
| 从故事页点右下角宠物进来 | pet.js `mount` | HOOK.md | 不归这里 | 由故事页把 `show` 变真 |
| 「听故事 / 宠物模式」开关 | pet.js `seg` `face`；pet.css `.wseg` | index.wxml `rm__seg` | 换了做法 | 写「故事」和这只宠物的名字，点「故事」直接回去；位置在胶囊下面一行 |
| 「听故事」那一面：箭头、距离、字幕、重听、下一段 | pet.js `lis` | — | 没做，任务书定的 | 用现有的。给 audit：看现有小程序有没有「重听」「下一段」「转弯提示和街名」 |
| 箭头和米数 | pet.js `dist` `arrow` | index.wxml `rm__way` | 做到 | 不写站名、不写街名（已定） |
| 四种地、灰尘、脚印、影子、地往后退 | play3d.js `GROUND` `frame` | run-ground（M4-b） | 不归这里 | 这里只调 `road(n)` |
| 字和控件跟着地面换色 | play3d.js `GROUND.ink` `paint` | ink.js | 做到 | 和 skins 的故事页颜色不同，原因写在文件头 |
| 路尽头立着的东西，走一米近一米 | play3d.js `setLeg` `road` | leg.js、index.js `scene` | 做到 | 用图，不是三维：不会转，留声机喇叭、电表转盘等自己会动的部分不动 |
| 没有东西、只有字的站 | play3d.js `wordOf` `block` | things.js `of`、index.wxml `rm__word` | 换了做法 | 普通粗体字，没有立体厚度 |
| 东西永远在宠物身后 | play3d.js 深度 | index.wxml `rm__touch` | 差一点 | 东西是画布上面的图片，叠到时会盖住宠物。`run-ground.things()` 收的是图片对象，这里拿不到画布，没法用；见 PR「接口上想加的」 |
| 走过一半刨出缺的那块、举起来、点一下飞进托盘 | play3d.js `road` `brain` `take` | leg.js、index.js `dig` `take` | 做到 | 网页顶在头上，这里举在手边，不和气泡叠。飞的弧线没做：手边那块收掉，托盘里那块出现。扬土由 run-ground 的 `puff` 做，这里用压扁和震动 |
| 90 米内嗅、20 米内到了 | pet.js `tk`、`tick` | leg.js | 做到 | 每件事一段路里只有一次；定位来回跳也不重来 |
| 头上顶着的那张纸 | play3d.js `card`；pet.js `same` | — | 没做 | 纸要画在宠物同一块画布里才跟得上身子，run-ground 没有这个入口；见「接口上想加的」 |
| 招呼、路上一句、到站一句、十八样东西各一句 | pet.js `SAY` `LINE`；legs.js `NEAR` | lines.js | 做到 | 名字写 `{pet}` |
| 答对答错、给线索那几句 | pet.js `SAY.ok/bad/hint` | — | 不归这里 | 做题时的，M4-a |
| 打字、按住说话、接 AI、聊天记录 | pet.js `send` `think` `talkOn` | — | 没做，已定 | 改成点选项 |
| 写好的问答十七条 | pet.js `KNOW` | lines.js `QA`、index.wxml `rm__asks` | 换了做法 | 全部做成选项，跟当下有关的在前，横滑。「去哪」原来答站名，改成「跟着我」；「包子铺」改成「包子味」；劝人找人帮忙那条拆成三句。「再讲一遍 / 先别讲 / 接着讲」要外面给 `voice` 才出现 |
| 认不出的话随口应一句 | pet.js `BACK` | — | 没做 | 不打字就没有认不出的话 |
| 把东西拿给它看、多了一条路 | pet.js `showIt` `heard2` | — | 没做 | 带剧情。给 audit |
| 戳：头、肚子、脚各一种反应，连着戳换话 | play3d.js `touch` | index.js `poke` | 做到 | 手指按下去的凹陷没有，用整个身子歪和压扁代替 |
| 摸 | play3d.js `move` | index.js `onMove` | 做到 | 毛不跟着手指走；飘出来的橙色毛絮没做 |
| 拎起来、甩出去、落地 | play3d.js `lift` `land` | index.js `lift` `drop` | 差一点 | 左右跟手；离地要 `raise(h)`，run-ground 还没有，现在脚不离地。甩出去是跑过去，不是飞过去 |
| 点地它走过去闻 | play3d.js `tap` `ping` | index.js `tapGround` | 做到 | |
| 没人理：四处走、四十秒睡着、动一下醒 | play3d.js `brain` | index.js `tick` `wake` | 做到 | |
| 扔球、弹地、叼回来、欢呼 | play3d.js `throw`；pet.js `thrower` | ball.js、index.js `throwBall` | 做到 | 数值照抄；弹地的震动和扬尘没有 |
| 饼干：拖给它或点一下、凑过来闻、嚼三下、剩几块 | pet.js `feed`；play3d.js `eat` | index.js `eat` | 做到 | 网页没了就不显示；这里留着写 0，点了说「没有饼干了」 |
| 到站：欢呼、站到左边、托盘里那块发亮 | pet.js `arrive`；hands.css `.pm__part.now` | index.js `road` `tray` | 做到 | 有小游戏没玩时「回到故事」是次要的样子，玩过才最显眼 |
| 摇 | play3d.js `turn` | games/turn.js | 做到 | 网页不会输，这里 40 秒没摇动算输。摇把是一张会转的图，叠在机器原来的摇把上 |
| 敲 | play3d.js `code` | games/code.js | 做到 | 停手五秒它再敲一遍；90 秒封顶 |
| 正点 | play3d.js `strike` | games/strike.js | 换了做法 | 大钟的图里指针不会转，改成在钟面外圈走一个点；没有钟的东西照网页用表盘 |
| 接 | play3d.js `grabs` | games/catch.js | 做到 | 水滴溅开没做 |
| 藏 | play3d.js `seek` | games/hide.js | 做到 | 宠物不能单独缩小，所以站得更靠后，停下来以后再退到整个身子被柱子挡住。M4-b 导出的图里没有石柱，取不到就换成梧桐树 |
| 投 | play3d.js `toss` | games/toss.js | 做到 | |
| 另外八个小游戏 | play3d.js `GAMES` | games/（M4-d） | 画面接上了 | 逻辑看 m4-d-map.md。骰子是一块写着数字的方块；「拍」的取景框是一整圈，不是四个角 |
| 手势示范：转、点、甩、拖 | play3d.js `cue` | icons.js、games/_kit.js `hint` | 做到 | 五秒没动再来；减弱动态时不动 |
| 进度点、时间条、按钮、按住 | pet.js `ui`；hands.css `.pm__pips` | index.wxml | 做到 | 多了一圈标出「到这儿就赢」 |
| 不玩了 | pet.js `quit` | index.js `quit` | 做到 | |
| 赢了：给纸盖印 | play3d.js `play` 收尾 | index.wxml `rm__stamp` | 做到 | 盖的是站的序号 |
| 饼干 +1，幸运 +1 或提示 +1 | pet.js `won` `end` | reward.js | 换了做法 | 幸运和提示由服务器给，按 `run.gifts` 演；等着、断网能再点一次。饼干只在手机上 |
| 再来 / 回到故事 | pet.js `end` | index.wxml `rm__two` | 做到 | |
| 收起：停干净，回到读的那一段 | pet.js `close` | index.js `shut` `close` | 做到 | `anchor` 原样还；滚到哪由故事页做 |
| 提示音、哼唱、按键声 | play3d.js `tone` | — | 没做，业主说先不做 | 小游戏里音高和时机还留着，`_kit.js` 一行就能接回来 |
| 难度第二、三档 | play3d.js 各处 `lv` | games/*.js | 数值照抄 | 只测了第一档 |
