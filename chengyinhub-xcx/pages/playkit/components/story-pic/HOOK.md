# story-pic 接线（故事页 pages/play）

故事里每一张图都走它，只有这一套。页面这边的代码在 `pages/play/utils/dice-cover.js`，没开掷骰的主题一处不走。

| 哪张 | `data.fit` | 样子 |
|---|---|---|
| 章首图、站的配图（答完那一站作者留的图，`item.said`） | 假 | 4:3，图高 132%，在框里比页面慢 |
| 正文里的图、图组、前几章的图 | 真 | 按原图长宽放全，不裁、不错动，只揭开 |

```xml
<story-pic id="sp-3" show="{{看得见的时候}}" look bg="{{dice.bg}}" reduced data="{{item.pic}}" off="{{离屏远了}}" data-i="3" bind:act="onStoryPic" />
```
`item.pic = { id, src, alt, seen, h, fit, r, gone }`：`id` 本局里认这一张；`r` 是高 ÷ 宽，图到了组件自己量、发 `pic-size`，页面记住，重铺时框一开始就是对的；`gone` 是原图也取不到，页面不留位置。
卸图用 `off`，框和进度都留着；别把 `src` 换掉。

**怎么揭**
- 上沿到滚动区 84% 高开始，48% 揭满，跟手，只增不减。
- 停 0.2 秒算停住，再用 0.36 秒追满。停住时露着的、已经开了一点的都合；整张都在屏里的矮图，一点没开也合（滚到底，它永远到不了 84% 那条线）。
- 合到一半手又动了，停在那里接着跟手。
- 数在 `model.js`（`STILL`、`REST`、`rest`、`due`）；`reveal.wxs`、`sky.js` 各有一份式子，测试逐点对拍。

**接滚动**：图装好会发 `act { type:'pic-on' }`，页面回一次 `link({ host, scroll:'.chfull__scroll', top:_skyTop })`。列表里的图随时会新建，所以是它报到，不是页面去找。
- 正文重铺、图的高矮变了：`_dicePicLink()`，全部重新量。
- Skyline 正文每滚一下：`_dicePicMoved()` → 每张 `moved()`。停住以后先按记着的位置算，算出来没到再量一次。WebView 不用叫，`reveal.wxs` 自己看着。
- `_dicePicCrowd(c, H)`：上面 0.52 屏里已经有两张没揭完，这一张先露着，同时在揭的不超过两张。

**别的事件**
- `pic-seen`：`storyContinuous.markPic` 记到这一局，下次 `seen` 是真，一进来就是满的。
- `pic-fail`：先换原图再取一次，还不行 `gone`。
- `done`：演完，每张一次；`seen` 为真的不发。没有 `feel`。
