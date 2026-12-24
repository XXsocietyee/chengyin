# 一本护照怎么接

## 在哪、怎么引

- 组件：`/subpackagePass/run-passport/index`。别的分包用它要写占位：`"usingComponents": {"run-passport": "/subpackagePass/run-passport/index"}`，`"componentPlaceholder": {"run-passport": "view"}`。自定义的占位组件仓库的门要求在主包，用内置的 `view` 就行：在标签上写 `class` 画两面空纸，真组件是 `virtualHost`，这个类到不了它身上。
- 什么算下完了：`this.selectComponent('#run-passport')` 拿得到、并且有 `marks` 方法。没下完时那里是一个 `view`，拿到的是空的。
- 什么时候下：票夹停着、有开了掷骰的票时，会 `require.async` 取 `subpackagePass/enter/ahead.js`，整个分包就跟着下好了，进游戏以前护照已经在。没经过票夹进来的，总控在结局最后一屏挂上组件（`wait: true`）时才开始下；想早点，在故事页后半程同样 `require.async` 一下那个文件。`wx.preDownloadSubpackage` 在小程序里只管 worker 分包，用不了。
- 数据：总控用留在原处的 `pages/playrun/components/run-passport/model.js` 的 `passport(run, play)` 算好传进来。
- `lib/` 是掷骰分包 `core/`、`skins/` 和 `model.js` 的副本，别手改：改原件，再跑 `node scripts/gen-shared-copies.js --write`。`skins/passport*.js` 只有护照用，整份搬过来了。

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
- `scene(名字, t, clock, {at, items})`：演 `pass`、`press`、`home`（`tally` 只有 `film.js` 的 `warm` 和测试还叫，盖完章不再自己往后翻）。`home` 从停在的第 `at` 个跨页就地合上，不给就是清点；`items` 同下面 `shot`。时刻全从 `times.js` 读。`clock` 是整条走到第几毫秒：等玩家按的时候 `t` 停在末尾，`clock` 接着走，背景才不停，段和段之间也不跳；不给就按没停过算。同一个 `t` 和 `clock` 画出来一模一样，可以倒着拨。`t` 可以超过那一段的长度。
- `shot(p)`：手翻的时候画一帧。`p = {clock, a 上片几度, low 下页是第几张, leaves: [{i, t 中缝那头几度, k 弯多少, tw 往哪边偏, rest}], cast: [多远, 多宽, 多浓], shade: 同样三个数, hide 正拿在手里的那样东西}`，`hand.js` 的 `pose()` 给的就是它。另有 `items` 清点的东西落到 `tally` 的第几毫秒（0 还没落，不给或无穷大是全落好了）；`glow` 纸角掀起来的时候那道往上走的光，0 到 1，没有就是没有光。
- `pace(毫秒)`：每画一帧告诉它上一帧隔了多久。连着掉帧自己轻一档，不升回去，回现在第几档；切后台回来那一下不算。`level` 能看、能直接设，0 是全开。事情一样不少，只是画得省。
- `things`：页上能点的，`[{id, s 第几个跨页（0、1）, up 在上页还是下页, x, y, w, h, rz, z, name}]`，单位是页面像素，x 从正中算，y 离中缝多远。
- `await lift(id)`：这样东西单独画大的一张 `{canvas, w, h}`，拿起来看的时候用（`pick.js`）。`things` 每次现读，清点重排以后位置会变。
- 印在页上的章、徽章、卡不在 `things` 里：画它的那一处叫 `o.note({kind, q, x, y, w, h, paint})`，记在那一面的 `spots` 上，`paint(画笔, {k, make, rest})` 在同一处再画一枚。加了新的画法记得也叫。
- 拿在手里那一层：`pick.js` 点到哪样、正反面长什么样，`hold.js` 手里怎么动，`hold-gl.js` 怎么画。拿着的时候书停着，不备页。
- `title(t)` 可能没有：清点时标题写什么，空的照旧写地名和日期。
- 看过的再进来（`film.js` 的 `seen`）不叫 `scene`，第一帧就是 `shot`，停在跨页 0；分享图（`share.js`）另开一块画布，按 `stillScale` 再 `open` 一次、`shot` 一帧。所以 `shot` 不能靠前面演过什么。
- `off()`：放掉显卡里的东西，叫两次没事。

`open` 里要把解图、烘图、编着色器、`getImageData`、传图全做完；`scene`、`shot`、`pace` 里一样都不许有（`tests/unit/playrun-passport.test.js` 数着）。备的时候人还在看结局，要多让帧。

停着等人点：
- `once` 收到真：只画一张（分享图），不备 `calm`。
- `calm(怎么画, 钟)` 可能没有。停着时每格都叫：第一格照原样画；第二格在黑底、灰底上各描一遍书，做成一张「衣服」（`calm.js`）；之后书不再画，每格只画满分辨率的桌面，盖上衣服，和照原样画的逐点差不超过 2。桌面贵的先烘好、只算会动的：`city-rest.js`、`paper-rest.js`、`survival-rest.js`，星尘是 `stardust-fs.js` 的 `DESK.rest`。改了动着的桌面，这几份跟着改，`playrun-passport-rest.test.js` 会对数。`calm(null)` 又动了。减弱动态没有它，停住就不画。书里画桌面的那一处要认 `calm.skip`。
- 着色器头一回真用上，手机才现编，一卡就是大半秒。所以结局停着的时候 `film.js` 的 `warm` 把每一段先各画一格，最后把第一格留在屏上。加了新的着色器，看看 `WARM` 里有没有哪一格用到它。

