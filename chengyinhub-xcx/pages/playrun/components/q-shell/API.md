# 七种题的接口（questions 组定，第 1 版）

改接口只由 questions 组长改。字段转换和提交都在 `contract.js`，别自己拼；自测 `node chengyinhub-xcx/tests/playrun/m5/contract.test.js`。

## 谁管什么
| 谁 | 管 |
|---|---|
| 故事页（base 组接） | 把现有 `playKit.kit` 原样给外壳；把外壳的 `kitaction` 原样交给现有 `onPlayKitAction` |
| `<q-shell>` | 选哪种题、进场、题面、提示、反馈那句话、等结果、断网、锁、「继续」、宠物、飞回故事 |
| `<q-spell>` 等八个 | 手做什么、东西怎么回应、对和错怎么演。不认服务器，不发请求，不画题面 |
| `components/q-kit/` | 公用底子：时钟、画布、着色器、材质、字形、进题动画 |

八个题组件：`q-spell` `q-order` `q-match` `q-image` `q-sorting` `q-story` `q-choice`（竹简卷轴：纸本、城市）`q-dot`（圆形句号：星尘、末世）。选择题用哪个由主题定，`contract.kindOf` 已经写死，发布者不能选。

## 外壳 `<q-shell>`
属性：`show` `look` `pal` `run` `reduced` `pet`（默认 `peng`），`data = { kit, hints:[], hintOn, word, name, from:[故事里正在读的那几行字和位置] }`。`kit` 就是现有玩法对象，页面按路径更新它（`attempts`、`passed`、`failureSeq`……），外壳自己看。
事件：
- `act {type:'kitaction', payload:{type, action, detail}}` —— `payload` 和现有 `cy-playkit` 的 `kitaction` 一模一样。
- `act {type:'hint'}`、`act {type:'close'}`。
- `feel {name}`：`touch` `snap` `wrong` `right` `end`。
- `done {kind, first, text, image, said}`：`first` 一次答对且没看提示；`image` 是成品图的临时路径，留在故事里；`said` 只有剧情选择有。
`contract.kindOf(kit, look)` 回空串的（多选、证据表、键盘输入、听歌题、拍照……）外壳不接，页面照旧用现有组件。

## 题组件（八个都一样）
属性：
- `show` `look` `pal` `reduced`
- `data`：`contract.question()` 的结果，只有题面，没有答案
- `phase`：`play` 能动 | `judging` 交了在等 | `wrong` | `right` | `off` 断网没交上
- `receipt`：`contract.receipt()`。`seq` 涨了才演一次对或错；`fail` 涨了 = 这次没交上，作答原样留着、能再交
- `area`：`{w, h, top, bottom, dpr}`，px。`top` 题面和反馈的底边，`bottom` 能用到的最下边。东西都画在 `top`～`bottom` 之间，画布宽高乘 `dpr` 不超过 1365

事件：
- `answer {answer}`：玩家做完了。`answer` 按题：选择和选图 `{index}`，剧情选择 `{index}`，选字 `{picks:{格号:字}}`，排序 `{order:[id]}`，连线 `{pairs:[[左id,右id]]}`，分类 `{placement:{条id:箱id}}`。外壳转成提交并锁住，`phase` 变 `judging`
- `step {n, total}`：做到第几步（放了几个字、连了几对）。外壳不写字，只用来给读屏和进度
- `settle {seq}`：这一次对或错演完了。答对的带 `image`（成品图临时路径）和 `at {x,y,w,h}`；剧情选择带 `said`
- `feel {name}`
- `busy {on}`：手正按着，外壳别让故事滚

方法：`demo()` 示范一次（外壳在进场后和玩家 5 秒没动时调）；`skip()` 跳到演完的样子。

## 只有整体对错
服务器只说整题对不对，不说错在哪，`receipt.wrong` 现在一律是 `null`。原型里逐项判的（连线一对一对咬、分类拽住分错的那句、排序断在哪、选字哪个字错），先按整体来演：
- 连线：推上去先贴着、不咬死，全贴好才交。对 = 一起咬住；错 = 全部松一松，还留在原处，能一条条拿走改
- 分类：每一条都划到一边才交。对 = 分开；错 = 整张拽住分不开
- 排序：捋第一下就交，捋的时候等结果。对 = 一路合上、词出来；错 = 捋到一半卡住、退回
- 选字：每个缺口都摸过才交。错 = 整块一起坏一下，字留着
`receipt.wrong` 有值（id 数组）时，照原型只坏那几个。两条路都要写，都要测。

## 宠物
每种题的句子和站位放在自己目录的 `pet.js`：`{ ok:[], ok2:[], bad:[], wait:{ok,bad}, spot(area, box) → {right, bottom, by} }`，照搬原型 `kinds/<题>/pet.js`。句子里要叫名字就写 `{pet}`，不许写死「阿蓬」。外壳去调 `<run-pet>` 的 `good` / `bad` / `gone`。

## 断网和重复提交
交了以后 `judging`，不再收手。`fail` 涨 → 回到能动，作答还在，再交的 `detail` 和上一次逐字节一样。同一次作答只发一次 `kitaction`。关掉再打开、换题，才清空作答。
