STATUS: DONE 代码 `f90b7c7e9`

# r9-order 网页：进游戏的先后改对

票夹 → 进场 → 掷骰、分点 → 路线地图 → 章节封面 → 第一章的字 → 故事页。先后只在 `proto/run/src/steps.js` 一张表里管，别的文件只报「这一步完了」。
成品整页：`proto/run/site/index.html`（`build.py` 重出）。

## 做了什么
| 条 | 结果 |
|---|---|
| 进场落点 | 四套都落在掷骰那块地，阿蓬和骰子已经在；星尘收拢成那颗骰子；信上、雾上写的是路线名，不先露故事的话 |
| 骰子来得慢 | 落地后在原地等，阿蓬喘气、天在动；6 秒还没有，或三维库下不来，用平面骰子接着掷 |
| 退出再进 | 没点「出发」：回到分点，点数和分法都在；点了「出发」：直接接地图；开场一半：从开场接；按返回回到票夹 |
| 没开掷骰 | `RUNS[id].dice = false`：进场 → 开场 → 字 → 故事页 |
| 标题 | 同一行字从封面走到故事页的位置，之后不动（390 和 320 都是 0.00 点） |
| 天气 | 从掷骰到故事页是同一份，只压暗，不重开；故事页来时约 0.95 秒亮起来（纸本不变） |
| 地图、封面 | 点亮压到 4 秒内；封面停 1.6 秒自己走，点一下提前；后面几章的按钮照旧 |
| 照片 | 没滑动以前整张不露，滑到一半停下会自己合完 |
| 合 web-bing 后修的 | 城市点「出发」后地上回来一块亮斑，已去掉 |

## 检查：`node proto/run/order.mjs`
没改的代码跑「新开一局」，四套都查出错：故事页在进场里就露了（末世 2867、星尘 2633、纸本 1800、城市 1967 毫秒）。
下表 67 种在 `01713d585` 上跑，全过。之后只合进一处纸本字色的小修，四套「新开一局」在 `f90b7c7e9` 上重跑，全过。
毫秒是页面里的时间，从点「开始游戏」算；退出再进的从头一次点下去算。脚本 0.3 秒左右就点按钮，真人会慢一些。「慢 3 秒」是用页面里的 `FIN.slow` 模拟，「断开」是拦掉三维库。

