# 一本护照怎么接

四本各一个 `<样子>.js`（survival、paper、stardust、cyber 用现在的 city.js），导出 `open(o)`，不碰 `wx`。`index.js` 只认下面这些。

`open(o)` 收：
- `gl` 已经定好大小的 WebGL；`sw` `sh` 页面像素；`dpr`；`trip` 是 `model.js` 的 `passport()`；`photos` 最多两张；`sticker` 可能没有。
- `make(w, h)` 要一张离屏画布；`await rest()` 让一帧；`lap(名字)` 记一步花了多久。
- `backdrop(gl)` 可能没有。会动的桌面以后从这里进来，没有就画静止的桌面。

给回：
- `Z` `F`：`kit.js` 的 `measure` 和 `fit`；`cues`：`{pass: [[毫秒, 手感名]], press: […]}`。
- `scene(名字, t)`：演 `pass`、`press`、`tally`、`home`，时刻全从 `times.js` 读。同一个 t 画出来一模一样，可以倒着拨。
- `shot(p)`：手翻的时候画一帧。`p = {a 上片几度, low 下页是第几张, leaves: [{i, t 中缝那头几度, k 弯多少, tw 往哪边偏, rest}], cast: [多远, 多宽, 多浓], shade: 同样三个数, hide 正拿在手里的那样东西}`，意思和 `book-turn` 的 `turn.js` 里 `pose()` 一样。
- `things`：页上能点的，`[{id, s 第几个跨页（0、1）, up 在上页还是下页, x, y, w, h, rz, z, name}]`，单位是页面像素，x 从正中算，y 离中缝多远。
- `await lift(id)`：这样东西单独画大的一张 `{canvas, w, h}`，给放大用。
- `off()`：放掉显卡里的东西。

只有两个跨页：0 是路、照片、章，1 是清点。没有徽章和结局那一页。
