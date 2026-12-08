# proto-parity-1208 · READ 车道(阅读面 / 顶栏 / 滚动反馈)

分支 `proto/read-1208`(自 master,先合入 Cursor #94、#99 —— 只有这两个 PR 动到本车道的文件)。
原型参照:`origin/design/prototype-web` 的 `prototype/web/mp.html`,无头 Chromium 1400×900(手机框 390×844,`--fit` = 1),
`OVR={style,pal}; startGame(GAMES[i], true); openChapter()` 逐个状态截图并导出计算样式。
参考截图都在 `docs/handoff/proto-parity-1208/read/`(47 张 jpg,每张 ≤ 50KB)。

**没有在微信开发者工具里跑过**(云端跑不了)。下面每一行都是「照原型的值改了源码 + 静态门禁 / 单测通过」,像素对比要 lead 在 DevTools 里做。
DevTools 里看这些屏:`pages/play/index`,五个官方主题(9914601 一猫三主 / 9913301 迟到情书 / 9913601 七封信 / 9914001 爷爷的画 / 9914301 旧物罢工)第一章的阅读面;换外观 / 配色改主题的 look_json。

## 对照表

| 状态 | 原型截图 | 差别(改之前) | 修在哪个提交 | 还开着的 |
|---|---|---|---|---|
| 阅读面 · 4 外观 × 5 配色 · 章首 | `read/read-<look>-<pal>-top.jpg`(20 张) | 正文从 300px 起、上沿渐隐 150→250px、下沿 80px;原型终值(v4.css)是 226px、118→196px、70px | 6a8b1616 | — |
| 同上 · 正文栏宽 | 同上 | 正文左 96rpx / 右 64rpx;原型两侧各 30px(58rpx) | ac6c1bae | — |
| 阅读面 · 滚到章节图 | `read/read-<look>-<pal>-mid.jpg`(20 张) | 章节图直角、不能点;原型是 18px 圆角框,框随它在屏上的高低前后倾 ±3°,图在框里反向挪 | 6a8b1616 | 原型还跟手机倾角(陀螺仪)倾,视图层 WXS 拿不到,只做了「屏上位置」那一半 |
| 章节图点开 | `read/lightbox-stardust.jpg`、`read/lightbox-paper.jpg` | 没有大图;原型点一下图从原位弹簧(k230 / c20)长成大图,底压到 86% 黑,图说只在大图下面出现 | 6a8b1616 | 关闭钮放在微信胶囊下面(原型 top 58px 会被真胶囊盖住) |
| 顺序:章名 → 正文 + 「本章要走 N 站」→ 章节图 | `read/read-stardust-default-top.jpg` | 已由 #99 对齐(站列跟在第一段后,图在两段正文后),核对无差 | #99 | — |
| 星尘 · 字后漂浮物 | `read/read-stardust-*-top.jpg` | 14 颗小点是静止的;原型按重力下落(近的快),滚动正文时被一阵往上的风带起,约半秒散掉再落 | a1302cdd | 原型里最近的几颗(z > .8)画在字前面;按「不许有东西盖字」的硬规则全部留在字后 |
| 圣诞 / 末世雪、雨 | `read/read-survival-blue-*.jpg`、`read/read-survival-red-*.jpg` | 每 100ms setData 一次(约 10 帧);现在视图层每帧写 transform,速度取原型 weather.js | a1302cdd | 粒子数少于原型(雪 40 / 原型 230,雨 36·48 / 原型 54·170),每颗是一个节点,没敢加 |
| 纸本 · 纸跟着字走 | `read/read-paper-*-mid.jpg` | 纸是贴死的背景图;原型纸跟正文 1:1 滚(正反交替拼接无缝) | 6a8b1616 | 卷边 / 抬起仍是原来的 setData 驱动(本次未动) |
| 末世 · 玻璃跟着字走 | `read/read-survival-*-mid.jpg` | 玻璃纹理烘在静帧里不动;加了一层磨砂颗粒 + 两道斜反光跟正文 1:1 滚 | 6a8b1616 | 原型是 WebGL 玻璃着色器(水珠折射、彩虹边);这里是 CSS 近似,没有水珠 |
| 城市 · 街景跟着字走 | `read/read-cyber-*-mid.jpg` | 街景静帧不动;现在随滚动上移(0.08 倍,最多 16% 屏高) | 6a8b1616 | 原型是 WebGL 三维街道、滚动 = 往前走;小程序这边是 OSS 静帧,只能平移,不是同一个效果 |
| 文字显形 · 每种外观 | (动效,看原型 intro.js revealText / paper.js paperWrite) | 跟随外观时在 3~4 种里轮换(聚星 / 浮现 / 呼吸光…);原型每种外观只有一种:星尘逐行对焦、纸本笔写、末世凝结、城市打字 | 6a8b1616 | 纸本原型按真实折行裁切,这里按字给同样的节奏(每字 ≈32ms、逗号停 77ms、句号 148ms);星尘按每行约 20 字估行 |
| 纸本正文 | `read/read-paper-yellow-top.jpg`、`read/read-paper-red-top.jpg` | 16px / 1.9 系统字;原型 18px / 1.95 楷体、字距 .02em;红格信笺行线跟 1.95em 行高、段距是一行格;路线清单是一张小笺 | ac6c1bae | 原型用 CY WenKai 网络字体,包里没有,落到 Kaiti SC / STKaiti。牛皮纸配色 token(#B08C62 / 原型 #D2B286)在生成文件里,不归本车道 |
| 末世 / 城市正文 | `read/read-survival-default-top.jpg`、`read/read-cyber-default-top.jpg` | 末世缺字后的三层暗晕和顶栏后的暗带;城市圆钮是圆的(原型切角 8px、青色 10% 底) | ac6c1bae | — |
| 顶栏 | `read/read-stardust-default-top.jpg` | 标题 13px(原型 14.5px);玻璃圆钮透明度 .1(原型 .08);角色钮是灰玻璃(原型强调色实心圆 + 标题字体首字) | ac6c1bae、e0fea11a | 角色钮的呼吸动画要 @keyframes,棘轮不许加,没做 |
| 顶栏 · 读数 | 同上 | 故事面上有生命值、头像 + 属性行;原型故事面不放读数(在背包顶上) | 6a8b1616 | 生命值挪到背包顶上一行(改了别的车道的 `theme-backpack.wxml` 一行);角色卡仍从「更多 → 我的角色」进 |
| 顶栏 · 背包入口 | 同上 | 背包钮 + 线索册钮 + 「更多」里的「背包与任务」三个入口;有外观的主题现在只有顶栏一个背包钮(线索在背包的线索页签) | 6a8b1616 | 案件册钮(另一份内容)保留 |
| 左上雷达 | `read/topbar-radar-stardust.jpg`、`read/topbar-radar-cyber.jpg` | 雷达开着时右边一排按钮被藏起、标题不动;原型标题上移淡出、按钮留着,收起钮是墨色小圆 | ac6c1bae | 雷达盘面本身(底图 / 路线)没动 |
| 地图弹层 | `read/map-popup-stardust.jpg` | 未改(#98 在做) | — | 归 #98 / 地图车道 |
| 边走边听入口 | `read/read-stardust-default-top.jpg`、`read/walkpill-min-stardust.jpg` | 灰底小胶囊 + 走路图标,收起只是缩小;原型墨色实心 48px 胶囊 + 圆环点,往下读收成右下角圆钮 | ac6c1bae | 原型过渡的是 left / padding,这里改成只动 transform;进章 3.2s 后才滑入那一下没做 |
| 边走边听 | `read/walk-mode.jpg` | 跟外观换底、章节牌 + 进度条 + 两颗大按钮;原型固定近黑底、顶上一行、96px 箭头、84px 米数 + 「米」、下一站、到站卡 | ac6c1bae | 原型底部是逐句旁白(字幕 + 重听 / 暂停 / 下一段);小程序只有整章旁白开关,没有逐句,底部仍是「导航 / 我已到达」。转向提示(「沿这条路一直走」)没有数据,显示步行分钟 |

## 动到别的车道文件的地方

- `pages/play/theme-backpack.wxml`:背包 notice 插槽加一行生命值(读数从故事面挪过来)。
- `pages/play/flow.wxss`:边走边听入口胶囊的原型样式(加在文件末尾,老主题样式不动)。
- `pages/play/utils/proto-world.js`:`dotsFor` 每颗多给一个深度 `z`;`fall()` 不再用,删了。
- `pages/play/index.js`:两处单行挂钩(`data.heroBox` 默认值、`onStoryTap` 里认章节图),没有增删行。
- `pages/play/index.wxml`:大图层加在文件末尾,前面各绑定的行号 / 序号没动(动作台账按它们登记)。

## 改了的单测(都是钉旧样子的,各带一行原因)

`theme-look.test.js`(文字动效不再轮换)、`play-topbar.test.js` 和 `walking-sync-and-ux.test.js`(一个背包入口)、`play-chapter-story-blocks-contract.test.js`(章节图外多一层圆角框)、`chapter-flip-looks-xfer-20261207.test.js`(街景多一个类)、`flow-walk-xfer-20261207.test.js`(边走边听没有进度条)。

## 验证

- `npm run lint`(UI-GATE-0 + JS-SCOPE):通过。
- `bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci`:通过。
- `bash ci/xcx-check.sh`:通过(小程序静态门、漫游红线、H11 零回归)。
- `npm run test:unit` 全量:19857 条,**通过 19855,失败 1,跳过 1**。失败的那一条是已知的 `A3:全部包合计 est 不超过棚线与硬上限`(master 上就红,lead 另修);其余全绿。
- 没有新增 `@keyframes`,没有给布局属性加 transition,没有 `transition: all`;没有新页面 / 路由;没有动 `scripts/baselines/package-size.json`;没有新增图片。

## 包体积

`pages/play` 分包估算:改之前 1,933,159 字节 → 改之后 1,948,792 字节,**+15.6KB**(车道额度 +40KB;硬上限 1950KB = 1,996,800 字节)。主包不变(1,974,452)。

## 还开着的(汇总)

1. **全部没在微信开发者工具里看过。** 尤其要看:`story-lines.wxs` 里的 `requestAnimationFrame` 循环(14~48 个节点每帧 `setStyle`)在真机上的帧率;`this.animate` 的大图弹簧;纸那层 300% 高的背景图在低端机上的内存。
2. 城市:原型是 WebGL 三维街道(滚动 = 往前走),这里是 OSS 静帧随滚动平移,不是同一个效果。
3. 末世玻璃:原型是 WebGL 着色器(水珠、折射),这里是 CSS 颗粒 + 斜反光跟字滚,没有水珠。
4. 章节图跟手机倾角倾斜的那一半没做(视图层拿不到陀螺仪)。
5. 边走边听底部的逐句旁白(字幕 + 重听 / 暂停 / 下一段)和转向提示:小程序没有逐句旁白和转向数据,没做。
6. 角色钮的呼吸动画(要 `@keyframes`)、边走边听胶囊进章 3.2s 后滑入那一下,没做。
7. 星尘最近几颗漂浮物在原型里画在字前面;按硬规则全部在字后。雪 / 雨的颗数少于原型。
8. 纸本:CY WenKai 字体不在包里(落到系统楷体);牛皮纸配色 token 与原型不一致(生成文件,不归本车道);笔写按字不按真实折行;卷边 / 抬起仍走 setData。
9. 地图弹层、雷达盘面本身没有动(归 #98 / 地图车道)。

