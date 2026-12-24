# q-seen：手机图上的六处
图里上排改前、下排改后。文件名：哪一处-屏宽-外观。都是无头浏览器拍的，真机、Skyline 没验。

- A 短选项、八个字、长选项 · E 分类、分类长名、分类划对 · F 排序、配对、配对多出、配对长 · K 照片三张、照片横的、照片等着
- B、H 落进故事-剧情 / 照片：点「继续」前后六格。台子没有画布，写的那句用系统字代替；飞的过程只到终点那一格，中间的位移没拍出来；顶栏坏图是台子没有图标文件

重拍（在 chengyinhub-xcx 下，两份都先跑 `node tests/playrun/m5-0/gen.js`；改以前那一份把 tests/playrun/q-seen 拷过去）：
`node tests/playrun/q-seen/look.js --before 改以前那一份 --out ../docs/dice-audit/q-seen`
`SAY=改后 node tests/playrun/q-seen/film.js story|image stardust|paper|survival|cyber 出图目录`

## 和任务书不完全一样的
- 短选项左边至少留 76（安卓从屏边往里划会退出，沿用 q-edge），右边 44；示范最多两轮（沿用 q-still）。
- 配对两边差单数条时，右边整列先错开半行好居中，手一碰滑过来对齐。
- 照片 8 秒还没到，照旧换成写着字的卡，好让题能做；图的信息里没有宽高，先按 4:3 占位，后到的缩在自己那一格里，不裁。
- 320 宽：排序八条的字 17.5、分类八条 15，低于 18，放不下。

## 看到了没改（不在六处里）
- 三类以上的分类，最后拼成一张的那一屏字还是 17，靠上。
- 照片题 320 宽三张竖图：按「差不到一成取行数少的」排成一行，上下空得多。
- `tests/playrun/q-hold/load.js`（手动跑的）还按「等图时有底色」检查，和这次的细边相反，没改。

## 测试（最后这个头上跑的）
- 任务书点名的 playrun、相关 unit、q-seen 自己的：红 6 个文件，切出来的头上同样红（m7-aa/same、q-quick/layers，unit 里 motion-property-ratchet、playrun-dice-wait、playrun-real-door、press-feedback-coverage-contract），逐条对过，没有新红。
- `ci/xcx-check.sh` 没过：红的不在这一支改的文件里。并 pack-9c 最后两次之前跑的，之后没再跑。
- 图是并 pack-9c 最后两次之前拍的，那两次没动这六处的画法。整套 20 片没派。