| 主题 | 网速 | 情形 | 故事页第一次出现（毫秒） | 开场走完以前出现过没有 | 看见的先后 | 接头（点；0～255） | 结果 |
|---|---|---|---|---|---|---|---|
| 星尘 | 快 | 新开一局 | 20967 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 36 34 34 31 28 25 22 20 19 19 18，回头 0.0 | 过 |
| 星尘 | 快 | 分点调过、没点出发就退出再进 | 24033 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → dice → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 星尘 | 快 | 点了出发再退出再进 | 23000 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 没查 | 过 |
| 星尘 | 快 | 开场一半退出再进 | 25700 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 没查 | 过 |
| 星尘 | 慢 3 秒 | 新开一局 | 21100 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 36 35 34 31 28 25 22 20 19 19 18，回头 0.0 | 过 |
| 星尘 | 慢 3 秒 | 分点调过、没点出发就退出再进 | 24067 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → dice → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 星尘 | 慢 3 秒 | 点了出发再退出再进 | 23033 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 星尘 | 慢 3 秒 | 开场一半退出再进 | 25367 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 星尘 | 断开 | 新开一局 | 15033 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 27 26 26 25 24 23 21 20 19 19 18，回头 0.2 | 过 |
| 星尘 | 断开 | 分点调过、没点出发就退出再进 | 17733 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 星尘 | 断开 | 点了出发再退出再进 | 17200 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 没查 | 过 |
| 星尘 | 断开 | 开场一半退出再进 | 19167 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 星尘 | 快 | 没开掷骰 | 11067 | 没有 | wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 星尘 | 快 | 减弱动态 | 7233 | 没有 | wallet → enter → dice → points → dice → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 没查 | 过 |
| 星尘 320 | 快 | 新开一局 | 21367 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.01；天亮 967 毫秒；亮度 28 26 26 26 25 24 22 22 21 20 20，回头 0.0 | 过 |
| 纸本 | 快 | 新开一局 | 21633 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 193 194 195 196 196 197 198 198 199 199 199，回头 0.0 | 过 |
| 纸本 | 快 | 分点调过、没点出发就退出再进 | 24567 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → dice → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 | 快 | 点了出发再退出再进 | 23900 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 | 快 | 开场一半退出再进 | 25800 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 | 慢 3 秒 | 新开一局 | 22600 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 193 194 195 196 196 197 198 198 199 199 199，回头 0.0 | 过 |
| 纸本 | 慢 3 秒 | 分点调过、没点出发就退出再进 | 25333 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → dice → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 | 慢 3 秒 | 点了出发再退出再进 | 25033 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 | 慢 3 秒 | 开场一半退出再进 | 26833 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 | 断开 | 新开一局 | 15867 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 198 197 197 197 197 198 198 198 199 199 199，回头 1.1 | 过 |
| 纸本 | 断开 | 分点调过、没点出发就退出再进 | 18567 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 | 断开 | 点了出发再退出再进 | 18033 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 | 断开 | 开场一半退出再进 | 20000 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 | 快 | 没开掷骰 | 11933 | 没有 | wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 | 快 | 减弱动态 | 8900 | 没有 | wallet → enter → dice → points → dice → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 320 | 快 | 新开一局 | 21733 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 193 196 196 196 196 196 197 197 197 198 198，回头 0.3 | 过 |
| 末世 | 快 | 新开一局 | 22200 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 48 47 46 41 37 33 28 26 26 25 25，回头 0.0 | 过 |
| 末世 | 快 | 分点调过、没点出发就退出再进 | 24900 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → dice → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 末世 | 快 | 点了出发再退出再进 | 24433 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 末世 | 快 | 开场一半退出再进 | 26467 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 没查 | 过 |
| 末世 | 慢 3 秒 | 新开一局 | 22567 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 48 47 45 41 37 33 28 26 26 25 25，回头 0.0 | 过 |
| 末世 | 慢 3 秒 | 分点调过、没点出发就退出再进 | 24967 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → dice → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 966 毫秒；亮度 没查 | 过 |
| 末世 | 慢 3 秒 | 点了出发再退出再进 | 24533 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 末世 | 慢 3 秒 | 开场一半退出再进 | 26467 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 没查 | 过 |
| 末世 | 断开 | 新开一局 | 16167 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 34 33 33 32 30 29 27 26 26 25 25，回头 0.0 | 过 |
| 末世 | 断开 | 分点调过、没点出发就退出再进 | 18867 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 966 毫秒；亮度 没查 | 过 |
| 末世 | 断开 | 点了出发再退出再进 | 18333 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 末世 | 断开 | 开场一半退出再进 | 20300 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 末世 | 快 | 没开掷骰 | 12200 | 没有 | wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 没查 | 过 |
| 末世 | 快 | 减弱动态 | 8033 | 没有 | wallet → enter → dice → points → dice → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 没查 | 过 |
| 末世 320 | 快 | 新开一局 | 22567 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 43 41 40 37 34 31 28 27 26 25 25，回头 0.0 | 过 |
| 城市 | 快 | 新开一局 | 21033 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 28 27 26 23 20 18 14 13 12 12 11，回头 0.0 | 过 |
| 城市 | 快 | 分点调过、没点出发就退出再进 | 23867 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → dice → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 城市 | 快 | 点了出发再退出再进 | 23500 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 城市 | 快 | 开场一半退出再进 | 25033 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 城市 | 慢 3 秒 | 新开一局 | 21667 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 27 26 25 23 20 17 14 13 12 12 11，回头 0.0 | 过 |
| 城市 | 慢 3 秒 | 分点调过、没点出发就退出再进 | 24600 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → dice → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 966 毫秒；亮度 没查 | 过 |
| 城市 | 慢 3 秒 | 点了出发再退出再进 | 23600 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 城市 | 慢 3 秒 | 开场一半退出再进 | 25833 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 城市 | 断开 | 新开一局 | 15000 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 966 毫秒；亮度 16 16 16 16 16 15 14 13 12 12 11，回头 0.4 | 过 |
| 城市 | 断开 | 分点调过、没点出发就退出再进 | 17700 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 城市 | 断开 | 点了出发再退出再进 | 17167 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 城市 | 断开 | 开场一半退出再进 | 19167 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 城市 | 快 | 没开掷骰 | 11067 | 没有 | wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 城市 | 快 | 减弱动态 | 7900 | 没有 | wallet → enter → dice → points → dice → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 没查 | 过 |
| 城市 320 | 快 | 新开一局 | 20967 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 967 毫秒；亮度 22 20 20 19 18 17 15 15 14 13 12，回头 0.0 | 过 |
| 纸本 乌金笺 | 断开 | 新开一局 | 15867 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 41 41 42 41 41 40 39 38 37 37 37，回头 0.4 | 过 |
| 纸本 乌金笺 | 快 | 新开一局 | 21633 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 59 58 55 52 48 45 40 38 37 37 37，回头 0.0 | 过 |
| 纸本 乌金笺 | 慢 3 秒 | 新开一局 | 22533 | 没有 | wallet → enter → dice → points → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 58 57 55 51 48 44 40 38 37 37 37，回头 0.0 | 过 |
| 纸本 乌金笺 | 快 | 点了出发再退出再进 | 24067 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 乌金笺 | 快 | 分点调过、没点出发就退出再进 | 24600 | 没有 | wallet → enter → dice → points → 退出 → wallet → enter → dice → points → opening → words → story | 分法 2 9 4 / 15 → 2 9 4 / 15；字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 乌金笺 | 快 | 减弱动态 | 8900 | 没有 | wallet → enter → dice → points → dice → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |
| 纸本 乌金笺 | 快 | 开场一半退出再进 | 26133 | 没有 | wallet → enter → dice → points → opening → 退出 → opening → wallet → enter → opening → words → story | 字动 0.00，字退 0.00；天亮 不变；亮度 没查 | 过 |

