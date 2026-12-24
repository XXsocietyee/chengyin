# 外观怎么用

颜色和材质只从这里取。值和网页原型一致，`tests/unit/playrun-skins.test.js` 逐项对着。

## wxss
```css
@import "../../skins/base.wxss";
```
```js
const { skinVars } = require('../../skins/index.js');
this.setData({ vars: skinVars(look, pal) });
```
```html
<view class="pr" style="{{vars}}">
  <button class="pr-btn pr-btn--pri" hover-class="pr-press">…</button>
</view>
```

| 类 | 是什么 |
|---|---|
| `pr-btn` `pr-btn--pri` | 掷骰、做题底部的按钮。主的是字色当底、底色当字 |
| `pr-go` `pr-go--sub` | 主题自己的主按钮、次按钮。纸本再加上 `skin().grain` 给的类名，就有掉墨的点 |
| `pr-press` | 写在 `hover-class` 上 |
| `pr-bub` `pr-bub--side` | 宠物的话。尾巴左右挪用 `--pr-tail:12px` |
| `pr-slip` | 递来的纸条 |
| `pr-card` `pr-tile` | 大块、小块的圆角和底 |
| `pr-glass` | 毛玻璃。这一层不许再写 `opacity` |
| `pr-face` `pr-brush` | 故事字、毛笔字 |

**对、错、提示写成字**：wxss 用 `--pr-good` `--pr-bad` `--pr-tip`，画布用 `skin()` 的 `goodText` `badText` `tipText`。浅底上是加深过的，都不低于 4.5:1。勾叉图形、发光、骰子数字不用这组，照旧用 `good` `bad` `gold`。自己写死的 `#22b455` `#ff3b30` `#b8842b` 只要是字就换掉。
**组件不要自己铺整屏的底。** 末世和城市的底上还盖着一层天空、雨、夜景，玩家看到的不是 `bg`，铺上去会变成一片紫或一片红。让故事页的背景透出来，上面只加地面的纹理、光和影。`bg` 只用来配字色、做小块的底。

变量：页面色 `--pr-bg ink mute acc acc2 card popc ctl dim glass line`，最重的字 `--pr-strong`，金 `--pr-gold`，题目铺在故事上的底 `--pr-veil`，圆角 `--pr-r --pr-rs --pr-go-r`。
平面小骰子 `--pr-d-a`（正面）`-b`（侧面）`-n`（数字）`-l`（棱）；过了用 `--pr-dy-*`，没过用 `--pr-dx-*`。

## 画布
| 函数 | 给什么 |
|---|---|
| `skin(look, pal, dice)` | `dice` 给 `false`，或者 `pal` 写成 `blue-plain`：这个主题没开掷骰，用故事页原来的颜色（`row.js`）；不传就是掷骰的。上面全部，加 `die`、`dieOk`、`dieNo`（各是 `[底, 数字, 棱]`） |
| `dieLook(look, pal)` | 立体骰子没亮时的全部颜色和里面的光，字段和网页 `DSKIN.look()` 一样 |
| `dieResult(die, passed)` | 掷完的三色 |
| `luckTone(look, n)` | n 颗幸运时那几面的颜色；满 5 颗 `gold` 为真；没有给 `null` |
| `choiceSkin(look, pal)` | 选择题。`style` 是 `choice-dot` 就用 `grounds`（一张张底），是 `choice` 就用 `sheet ink mark wire` |

## 字体名
网络字体要用这两个名字注册：文楷 `CyWenKai`（故事页已在用），毛笔字 `CyMaShan`（马善政）。没下到就是系统楷体。
