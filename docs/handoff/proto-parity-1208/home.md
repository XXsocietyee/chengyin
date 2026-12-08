# HOME 车道 — 票夹 / 出发前 / 开场路线卡 原型对齐(branch `proto/home-1208`)

基线:master `9efec70d`(= Cursor PR #94–#111 经 #112 全部合入,不需要再逐个合)。
原型:`origin/design/prototype-web` `prototype/web/mp.html`,无头 Chromium 390×844,先 `OVR={style:null,pal:null}` 再 `startGame(GAMES[i])`;参考截图在 `home/*.jpg`,数值全部取自渲染后的 `getComputedStyle`(不是照源码猜)。
本车道跑不了微信开发者工具,下表每一行的「修复」都是把原型渲染值逐值搬进 WXSS / WXML;像素比对留给 lead。

## 开工时的现状(与任务书写的不一样,先说清)

- 票夹已经在 master 上:`pages/topic/tickets`(xfer-20261207 HOME 道),不是金字塔;入口是首页「编辑精选」标题行的「票夹」。本车道没有重做,只补差异。
- 开场结束的路线卡也已经在 master 上:`pages/play/components/route-fly`(`.op2__pop`,随 #112 合入)。任务书说「小程序缺这张卡」是按更早的截图写的。本车道只补材质差异,没有另起组件。
- 原型里没有「主题详情 + 购买 / 价格弹层」这一屏:票上的「选择」直接 `startGame()` 进出发前。小程序的详情 / 购票页(`pages/topic/index`、`pages/templatedetail`)没有可对照的原型状态,本车道没有动它们。

## 对照表

| 状态 | 原型截图 | 差异(原型渲染值 → 小程序原值) | 修复 commit | 仍未解决(原因) |
|---|---|---|---|---|
| 票夹 · 票条右上 | home/home.jpg、home-open1..5.jpg | 原型「城市 · 外观名」(上海 · 星尘);小程序「城市 · 城市定向 / 自由探索」(audit AU-04) | `5c6e7c0b` | — |
| 票夹 · 展开读数 | home/home-open1.jpg | 原型 分钟 / 公里 / 章 / 外观;小程序 分钟 / 公里 / 站 / 评分 | `5c6e7c0b` | 列表接口不带 look_json 和章数,现在每张票(最多 5 张)各读一次 `/api/topic/info-to-user`,齐了或 2.5 s 后亮票夹。更省的做法是列表接口直接带 `lookStyle` + 章数(后端跨模块改动,留给 lead 定) |
| 票夹 · 顶栏 | home/home.jpg | 原型小程序版标题靠左(x=64,14.5px/700);小程序居中 | `5c6e7c0b` | 用的是 cy-nav-bar 现成的 `title-align="left"`(字重 600,原型 700);没有为此改共享组件 |
| 票夹 · 季节票「圣诞寻树」 | home/home.jpg | 原型整摞最上一张 No.000,深蓝票面、红白绳、「去选城市」;小程序没有 | — | 未做。audit AU-03 已认领票面,数据要 xmas 车道的生成脚本出一份 pages/topic 分包能读的入口(分包之间不能 require)。原型票面定值见 xmasgame.css:2-6、92-93(`.tkh__t--xmas`)与 xmasgame.js:45-52 |
| 票夹 · 「今天 N 人走过」 | home/home-open1.jpg | 原型是按 id 算出来的假数;小程序用接口真数(N 人已报名 / N 人看过),没有就不出 | — | 故意保留:不编造人数 |
| 票夹 · 「组件库」药丸 | home/home.jpg | 原型顶栏有,小程序没有 | — | 故意不做:那是原型自己的开发入口,不是产品功能 |
| 票夹 · 按下反馈 | — | 原型票条 / 「选择」不在 `LIQ_PRESS` 里,按下无形变;小程序是通用 `.cy-pressed`(.97 / .92) | — | 故意保留:小程序控件要有按下反馈;震动已由 audit AU-05 去掉 |
| 票夹 · 尺寸 / 弹簧 / 进场 | home/home-switch-200ms.jpg | 逐值核对无差:票 358×468、圆角 22、票条 50 / 44、间距 6、名字 17→26px、`.62s cubic-bezier(.22,1.18,.36,1)`、逐张 45 ms、齿孔 22px、按钮 46px | — | — |
| 出发前 · 一猫三主(星尘) | home/yimao-brief.jpg | 主按钮字色 #1B1206(原 #0B0B0C);白配色下 #FFF | `02b2b1d0` | 标题字体:原型是主题自选字体(Long Cang 手写),小程序是宋体。属字体加载(theme 车道) |
| 出发前 · 迟到情书(纸本 / 旧纸) | home/chidao-brief.jpg | 第二个按钮字色 = `--mute` #47381F(原墨色 #2E2416);乌金笺配色下该按钮无底 | `02b2b1d0` | 标题 / 副标题字体原型是霞鹜文楷 → 楷体,小程序宋体(同上) |
| 出发前 · 七封信(纸本 / 牛皮纸) | home/qifeng-brief.jpg | 同上 | `02b2b1d0` | **外观色板不一致**:原型 纸本 / blue 渲染为底 #D2B286、墨 #1E140A、次 #2A1E12、朱 #8E2A1E;`look-tokens.wxss:26` 是 #B08C62 / #2A1E12 / #2A1E12 / #81261B。整套外观变量归 theme 车道,本车道没改 |
| 出发前 · 爷爷的画(末世 / 雪) | home/yeye-brief.jpg | ① 原型出发前屏没有 `.brief` 祖先,games.css:895 的整屏压暗和正文字影并不生效 —— 小程序却画了,已去掉;② 补顶栏窄遮罩(屏顶 → 110px,rgba(8,14,24,.55) → 0)和 `.brief__glass`(白 6% → 0 @40%);③ 顶栏标题三层字影;④ 主按钮字色 #1A1008 | `02b2b1d0` | 天空底(原型是 canvas World 实时天气)没法在这里比,需要开发者工具截图确认去掉压暗后正文仍清楚;标题字体(Ma Shan Zheng)同上 |
| 出发前 · 旧物罢工(城市) | home/jiuwu-brief.jpg | ① 返回钮切角 8px(原 9px,9px 是按钮的);② 3D 城市署名行 10px / 白 72% / 底 22px / 字影(原 9.5px / 白 50% / 底 8px) | `02b2b1d0` | 标题字体(站酷庆科黄油体)同上 |
| 出发前 · 按钮按下(全部外观) | — | 原型 `.b:active{transform:scale(.96)}` .12s,再叠液体弹簧;小程序是通用压暗 + .97。改成 scale(.96) .12s、不压暗;液体弹簧本来就有(press.wxs 的 play 预设含这两个按钮) | `02b2b1d0` | — |
| 路线卡 · 迟到情书 / 七封信(纸本) | home/chidao-routecard.jpg、qifeng-routecard.jpg | 原型是一张真纸:纸纹图 360px 平铺 + 暗角、四边毛边(遮罩)、下面一团模糊的托影(上 18 / 左右 10 / 下 −8,blur 16);「进入第一章」是印泥章:漏墨噪点 + 不齐的印字边。小程序原来是纯色直角块 + 普通投影 + 平按钮 | `88d94e3f` | 纸纹图复用弹层已传 OSS 的 `xfer-20261207/pop/pop-paper-*.jpg`,没有新增图片;毛边用主包现成的 `components/proto-pop/deckle.js` 按卡片实际尺寸生成 |
| 路线卡 · 一猫三主(星尘) | home/yimao-routecard.jpg | 色散描边少了 `blur(.35px)` | `88d94e3f` | — |
| 路线卡 · 爷爷的画(末世) | home/yeye-routecard.jpg | 玻璃上的水汽层缺失(雷暴 / 雨 = 水珠,雪 = 霜点,晴 = 眩光,雾 = 雾气);雾配色的卡片投影 | `88d94e3f` | — |
| 路线卡 · 旧物罢工(城市) | home/jiuwu-routecard.jpg | 卡面少一层 5% 白噪点 | `88d94e3f` | — |
| 路线卡 · 「进入第一章」按下 | — | 原型 `.op2__go` 在 `LIQ_PRESS` 里(宽控件 .975 × .96 弹簧);小程序只有变淡 | `88d94e3f` | — |
| 路线卡 · 版式 / 文案 / 读数 | home/*-routecard.jpg | 逐值核对无差:内距 28/22/22、标题 28px、读数 24px、章节行 14px / 圆点 24px、按钮 54px、遮罩 rgba(0,0,0,.28) | — | 「公里 / 分钟 / 站 / 个玩法」的数据来源没有核(页面 JS,gates 车道) |

## 动了别的车道的文件(都是最小改动)

- `pages/play/components/route-fly/index.{js,wxml,wxss}`(gates 车道):只动路线卡 `.op2__pop` 的材质规则;JS 加一个 `cardOn` 观察器(纸本时量一次卡片尺寸生成毛边)和两个 data 字段;WXML 给卡片 / 按钮各加一个 style 绑定、按钮加按压弹簧绑定、文件头引 `press.wxs`。飞行时间线、相机、章间卡都没碰。
- `pages/play/index.wxss`:只改 2441–2452 行一带的 `.st-intro--brief` 规则并在其后追加。audit 车道改的是 2419–2433 行,用 `git merge-tree` 试合过(见下)。`pages/play/index.wxml` 没动(audit 改了第 598 行,避开)。
- `pages/topic/tickets/index.js`:改 `load()`;audit 改的是 `onOpen` / `onGo`。

## 没有新增

没有新页面 / 路由,没有新 `@keyframes`,没有新图片(所以没有 `xfer-20261208-oss-manifest-home.json`),没有碰 `package-size.json`、后端、owners.json。

## 验证

在 `chengyinhub-xcx/`(最后一次全量,三个修复 commit 之后的工作树):

| 检查 | 结果 |
|---|---|
| `npm run lint` | 通过(exit 0) |
| `bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci` | 通过(exit 0) |
| `bash ci/xcx-check.sh` | 通过(exit 0) |
| `npm run test:unit` | 19861 项:19860 通过 / 0 失败 / 1 跳过。任务书说会红的「A3 全部包合计」这次没有红 |
| 与 audit 车道试合 `git merge-tree HEAD origin/proto/audit-1208`(audit @ `5484dc55`) | 无冲突 |

第一次全量跑出 1 项失败(`flow-walk-xfer-20261207.test.js` 断言票面 `kind === '城市定向'`),是本车道的改动造成的:按原型改了断言并在测试里写了原因。`home-look-xfer-20261207.test.js` 同理改了顶栏断言,并新增外观名 / 读数断言。

包体积(`package-graph.js estimate`,字节):

| 包 | 之前 | 之后 | 增量 |
|---|---|---|---|
| MAIN | 1974675 | 1974675 | 0 |
| pages/play | 1942514 | 1946475 | +3961 |
| pages/topic | 1493679 | 1495224 | +1545 |

pages/play 离 1950KB 硬上限只剩约 3.5KB,所以路线卡没有 @import 弹层的整份 palette.wxss,只抄了用到的几条。

## 给 lead 的开发者工具对照位置

- 票夹:`/pages/topic/tickets/index?city=上海`(需要后端有上架主题;shot-matrix C64 是 setData 夹具)。
- 出发前:`/pages/play/index?id=<主题 id>` 首屏(`storyIntro.brief`)。五个主题 = 五种外观 / 配色。
- 路线卡:出发前点「看路线,出发」,点一下地图跳过飞行,卡片升起;纸本看 迟到情书(旧纸)/ 七封信(牛皮纸)。

## 仍未解决(汇总)

1. 季节票「圣诞寻树」(audit AU-03 / xmas 车道数据)。
2. 纸本 / blue(牛皮纸)外观色板与原型渲染值不一致(theme 车道,`look-tokens.wxss:26`)。
3. 出发前标题的主题自选字体没有加载(theme 车道)。
4. 票面外观名 / 章数现在靠逐票读详情;建议列表接口直接带(后端,lead 定)。
5. 末世出发前去掉整屏压暗后的可读性、纸本路线卡毛边遮罩在真机 WebView 上的表现,都需要开发者工具 / 真机看一眼 —— 本车道只能保证数值与原型一致。
6. 小程序的主题详情 / 购票弹层在原型里没有对应状态,未动。
