# proto-pop

`chengyinhub-xcx/components/proto-pop` 在主包里，注释也算字节，长的说明放这里。

## deckle.js

```
纸本弹层的毛边与印字边(xfer-20261207 POP 车道,逐行照原型 web/src/world/popskin.js tearEdge / psRough)。
毛边:沿四边走一圈,边线在盒子内 0.4–3px(慢波 + 细纤维噪声),角稍微收圆;两条路径 = 半透明纤维毛 + 纸身。
结果写成 --tear(SVG 数据 URL),由 WXSS 的 ::before 当遮罩。印字边:每个纸本按钮一个带亚像素抖动的多边形。
```

## sheet/index.js

```
proto-pop/sheet:游玩页底部卡(xfer-20261207 POP 车道,原型 stop.js sheet() + spring.js sheetMorph + popskin.css .sh 材质)。
卡从按下的控件里长出来(clip-path 弹簧),内容从模糊里清出来;关时收回控件。抓手 / 头部往下拖可关(原型 sheet 覆写的拖拽)。
内容走插槽。show 置真打开;out 置真先跑收回(宿主随后卸载);点遮罩 / ✕ / 拖拽关发 close。
  <proto-sheet show="{{x}}" out="{{xOut}}" look="{{lookClass}}" kicker="游玩工具" title="{{topicName}}" reduced-motion="{{reducedMotion}}" bind:close="…">…</proto-sheet>
```

## index.js 和 origin.js

在页面根节点给 press.wxs 委托加上 data-press-origin。按下控件时，onPressOrigin 记录矩形和时间。嵌套弹窗沿组件宿主链查找，最后查当前页。两秒前的触点不参与形变。遮罩和关闭钮发 close，选项发 action，宿主清除 show 后组件才收回。

```xml
<proto-pop show="{{x.show}}" look="{{lookClass}}" kicker="切换章节" title="跳到哪一章？"
           acts="{{[{ text: '好的', value: 1 }, { text: '取消', value: 0, ghost: true }]}}"
           reduced-motion="{{reducedMotion}}" bind:action="onX" bind:close="onXClose">可选插槽内容</proto-pop>
```

## 原生返回

游玩页的 Skyline 总守卫收取本页返回手势，按优先级及登记先后交给最上层。其他页换顶时等旧容器撤下，再挂新容器。代码主动收起、横拖和离页产生的 leave 不触发关闭。宿主需要直接退页时先调用 releaseNativeBackGuards，等回调再 navigateBack。页面已接管返回的弹层传入 back-guard="{{false}}"。
