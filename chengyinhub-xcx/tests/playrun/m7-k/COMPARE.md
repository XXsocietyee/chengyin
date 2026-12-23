# M7-k 对照表：顶栏和角落宠物
网页出处都在 `proto/dice-run` 的 `proto/run/`，小程序文件都在 `chengyinhub-xcx/pages/play/`。图在 `shots/`，左网页右小程序，用 `shots.js` 出（真的故事页 + 合同里的假服务器，无头浏览器画，不是真机）。

| 元素 | 网页出处 | 小程序 | 状态 | 差在哪 |
|---|---|---|---|---|
| 顶栏淡影：量底色、每次 0.02、到 4.8、最深 0.6 | src/stage.js:62 `shade()` | utils/dice-bar.js | 做到 | 现在看不到：掷骰的画面 `.dz` 整屏不透明，盖在它上面。M1 那边改成透明就露出来 |
| 掷骰时第二行退掉、出来马上在 | src/run.css:29 | dice-bar.js、index.wxss `.is-dz` | 做到 | |
| 掷骰时主题名还在 | src/stage.js:63 | index.wxml 末尾 `.dice-bar` | 做到 | 在掷骰画面上面另画一条，位置相同 |
| 掷骰时返回钮的底 | src/stage.css:4 | dice-bar.js `back` | 有差别 | 只在压了淡影时换；纸本默认配色的返回钮本来就偏灰、箭头看不清，没开掷骰也这样，没动 |
| 宠物模式的顶栏：名字、背包、故事、齿轮、罗盘和米数 | site/hands.css:55-57、site/pet.js:181 | index.wxml `.dice-bar`、dice-bar.js `petBar` | 有差别 | 宠物模式组件自己还有一排「故事 / 名字 / 几米」，没有开关能关，现在让到下面不叠着。纸本、末世按钮的颜色跟脚下的地走 |
| 返回先回故事，再按才离开 | site/pet.js:174 | dice-run.js `openLeaveConfirm`、dice-pet.js `back` | 做到 | |
| L5-024 下一站卡片右边那样东西 | site/pet.js:43、hands.css:160 | dice-pet.js `propPic`、index.wxml `.dice-obj` | 接好了，还看不见 | 图的地址在 `dice/pet-integ` 的公共清单里，那边合进来才有；截图是临时填上地址拍的 |
| L5-028 滑着走，停 420 毫秒站住 | site/pet.js:33,50 | dice-pet.js `guide.scroll` | 做到 | |
| L5-029 程序自己滚的不走（1.2 秒、0.9 秒） | site/pet.js:162,182 | `guide.skip`、`done` | 做到 | |
| L5-031 点别处就醒，说一句 | site/pet.js:34 | `guide.touch` | 做到 | |
| L5-032 剩 21 到 90 米一直闻，到了欢呼 | site/pet.js:49-50 | `guide.remind`、`distance` | 做到 | 网页按读到哪算，小程序按定位算；没给定位就不提醒 |
| L5-033 正文里开旧玩法时缩到 0.62 | site/pet.css:3,9 | index.wxss `.is-game` | 有差别 | 气泡的字和收起箭头跟着一起缩，没有放大回来，要改 run-pet |
| L5-037 气泡和「边走边听」不碰 | src/stage.js:125 | — | 用不着 | 五只、四种屏、七类话都量过，气泡最低也在那颗按钮上面 |
| L5-044 做题时藏起来 | src/run.css:25 | run-stage 换场面时拿走 | 做到 | |
| L5-045 掷骰、恢复球时淡出，回来淡入 | src/run.css:29,64 | dice-pet.js `ghost`、`fadeIn` | 有差别 | 画布先拿走，用一张不动的图替它淡出；回声单独出现那 0.7 秒没做，小程序里没有那个场面 |
| L5-046 旧全屏玩法时藏起来 | site/hands.css:86 | index.wxml `is-hid` | 做到 | |
| L5-047 不同时出原来的同伴小气泡 | site/pet.css:60 | — | 用不着 | 小程序的途中气泡 `navbubble` 在故事流下面，被整页盖着；没单独写测试。原来的角色按钮收起（`is-none`） |
| L5-048 「边走边听」收成小圆去左边 46 | site/pet.css:60 | dice-pet.js `LEFT` | 做到 | 截图的假数据没有朗读，图里没有这颗；测试量了 |
| L5-049 右上角头像 | site/pet.css:10-12 | dice-pet.js `FACE` | 做到 | 五只各量一次，对着 `dice/pet-art` 的图看过 |
| L5-050 往左划 70 像素进宠物模式 | src/base.html:4837 | `touchstart`、`touchend` | 做到 | |
| L5-051 背包数字 | site/pet.js:181 | index.wxml `.pbag-n` | 有差别 | 只数服务器背包里的；路上捡的零件网页会 +1，小程序不进服务器背包，不加 |
| L5-052 减弱动态不过渡 | site/pet.css:48 | dice-pet.js `calm` | 做到 | |
| L5-053 没有下一站：不闻、不提距离 | site/pet.js:42-48 | `distance` 返回空 | 做到 | |
| 走进来：章首的门开了、字写完才走 | site/pet.js:40 | dice-pet.js `arrive` | 做到 | |
| 收起、叫回 | site/pet.js:36-38、hands.css:148 | run-pet，`keep` 记住 | 做到 | 换场面回来还收着；退出重进不记 |
| L5-200 进宠物模式 0.45 秒淡入，故事 0.3 秒淡出 | site/pet.css:16-20 | `fadeIn`、`soft`、`under` | 有差别 | 网页一开始就换成宠物模式的底色，小程序是两边叠着淡 |
| 回故事 0.45 秒淡出 | site/pet.js:162 | `close` | 有差别 | 角落里那只网页马上在，小程序等 0.45 秒再淡进来：同屏不多开画布 |
| L5-341 「获得」提示，2.6 秒 | site/pet.js:137、src/base.html:8460 | `take`，复用 proto-sheets | 有差别 | 没写「已装进背包」（没进服务器背包），小图是名字第一个字 |
| 头顶那张纸 | site/pet.js:43 | — | 没做 | run-pet 还没有收纸的属性，页面传了也没用 |
| 按压反馈、44px 热区、读屏名字 | — | index.wxml、index.wxss | 做到 | |
| 没开掷骰的主题 | — | 全部挂在 `dice.on` 后面 | 做到 | 测试逐个节点比过，不取分包、不发请求 |
