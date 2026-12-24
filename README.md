# 掷骰、阿蓬与七种题 · 原型与施工说明

这个分支只放参考资料，**永远不合并进主线**。

- `proto/run/site/index.html`：能玩的原型。`python3 -m http.server 8811 --bind 127.0.0.1 --directory proto/run/site`，手机样子在中间。
- `proto/run/src/`：掷骰、阿蓬对局、恢复球、故事、纪念卡的源码。`proto/kinds/<题>/kind.js`：七种题。`proto/kit/`：公用底子。改完用 `cd proto/run && python3 build.py` 重新生成。
- `shots/`：四套主题的截图，从左到右：星尘、纸本、末世、城市（代号 stardust / paper / survival / cyber）。有的格子是转场途中，偏黑，以自己跑起来看到的为准。
- `plan/`：小程序方案、App 方案。`RULES.md`：规则和写代码的约定，先读它。

这一份只留了虚构的样例主题《最后一件失物》，真实路线的文字和图都去掉了。
看到「示例文字」四个字，说明原来那句被清掉了：去现有代码里找对应文案，**不要把「示例文字」抄进产品**。图片是占位图。

控制台里能直接跳到任何一步：
```js
RP.set(0,'stardust','default')        // 主题 stardust|paper|survival|cyber，配色 default|red|yellow|blue|white
RP.go('start','')                     // start mid side end fin zero whole；第二个参数写点数，如 '18'
RP.q('order')                         // choice choice-dot image spell order match sorting story
RP.next('open')                       // 罗盘弹出下一站：open near noloc home end
RP.size(320,568)                      // 手机屏大小，默认 390,844
DICE.force=18; DICE.cur.cast()        // 指定点数掷一次
```
第三方：three.js r128（MIT）、马善政楷书与霞鹜文楷（OFL，已按用字裁剪）。