## 前面各站的页

书的先后：封面 → 各站（`pages`）→ 盖章 → 得到的、数、路线卡（`tail`）→ 清点。没有一面是空的。

`open(o)` 另外收：
- `pages`：`[{up: 面, down: 面}]`，一个跨页一个。面 = `{stops: [{name, time, image, mine}], wide}`。`image` 可能是 `null`，也可能是缩好的小画布（最长边 640），都能直接 `drawImage`、读 `width` `height`。`wide` 真：这一站占整跨页，`up` 放图、`down` 放字和章，两面是同一站。怎么排的在 `model.js` 的 `spreads`。分享图给的是空的 `[]`。
- `tail`：`[{kind: 'got' | 'sum' | 'card', up: 面, down: 面}]`，盖章和清点中间的几个跨页，没读到的不在里头。面 = `{kind, side: 'up' | 'down' | 'wide', data}`。**同一个数组后来还会多一个**（路线卡晚到），书每次现读 `tail.length`，别抄一份。
- `here`：走到一半的书才有（`trip.open`），一个跨页，和 `pages` 里的一样。没有盖章，它就占盖章那个位置（第 `sheets` 个），书翻开在这儿；`open` 里先画好，`load(sheets)`、`drop(sheets)` 也管它。后面 `tail` 里先是没走到的站：`{kind: 'blank', data: {n}}`，只有空章圈，画在 `tail.js`。
- 新页的画法在各套的 `<套>-sum.js`，由 `tail.js` 的 `onto` 转过去；`tail.js` 的 `paintTail` 是平页用的。
- `line {names, image}` 走过的那条线；`items [{id, name, image}]` 最多 12 件，图最长边 320；`clues [字]` 最后一条在末尾；`said` 结局那句。`photos` 只有玩家拍的，一张没有就画 `line`。

给回：
- `sheets`：就是 `pages.length`。没有这一项就当 0，照旧只有两页。
- `again(said)`：清点那一页换一句结局重排（路线卡晚到，那句写在路线卡上，这里就去掉）。停着、人还没翻到的时候才叫，备好了再换，旧的放掉。
- `spent()` 可能没有：盖完章了，掀开、盖章用的整图再也用不上，放掉。叫了以后不再演 `pass`、`press`。
- `await load(i)`：把第 `i` 个跨页的上下两面（`pages[i]`；`i` 比 `sheets` 大的是 `tail[i - sheets - 1]`）照整分辨率重画一遍、传进显卡，换上去。每次都从 `pages[i]` 现读：图迟到了，外面直接改那个对象的 `image`，再叫一次。新的好了才换掉旧的，别先放。中间照旧 `await rest()`，一格 ≤ 66 毫秒；在演、手里拿着纸的时候 `rest()` 不回来，等停住再接着画。自己要来的画布用完自己收，抛出去的时候也收（`guard` 只管 `open` 那一段）。
- `drop(i)`：放掉。没有的、放过的再叫没事。
- `shot(p)`、`scene()` 里的编号从书的第一张算起：第 `i` 张纸正面是第 `i` 个跨页的下页，背面是第 `i + 1` 个跨页的上页；`low` 是第几个跨页的下页；`sheets` 是盖章，接着 `tail` 那几个，`sheets + tail.length + 1` 是清点，再加一是最后那张纸底下。`leaves` 里没有 `rest` 的那张时，上面摊着的是第 0 个跨页的上页，否则是 `rest` 那张的背面，第 0 个跨页可能已经放掉了，别去画它。

谁来叫：`stock.js`，只在等「盖章」、等着翻的时候。先是这一页，再是两边各一页，还装得下再多备一页，一共不超过 4 张，算上换画时的新旧两张。没备好的那边先不翻，记着这一下，好了自己翻。第一次叫以前会把用不着的那几张都 `drop` 一遍，开场连翻用的半张分辨率从这里放掉。

停在哪一页按「回到票夹」（或者最后一页再往上划）都就地合上，不翻到别处。

样例玩家在 `tests/playrun/passport-samples.js`：`open(名字, 读图)` 回上面这几样。

## 声音

`sound.js` 放，`film.js` 说什么时候：落桌、掀起一张、章碰到纸、封面合到底。跟「音频」那个开关（`utils/sound-prefs.js`），关着一个播放器都不建；减弱动态照响。

`sound/` 里的四个文件都是 [Kenney](https://kenney.nl) 的，CC0 1.0（https://creativecommons.org/publicdomain/zero/1.0/），原样没改，取自 npm 包 `game-sound-effects@0.2.5`：

| 文件 | 原来叫 | 哪一套 |
|---|---|---|
| `turn.mp3` | `bookFlip2` | RPG Audio |
| `land.mp3` | `bookPlace1` | RPG Audio |
| `stamp.mp3` | `impactSoft_heavy_000` | Impact Sounds |
| `shut.mp3` | `bookClose` | RPG Audio |

网页那份（`assets/sfx/*.mp3`）没有进公开仓库，这里取不到。
