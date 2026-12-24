# story-pic 接线(故事页 pages/play)

**已接**(M7-i):只换章首图,代码在 `pages/play/utils/dice-cover.js`;前几章没有章首图,不接。没绑 `settle()`:正文底下留白够,章首图总能滚到揭满的位置。下面是当初的接法说明。

**放在哪**:`index.wxml` 里 `lookOn` 时的章首图(`item.kind === 'cover'`)和前几章的图,替换 `.hero` 里面的 `<image>`,外层 `.chfull__para` 不动。
```xml
<story-pic id="sp-{{index}}" class="story-pic" look="{{…}}" pal="{{…}}" run="{{run}}" reduced="{{reducedMotion}}" pet="{{pet}}" petName="{{petName}}"
  data="{{item.pic}}" data-hero="{{大图地址}}" data-cap="{{图说}}" bindact="onStoryPic" />
```
`item.pic = { id, src, alt, seen, h }`:id 用「章 id-段序」;src 是已过 `img.fit` 的地址,卸图(`far` / `imgOff`)时给空串;h 给了就按它定框高,不给就是 4:3。
⚠️ 正文证据图(`hero--fit`,图里有字、业主要求不裁)先别换:本组件和原型一样会裁上下边。要换得先问业主。

**接滚动**:列表项渲染后、换章后各叫一次。
```js
this.selectAllComponents('.story-pic').forEach((c) => c.link({ host: this, scroll: '.chfull__scroll', top: this._skyTop }))
```
- `_skyTop` 要先建好:现在 `_skyBind` 在减弱动态或关了 bgfx 时会提前返回,不建它。Skyline 下没有 top,组件会直接露出整张图。
- 图上方内容长高 / 收起后(玩法展开、上一章铺开):`c.relink()`。
- 滑到最底(`bindscrolltolower`):`c.settle()`,免得最后一张停在半张。

**旧的动法**:换上以后 `.hero` 别再倾斜、放大(`story-lines.wxs heroes()` 按 `.hero` 选,给外层去掉 `hero` 类即可);`far` 仍按 `.hero--fit` 选,前几章的外层要留着这个类和 `data-p/u/far/h`。

**事件**
- `act { type:'pic-seen', payload:{id} }`:按「局 + 章 + 图」记本地(`storyContinuous.markSeen(scope, 'pic:' + id)`),下次把 `seen` 传 true。
- `act { type:'pic-fail', payload:{id} }`:缩略图失败就换原图地址再给一次 `src`;不换就空着,不留黑块。
- `done`:这张演完,每张一次;`seen` 为真的不发。没有 `feel`。
- 空样子:`data` 缺失或 `src` 为空 = 框在、里面空着，背景照常露出来。
