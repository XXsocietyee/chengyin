# 一本护照怎么接

四本各一个文件（survival、paper、stardust、city），导出 `open(o)`，不碰 `wx`。`index.js` 只认下面这些。走到哪了在 `film.js`，手翻在 `hand.js`，合上以后的票在 `ticket.js`（星尘在 `stardust-ticket.js`）。

`open(o)` 收：
- `gl` 已经定好大小的 WebGL；`sw` `sh` 页面像素；`dpr`；`trip` 是 `model.js` 的 `passport()`，前面几页的章写 `trip.stops`；`photos` 最多两张，和 `trip.photos` 一一对上；`sticker` 可能没有；`lamps` 两种灯色，城市用。
- `make(w, h)` 要一张离屏画布；`await rest()` 让一帧；`lap(名字)` 记一步花了多久。
- `alive()`：回 `false` 就是人走了。每次 `rest()` 以后看一眼，走了就停手、把显存和画布放干净、抛出去。
- `still` 减弱动态，走短版。
- `ticket {image 读好的封面, title, sub, tag}`：回来的那张票，字由 `story/wallet.js` 算。没有就不升票。
- `backdrop(gl)` 可能没有。会动的桌面以后从这里进来，没有就画自己的。

给回：
- `Z` `F`：`kit.js` 的 `measure` 和 `fit(Z, FOOT)`。底下按钮的高只在 `fit` 里留一次；`F.title` 是标题那一行的上沿。
- `ms`：`{pass, press, tally, home}` 每段多长。减弱动态是短的那组，外面只读这个，不读 `times.js`。
- `cues`：`{pass: [[毫秒, 手感名]], press: […], tally: […], home: […]}`。
- `scene(名字, t, clock)`：演 `pass`、`press`、`tally`、`home`，时刻全从 `times.js` 读。`clock` 是整条走到第几毫秒：等玩家按的时候 `t` 停在末尾，`clock` 接着走，背景才不停，段和段之间也不跳；不给就按没停过算。同一个 `t` 和 `clock` 画出来一模一样，可以倒着拨。`t` 可以超过那一段的长度。
- `shot(p)`：手翻的时候画一帧。`p = {clock, a 上片几度, low 下页是第几张, leaves: [{i, t 中缝那头几度, k 弯多少, tw 往哪边偏, rest}], cast: [多远, 多宽, 多浓], shade: 同样三个数, hide 正拿在手里的那样东西}`，`hand.js` 的 `pose()` 给的就是它。
- `pace(毫秒)`：每画一帧告诉它上一帧隔了多久。连着掉帧自己轻一档，不升回去，回现在第几档；切后台回来那一下不算。`level` 能看、能直接设，0 是全开。事情一样不少，只是画得省。
- `things`：页上能点的，`[{id, s 第几个跨页（0、1）, up 在上页还是下页, x, y, w, h, rz, z, name}]`，单位是页面像素，x 从正中算，y 离中缝多远。
- `await lift(id)`：这样东西单独画大的一张 `{canvas, w, h}`，给放大用。现在还没人用。
- `title(t)` 可能没有：清点时标题写什么，空的照旧写地名和日期。
- 看过的再进来（`film.js` 的 `seen`）不叫 `scene`，第一帧就是 `shot`，停在跨页 0；分享图（`share.js`）另开一块画布，按 `stillScale` 再 `open` 一次、`shot` 一帧。所以 `shot` 不能靠前面演过什么。
- `off()`：放掉显卡里的东西，叫两次没事。

`open` 里要把解图、烘图、编着色器、`getImageData`、传图全做完；`scene`、`shot`、`pace` 里一样都不许有（`tests/unit/playrun-passport.test.js` 数着）。备的时候人还在看结局，要多让帧。

只有两个跨页：0 是路、照片、章，1 是清点。没有徽章和结局那一页。

停着等人点：
- `once` 收到真：只画一张（分享图），不备 `calm`。
- `calm(怎么画, 钟)` 可能没有。停着的一格：头三回照原样画、抄图、描轮廓，之后只画一小张桌面叠上去（`calm.js`）。`calm(null)` 又动了。减弱动态没有它，停住就不画。书里画桌面的那一处要认 `calm.skip`、`calm.dry`。
- 着色器头一回真用上，手机才现编，一卡就是大半秒。所以结局停着的时候 `film.js` 的 `warm` 把每一段先各画一格，最后把第一格留在屏上。加了新的着色器，看看 `WARM` 里有没有哪一格用到它。