路上掷骰按返回：`check/one-pet.js` 四套各跑一次，都只有一只阿蓬，不黑（在合进「停稳那一瞬」之前跑的，之后没重跑）。

## 录像和图（`shots/r9-order/`）
390×844 两倍，由脚本拨时间逐帧画，中间不剪，不代表真机帧率。每段都抽帧看过（每秒两帧），没有逐帧看完。

| 文件 | 用的提交 |
|---|---|
| 末世、星尘、城市、纸本「完整」 | `01713d585` |
| 纸本-乌金笺-完整、城市-没点出发退出再进、末世-接头 24 张 | `522c1ae91` |
| 纸本-慢3秒、末世-断开、星尘-点了出发退出再进、纸本-开场一半退出再进 | `bf6a836b4` |

乌金笺全程是黑纸，字看得清，没有闪回黄纸或白纸。停稳前后各 5 帧看过：四套数字都在停下前亮，城市亮条不压字。

## 没做、没验
- 没上真机：帧率、触感、发热都没量。
- 接头连续帧只出了末世一套（任务书最多 24 张）。
- 路线地图还是编的折线。真地图来了换 `src/base.html` 的 `MAPS[id]`（`cityLayout` 会改走 `realLayout`）；矢量图走 `VM.custom[id]`，`vmOK` 自己会切过去。
- finale 的进场还没接进来，接一套要再跑一次全部情形。

## 请 finale 改
现在没有。接口照旧：`FIN.enter(w, {to, run})`、`DOCK.make/land/drop/cur`、`STEPS.done('enter')`、`HEAVEN.take`。
