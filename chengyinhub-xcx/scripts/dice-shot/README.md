# 组件单独截图

在 `chengyinhub-xcx` 下跑。云端已装好 playwright；没有就先 `npm i --no-save playwright && npx playwright install chromium`。

```sh
D=scripts/dice-shot; C=pages/playrun/components
node $D/selftest.js                                                      # 工具自己有没有坏，几秒
node $D/shot.js $C/run-points --out /tmp/points                          # 四套主题，默认配色
node $D/shot.js $C/run-die --look paper --pal all --scene roll --at 0,600,1800
node $D/shot.js $C/run-die --reduced --size 320x568 --pet mian --events  # --events 打出组件发了什么
node $D/sheet.js /tmp/points                                             # 拼成 /tmp/points/sheet.png，行=状态 列=主题；--by pal 列=配色
mkdir -p /tmp/proto && git archive origin/proto/dice-run | tar x -C /tmp/proto
node $D/pair.js $C/run-passport --proto /tmp/proto --go fin --wait 3000 --out /tmp/passport   # 左网页右小程序，/tmp/passport/pair.png
```

有报错就返回 1，图照样留下。「留意」不算失败，但要看一眼。

## demo.js

```js
module.exports = {
  scenes: {
    掷完: {
      component: true,                                    // 画这个目录真的 index.wxml / wxss / js / json
      props: { run: {…}, data: { at: 'start' } },         // 也可以是函数 ({look, pal, pet, W, H}) => 属性
      at: [0, 600, 1800],                                 // 没写 steps 里的 shot 时，截这几个时刻（毫秒）
      steps: [
        { tap: '.go' },                                   // 选择器或 [x, y]；被别的东西挡住会报错
        { expect: 'act', type: 'roll' },                  // 组件该发的事件没发就报错
        { wait: 500 },
        { server: { start: {…}, stateVersion: 4 } },      // 假回执，并进 run；也可以是函数 (run, 最后一次 act) => 新的 run
        { drag: [40, 600, 200, 600], ms: 300 },           // 或 ['.knob', [200, 600]]、['.a', '.b']
        { shot: '掷完' },
      ],
      proto: { go: ['start', '18'], cast: true, wait: 3000 },   // pair.js 用：原型跳到哪一步
    },
  },
};
```

- `look`、`pal` 听命令行；`show` 默认 true；`pet`、`reduced` 命令行写了才盖掉场景里的。
- 其他动作：`{down:'.go'}` `{up:true}` 按住和松开、`{press:'.go', ms}` 长按、`{input:'.say', text}`、`{props:{…}}`、`{call:['方法', 参数]}`、`{page:'hide'}`、`{emit:['onDeviceMotionChange', {…}]}`。
- 场景还能写：`host`（外壳的样式，默认占满一屏）、`assets: {'https://…/': './sample/'}`（图片地址换成本地的）、`wx: {…}`、`app: {…}`（补假的）。
- 只写了 `states: { 名字: 属性 }` 的 demo 也认，截 0 和 1200 毫秒。
- 自己画画布的老写法还能用：`mount(env)`，`env` 有 `W H dpr look pal pet reduced clock skin root canvas() text()`；它的 `steps` 只认 `wait` 和 `shot`。
- `proto`：`go`（`RP.go`）或 `q`（`RP.q`）、`force`（`DICE.force`）、`cast`（等到能掷就掷）、`steps`（`wait tap drag`）、`wait`。命令行 `--go start,18 --q order --force 18 --cast --wait 3000` 优先。

时间是假的：定时器、`Date`、逐帧、CSS 动画和过渡都由工具往前推，图片没到齐就等，所以每次一样。原型网页也这样推。

## 会报错的

- `wx.*`、`this.*`、内置组件、写法：没实现的写清名字，不会当没事。要用就加到 `runtime-wx.js`，或在场景里给假的。
- Skyline 不认的样式：`wxss` 带行号，内联 `style` 也查。急着看样子加 `--loose`，照样画，仍算失败。`@supports` 整块丢掉，和 Skyline 一样。
- 画布任何一边超过 1365；画布没写 `type`。

样式清单在 `wxss.js`，依据官方 [Skyline WXSS 样式支持](https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html)，条目取自 `scripts/skyline-inventory.js`。

## 和真机不一样的

浏览器画的，不是 Skyline：字体、`z-index`（Skyline 只管兄弟之间）、毛玻璃以真机为准。`this.renderer` 是 `webview`，worklet 手势不动，wxs 照 WebView 跑。
