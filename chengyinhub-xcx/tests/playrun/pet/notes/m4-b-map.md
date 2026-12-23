# M4-b 网页对照表

原型在 `proto/dice-run` 分支的 `proto/run/`，小程序在 `chengyinhub-xcx/pages/playrun/components/run-ground/`。

| 网页元素 | 出处 | 小程序 | 做到没有 | 差在哪 |
|---|---|---|---|---|
| 四种实地：纸、石板、雪、太空 | `site/play3d.js` `GROUND` `GFS` | `ground.js` `landJob` `land`，`themes.js` `LAND` | 做到 | 石板哪块深哪块浅和原型不是同一张图；原型里实地不随配色变，这里也不变 |
| 主题对应哪种地 | `play3d.js` `BY` | `themes.js` `LAND` | 做到 | |
| 掷骰的地，四主题 × 五配色，透明叠在故事底色上 | `src/stage.js` `skin` `floor` `FSH` | `ground.js` `duelJob`，`themes.js` `DUEL` | 做到 | |
| 上缘融进底色 | `stage.js` `melt`，170 像素 | `ground.js` `melt` | 做到 | |
| 骰子、宠物脚下两摊光 | `stage.js` `p1 p2 pool` | `ground.js` `light`，`glow()` | 做到 | 光跟着骰子挪要由掷骰组件调 `glow()` |
| 骰子和地一样亮时，把脚下那一摊压暗或提亮 | `stage.js` `under` `look1` | `glow({dc, da})` | 换了做法 | 该变成什么颜色由掷骰组件算好传进来，地面不认识骰子 |
| 骰子砸地的水纹 | `stage.js` `ripple` | `fx.js` `ring`，`ripple()` | 做到 | 由掷骰组件在落地时调；星尘里水纹把颗粒点亮的那一层简化成更亮的一圈 |
| 星尘颗粒闪 | `FSH` `grain` | `ground.js` `grains` | 简化 | 位置一致；只有最亮的 90 颗在闪，其余不动 |
| 纸：絮、纤维、金箔、红格、折痕 | `site/index.html` `paperTexture` `drawRules`，`FSH` `k<1.5` | `ground.js` `sheet` `creases` | 做到 | 省了每像素的纸面凹凸（估计 iPhone 上算一次会卡，没上真机量过） |
| 雨圈 | `FSH` `rain` | `fx.js` 近处最多 420 个在动 | 简化 | 远处那一片做进底图，不动 |
| 水洼、积雪、云影 | `FSH` `wet snow sun` | `ground.js` `weatherField` `sunField` | 做到 | 水洼里的闪光不动；云影每 0.2 秒挪一次 |
| 灯牌倒影 | `FSH` `neon` | `ground.js` `streetField` | 做到 | 不随时间变，原型也不变 |
| 湿地上宠物的倒影 | `stage.js` `ref` | `scene.js` `mirror` | 做到 | |
| 影子 | `play3d.js` `blob` `ps` | `fx.js` `shadow` | 做到 | |
| 脚印（雪地留得久，太空是圈） | `play3d.js` `fps` `fpm` | `fx.js` `walked` | 做到 | |
| 扬尘 | `play3d.js` `puff` | `fx.js` `puff` | 做到 | |
| 空中的雪、纸屑、星尘；星空 | `play3d.js` `dust` `stars` | `fx.js` `high` `stars` | 做到 | |
| 雪面反光点 | `GFS` 末段 | `fx.js` `low` | 做到 | |
| 镜头往前走，宠物追上来 | `play3d.js` `road` `frame` `go` | `scene.js` `road()` | 做到 | 走多远由外面传 |
| 镜头 `duel` `free` `arrive` 平滑切换 | `play3d.js` `L()` | `scene.js` `setMode` | 做到 | |
| 掷骰时镜头往前压、往后退 | `src/dice.js` `cam()` | 没有 | 没做 | `API.md` 里没有这个方法，掷骰的地是一张定好的图；骰子组要用就先加接口 |
| 输赢时宠物压暗、描边 | `src/win.js` `PET_FS` | `scene.js` `petBuf`，`shade()` | 做到 | 加亮改成盖一层半透明的光色，亮部略平 |
| 输赢时地上、天上的光 | `win.js` `GROUND_FS` `SKY_FS` `AIR_FS` | 没有 | 不归本组 | 归 dice 组 |
| 跳、压扁、歪 | `play3d.js` `flesh` `hop` | `run-pet/body.js` | 做到 | 太空里落得和平地一样快，原型慢一半 |
| 手指按下去会陷、拎起来会晃 | `play3d.js` `sf` `grab` `swing` | 没有 | 没做 | 接口里没有；M4-c 要做摸和拎，得先定方法 |
| 这一页倒下去变成地面 | `stage.js` `tip` `FALL` | 没有 | 不归本组 | 倒的是故事页，归 base 或 dice；地面这边 0.36 秒淡入 |
| 点地上走过去、点到时的圈 | `play3d.js` `tap` `ping` | 没有 | 不归本组 | 归 M4-c；用 `to()`，圈还没有 |
| 立着的东西、零件、纸 | `site/props.js` `PLAY3.pic` | `things.js`，`tools/run-assets/pet-props/` 40 张 | 做到 | 从立体改成一张图，不能转 |
| 球、饼干 | `play3d.js` `ball` `cookie` | `things.js` 能放，图没有 | 没做 | `PLAY3.pic` 拍不到，任务书也没列；M4-c 要图的话在这里加 |
| 立着的大字 | `play3d.js` `block` | 没有 | 不归本组 | 小游戏里用，归 M4-c、M4-d |
| 气泡 | `site/pet.css` `.pm__bub`，`dice.js` `head` | `talk.js`，`index.wxss` | 做到 | 盖到脸时挪到旁边或肚子上，原型不挪 |
| 减弱动态 | `RM()` | `reduced` | 做到 | |
