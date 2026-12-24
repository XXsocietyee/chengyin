# 网页对照图（真机逐格比用）
只拍网页，不碰小程序，不改产品代码，不开 PR。真机组会拿手机同一刻的画面和这些图逐张比。

## 准备
```bash
git fetch --depth 1 origin dice/web-yi dice/pet-art dice/m4-w dice/pet-brief
git worktree add /tmp/yi origin/dice/web-yi        # 网页原版：/tmp/yi/proto/run/site，只读
git worktree add /tmp/art origin/dice/pet-art      # 五只宠物的图：/tmp/art/pet-art/<宠物>/<动作>.webp
git worktree add /tmp/mw origin/dice/m4-w          # 现成的取帧脚本，只读
```
照抄 `/tmp/mw/chengyinhub-xcx/pages/playrun/components/run-pet/test/road-shot.js` 里 `web()`、`serve()`、`patch` 的做法：假时钟每步 16 毫秒、固定随机数、宠物图换成要拍的那只、`LEGS.of` 换成要拍的东西和零件、`RP.set(0, 外观, 'default')`。
只留网页那一半，写成自己的 `/tmp/ref.js`。网页原文 `pet.js`、`play3d.js`、`hands.css` 不改，要接管只在送出去的时候换几个字。

## 尺寸
- `.ph` 设成 390×867，`deviceScaleFactor: 2`，每张正好 780×1734。拍 `#ph` 整屏，圆角外面不许带桌面。
- 外观代号：星尘 stardust、纸本 paper、末世 survival、城市 cyber。文件名用中文。
- 头上那张纸用 `letter`。

## 每一格是谁（和手机上停好的玩家一样，不许换）
| 小游戏 | play | 宠物 | 东西 thing | 零件 part | 另外 |
|---|---|---|---|---|---|
| 摇 | turn | peng | gramo | crank | |
| 敲暗号 | code | douya | safe | knob | |
| 正点敲 | strike | gudu | clock | hand | |
| 接 | catch | mashu | camera | film | count 5 |
| 猜它藏哪 | hide | mian | tree | leaf | |
| 对影子 | fit | peng | gate | key | |
| 投 | toss | douya | mailbox | stamp | count 5 |
| 跳垫子 | hop | gudu | rail | rope | |

网页的 `LEGS.of` 里东西叫 `o`，不叫 thing。零件已经拿到（`st.got = 1`），已经到站。

## 小游戏每样三张，四套外观同一刻
1. **开始**：刚进小游戏，画面停稳，示范（圈、箭头）正亮着，手还没碰。
2. **一半**：真的用手势玩到进度一半左右（不是直接改进度），手还按着的就按着拍。四套外观用同一串手势、同一刻。
3. **做成**：赢了以后，欢呼站定，奖励和底下的按钮都出来了。
输了就换随机数重来，别拍输的那屏。

## 文件
`docs/shots/web-ref/pet/<外观>-<小游戏>-<1开始|2一半|3做成>.webp`，例如 `星尘-摇-1开始.webp`。webp 质量 92，尺寸不缩。
再写一份 `docs/shots/web-ref/pet/<你的编号>.json`，每张一行：文件名、离「点开始」多少毫秒、那一刻的样子一句话（进度几分之几、手在哪个坐标、宠物在做什么动作），让真机组能摆到同一刻。

## 先推第一样
- 第一样四套外观拍好就推，再拍第二样。一次不攒超过 8 分钟。
- 每条命令 1 分钟左右，一套外观一个进程，最多两个同时跑。
- 每一张自己打开看过再交：宠物对不对、东西画全没有、字有没有变成方块、是不是要的那一刻。不对就重拍。
- 推到 `dice/web-ref-<你的编号>`（从 `dice/web-yi` 切，只加图和 json）。不许推别的分支。
- 网页做不到要的那一刻，写在 json 里说为什么，不许拿别的画面顶。
- 结束用中文写三句话：拍了几张、哪张没拍成、看图时发现网页自己有什么不对。
