# AUDIT-SYSTEM — 整个游玩体验共用的那一层（声音 / 触感 / 字体 / 图标 / 状态 / 过场 / 设置 / 首次与权限）

车道：AUDIT-SYSTEM（proto-parity-1208）。原型 = `origin/design/prototype-web` 的 `prototype/web/src/world/*`（下文简写 `proto:文件:行`）；小程序 = `master@46a4fcd1` 的 `chengyinhub-xcx/*`（下文简写 `xcx:路径:行`）。
判定：**MATCH** 一致 · **DIFF** 有差（写明差在哪）· **MISSING** 小程序没有 · **N/A** 原型没有、无可对齐。
修复列「本车道 PR n」= 分支 `proto/audit-system-1208-<n>`；别的车道负责的写车道名，本车道不动。
换算 1px = 750/390 = 1.923rpx。基线 master `46a4fcd1`；之后 `ec527431`（#170）把 chapter-flip 挪到 `pages/playkit/components/chapter-flip/`，下文按新路径写。业主规则（BRIEF-pop / CLOUD-BRIEF）：**界面无音效，只用触感**；旁白与主题配乐是内容，保留。

## 1. 声音

原型在 2026-12-05 把界面音效全部拿掉：`proto:walk.js:130-133` 把 `chime(ok)` 改成 `vibrate(ok ? 10 : 30)`、`dirPing` 改成空函数。仓库里没有任何音效文件（`prototype/README.md`：音频不随仓库，产品本就没有界面音）。所以「点按 / 开合弹层 / 成功 / 失败 / 翻页 / 金币 / 解锁 / 奖章 / 倒计时」**一律没有声音**，只剩下面这几路内容音频。

| 项 | 原型 | 小程序 | 判定 / 修复 |
|---|---|---|---|
| 界面音效（tap / sheet / 成功 / 失败 / 翻页 / 金币 / 解锁 / 奖章 / 倒计时） | 全部改成触感 `proto:walk.js:130-133` | 无界面音效；`xcx:pages/playkit/utils/judge-haptic.js:7` 注明「没有声音」 | MATCH |
| 方向提示音 dirPing | 空函数 `proto:walk.js:133` | 无 | MATCH |
| 两个开关：背景音乐 / 旁白（小程序版在「更多」里） | `proto:walk.js:122-127`：行文案「背景音乐 · 这条线自己的音乐和环境声」「旁白 · 把故事读给你听」；默认 voice=false、music=true，存 `cy_snd`（`proto:walk.js:6-7`） | `xcx:pages/play/index.wxml:525-531` 同文案；默认同（`xcx:pages/play/utils/sound-prefs.js:28`），按账号存 `play.voiceOn.<账号>` / `play.musicOn.<账号>` | MATCH（按账号存是有意的） |
| 开关即时生效 | `proto:walk.js:13-16`：关音乐立刻停底乐、开音乐立刻起；关旁白立刻 `speechSynthesis.cancel()` | `xcx:pages/play/index.js:4679-4699` toggleThemeBgm / toggleNarration 同样当场停 / 起 | MATCH |
| 开关提示 toast「旁白：开」1100ms | 只在 app 版章节右上角圆钮上（`proto:walk.js:11`，`walk.js:111` 仅 app 构建挂）；小程序版的「更多」行不弹 toast | 不弹 | MATCH |
| 底乐淡入 | `proto:walk.js:48` `linearRampToValueAtTime(.55, now + 2.5)`：**2.5s 从 0 淡入** | `xcx:pages/play/index.js:4584` 直接以目标音量起播 | **DIFF** → 本车道 PR 2 |
| 底乐淡出 | `proto:walk.js:50` `ambienceStop`：**0.8s 淡到 0 再停** | `xcx:pages/play/index.js:4626` 起 `_stopThemeBgm` 立刻 stop | **DIFF** → 本车道 PR 2 |
| 旁白压低底乐（ducking） | `proto:walk.js:62`：念时底乐 .55 → .3（×0.55），0.4s 斜坡 | `xcx:pages/play/index.js:50-51,4550-4556`：theme .25→.1、station .35→.14（×0.4），瞬切 | DIFF（比例与斜坡；音源不同——原型是合成环境声、小程序是作者配乐——绝对音量不可比，比例留小程序现值；记录，不改） |
| 叠放规则 | 同一时刻一路底乐（`ambienceStop()` 先停旧的，`proto:walk.js:38`） | 主题配乐与站点配乐互斥，同曲续放（`xcx:pages/play/index.js:4634-4660`） | MATCH |
| 静音键 | 无（web） | 底乐跟随静音键、旁白不跟（`xcx:pages/play/utils/audio-session.js:8-9,57`） | N/A（小程序更合理，保留） |
| 来电打断 / 恢复 | 无 | `xcx:pages/play/utils/audio-session.js:38-47` | N/A |
| 听歌识曲 / 唱片 | `proto:games.js:121`、`stop.js:65` 点了才播 | 玩法内播放，归 AUDIT-GAMES | AUDIT-GAMES |
| 走路模式环境声 / 到达声 | `proto:walk.js:101` 到达 chime→触感 | `xcx:pages/play/utils/flow-walk.js:253-263` 触感 | 见 §2 |

## 2. 触感

原型 `vibrate(ms|pattern)`（`proto:core.js:22`）；小程序 `wx.vibrateShort` 只有 light / medium / heavy 一下，图样用定时器接。项目规则（`xcx:utils/motion.js:210-216`）：**减弱动态效果下不震、失败不掀翻调用方**，统一走 `motion.haptic()`。

| 触发 | 原型 | 小程序 | 判定 |
|---|---|---|---|
| 判对（玩法） | `[15,40,25]` + chime→10（`proto:games.js:74`） | light + 55ms 后 medium（`xcx:pages/playkit/utils/judge-haptic.js:24-36`） | MATCH |
| 判错（玩法） | `60` + chime→30（`proto:games.js:77`） | heavy（`judge-haptic.js:38-44`） | MATCH |
| 站点答对 / 答错（故事流内） | 同上（`proto:stop.js`） | `xcx:pages/play/index.js:8128-8129`、`7779` | MATCH |
| 同一判定去重 | 无（原型只一处调用） | `judge-haptic.js` 1200/300ms 与 `gk-result.js:20-45` 400ms 两份实现并存 | DIFF（重复实现，归 AUDIT-GAMES 合并） |
| 线索记进案件册 | chime 10 + `15`（`proto:core.js:362`） | 归 SHEETS（人物表） | 其他车道 |
| 打开地图 App | `10`（`proto:core.js:244`） | light（`xcx:pages/play/components/map-popup/index.js:91`），**裸调 `wx.vibrateShort`，减弱动态下照震** | DIFF → 本车道 PR 3 |
| 提示充能球每点一下 | `8`（`proto:hints.js:17`） | light，满格 medium（`xcx:pages/play/utils/play-help-panel.js:244-245`），**裸调** | DIFF（减弱动态）→ PR 3 |
| 路线飞越每过一站 | `8`（`proto:map.js:121`、`map3d.js:80`） | light（`xcx:pages/play/components/route-fly/index.js:145`），**裸调** | DIFF（减弱动态）→ 归 gates（飞越） |
| 路线飞越到终点 | `[10,50,10,50,30]`（`proto:map.js:127`、`map3d.js:85`、`vmap.js:204`） | 无 | **MISSING** → 归 gates（飞越） |
| 章节结束 / 通关 done | `[8,30,8]`（`proto:finale.js:20`） | `xcx:pages/playkit/components/chapter-flip/index.js:566,618` light | MATCH（单下近似） |
| 纪念卡翻面 | `8` / 甩 `6`（`proto:finale.js:65-66`） | `xcx:pages/playkit/components/chapter-flip/index.js:763` light | MATCH |
| 通关 900ms 处 | chime + `[10,40,20]`（`proto:finale.js:68`） | `xcx:pages/playkit/components/chapter-flip/index.js:736` medium | MATCH |
| 走路模式到达 | `[30,60,30]`（`proto:walk.js:101`） | heavy + 180ms heavy（`xcx:pages/play/utils/flow-walk.js:259-260`） | MATCH；兜里唯一的到站信号，减弱动态下也震（PR 3 特意不改） |
| 盖章落下 | `18`（`proto:stamps.js:85`） | 归 AUDIT-GAMES / finale | 其他车道 |
| 纸本章节印 | `[6,30,14]`（`proto:paper.js:115`） | 归 gates | 其他车道 |
| 角色 / 宠物戳一下 | 1 下 `10`/`12`，2 下 `14`，3 下 `[8,40,8]`（`proto:character.js:86`、`pet3d.js:225-228`） | `xcx:pages/play/components/play-companion/index.js:88` pokeHaptic(n) | MATCH |
| 岛（角落小地图）展开 / 收起 | `8` / `6`（`proto:island.js:205,211`） | 归 POP（map-popup） | 其他车道 |
| 卡包撕开 / 爆开 / 发牌 | 原型无卡包 | `xcx:pages/play/index.js:1672,1686,1726,1776` light/heavy，**裸调** | N/A（小程序独有）；减弱动态 → PR 3 |
| 长按跑完 / 券落袋 / 咔哒 / 站点卡点开 | 原型无 | `xcx:pages/play/index.js:1589,8226,8702`、`utils/fe-story-gate.js:178`，**裸调** | N/A；减弱动态 → PR 3 |

## 3. 字体与排版

| 项 | 原型 | 小程序 | 判定 |
|---|---|---|---|
| 基础字体 `--ui` | `proto:world.css:1` 系统无衬线栈 | `xcx:components/proto-pop/sheet/index.wxss:9`、`pages/play/index.wxss:16` 同栈 | MATCH |
| 纸本网络字体「CY WenKai」 | `proto:games.css:812-813` `@font-face` + `font-display:swap`，用于正文 / 章标 / 题目 / 选项 / 门 | 只写系统 `"Kaiti SC","STKaiti",…`（`xcx:pages/play/index.wxss:2337,2390`、`pages/playkit/gk-looks.wxss:13`），从不加载 WenKai | **MISSING**（安卓无楷体时退宋 / 黑）。需把字体子集放 OSS + `wx.loadFontFace`，属新增外部资源 → **needs approval**（OSS 上传由业主做） |
| 字体加载前（FOUT） | `proto:paper.js:126` 启动即 `document.fonts.load`，swap，不藏字 | 手写体 `CyStoryHand` 用 `wx.loadFontFace`（`xcx:pages/play/utils/story-font.js:58`），系统字先顶上，不藏字 | MATCH（都是 swap） |
| 正文 `.ln` | `proto:v4.css:210` 16px/1.9，.86，.01em | `xcx:pages/play/index.wxss:2331,2386` 31rpx/1.9 | MATCH（AUDIT-PLAY） |
| 正文 纸本 | `proto:games.css:814` 18px/1.95，.02em | `index.wxss:2337` 35rpx/1.95，.02em | MATCH |
| **大字号** | `proto:stop.js:157` 设置卡开关 → `#ph.big`，`proto:v4.css:7` `.phone.big .ln{font-size:19.5px!important}`（压过各外观），当场生效 | `xcx:pages/play/proto-rows.wxss:32-33` `.play--read-big .chfull__para` 44rpx，但**特异性低于** `.chfull.is-proto .chfull__para`（`index.wxss:2331`）与纸本规则（`:2337`），原型模式下**根本不变大**；且游玩页 onLoad 不读 `play.readingBig`，要等打开背包（`xcx:pages/playkit/components/proto-bag/index.js:222`）才补读 | **DIFF** → 本车道 PR 1 |
| 章标题 / 眉标 | `proto:v4.css:11-12,211` | `index.wxss:2328-2329` | MATCH |
| 开场标题 `--fd` | `proto:world.css:18-22`：星尘 Long Cang→衬线、末世 Ma Shan Zheng→衬线、城市 ZCOOL→ui（均未链字体，实际回退） | `xcx:pages/play/look-tokens.wxss:17,30,36` 星尘宋体、末世 / 城市苹方 | DIFF（末世回退衬线 vs 无衬线）→ 归 THEME / gates（外观字体） |
| 弹层标题 / 眉标 / 正文 | `proto:v4.css:54-57`、`popskin.css:32,62,96,116`、`world.css:461` | `xcx:components/proto-pop/**` 同值 | MATCH |
| 玩法眉标 城市 | `proto:gameskin.css:167` mono **.1em** | `xcx:pages/playkit/gk-frame.wxss:44` .12em（末世 / 城市共用） | DIFF → 本车道 PR 5 |
| 玩法题目 纸本字重 | WenKai 700 | Kaiti 400（`gk-looks.wxss:13`，注明楷体无合成粗体） | DIFF（有意，随 WenKai 一起解决） |
| 大读数（秒表） | `proto:gameskin.css:90` 800、tnum，字体随外观（星尘 / 纸本 / 圣诞 = `--ui`，末世 / 城市 = mono，`games.css:173`） | `xcx:pages/playkit/components/playkit-stopwatch/index.wxss:49,137` 回退 `--cy-font-numeric`（等宽） | DIFF → 本车道 PR 5 |
| 等宽数字 tnum | 约 40 处 | 玩法、背包、`.lk-num`（`look-tokens.wxss:58`） | MATCH（抽查） |
| `text-wrap: balance / pretty` | 12 处：`.gk__t`(`games.css:4`)、`.sh h2`(`v4.css:57`)、`.chh__t`(`world.css:193`)、`.brief__t`(`:94`)、`.gate__t`(`v4.css:270`)… | 无 | **MISSING** → 本车道 PR 5（不支持的内核忽略该属性） |
| 标点悬挂 / `text-spacing-trim` / `text-autospace` | 未用 | 未用 | MATCH |

## 4. 图标

原型字形集 `proto:core.js:29-39`（back / bag / more / close / fold / map / pin / chev / chevl，24 视框；描边 2.2 = back、close、fold、chev，1.9 = bag、pin，1.8 = map），音频两枚 `proto:walk.js:9-10`。

| 项 | 原型 | 小程序 | 判定 |
|---|---|---|---|
| 返回钮 `.cb` | 42px 玻璃圆、字形 20px、2.2、按下 `scale(.92)`（`proto:world.css:624-633`） | `xcx:pages/play/cy-back.wxss:3-12` 同 | MATCH |
| 背包 + 角标 | `proto:core.js:31`，1.9，20px；角标 17px 800 10px | `xcx:pages/play/play-topbar.wxss:25`、`theme-backpack.wxss:112` | MATCH；角标数字在 WXML 用 `.length` 拼（`xcx:pages/play/index.wxml` 顶栏）→ 违反项目规则，见 §5 |
| 更多 ⋯ | `proto:core.js:32` 实心三点，20px（=38.5rpx） | `cy-icon more` **size 30**（`xcx:pages/play/index.wxml:225,703`） | DIFF → 本车道 PR 6 |
| 顶栏圆钮按下 | `.cb:active{scale(.92)}`，不变暗 | `.fx-story__act` 用 `cy-pressed` = `scale(.97)` + `opacity:.92`（`xcx:style/components.wxss:249`） | DIFF → 本车道 PR 6 |
| 雷达收起钮 | `proto:world.css:645-646` 28px 墨底，fold 字形 16px（31rpx）、2.2 | `cy-icon back` size 24 旋 90°、描边 2（`xcx:pages/play/index.wxml:198`、`play-topbar.wxss:20`） | DIFF → 归 NAV（顶栏雷达） |
| 弹层关闭 ✕ | `.sh__x .ic` 14px、2.2；`.pop__x .ic` 16px | 27rpx / 31rpx，描边 2 | MATCH（描边 2 vs 2.2 微差，归 POP） |
| 顶栏案件册 / 提示 / 章节配乐钮 | 小程序版原型顶栏只有背包、角色、更多 | 另有 `draft` / `info` / `play` 钮（`index.wxml` 顶栏） | DIFF：多出的按钮是既有功能入口，去留 **needs approval** |
| 设置开关「开」色 | `#34C759`（`proto:games.css:724`），52×32、圆钮 26px、`translateX(20px)` | 100×62rpx、50rpx、38rpx 位移同；开色 `--cy-comp-switch-on` = `#0E9E73`（`xcx:style/tokens.wxss:518`） | DIFF → 本车道 PR 6 |
| 走路模式声音钮 | `proto:walk.js:83` 两枚 36px 圆形图标钮（喇叭 / 音符，关时加斜杠） | `xcx:pages/play/components/walk-mode/index.wxml:6` 一枚文字胶囊「旁白 · 开」，无音乐钮 | DIFF → 归 AUDIT-PLAY（走路模式） |
| 禁用态 | `.sbtn2[disabled]` .32（玩法内 .55，`proto:v4.css:70`、`games.css:835`） | 玩法 .55（`xcx:pages/playkit/gk-kit.wxss:130`）；`.pp__go.is-off` .4（`xcx:components/proto-pop/index.wxss:34`） | 玩法 MATCH；弹层 .4 vs .32 → 归 POP |

## 5. 状态（按下 / 禁用 / 加载 / 空 / 错 / 离线 / 重试 / toast）

| 项 | 原型 | 小程序 | 判定 |
|---|---|---|---|
| 主按钮 `.b` 按下 | `scale(.96)` .12s，不变暗（`proto:world.css:606-607`） | 开场页覆盖为 .96 / 不变暗（`xcx:pages/play/index.wxss:2480`）；其他处 `cy-pressed` .97 + .92 | 开场 MATCH；其余归 MOTION-POP（弹簧三档） |
| 通关按钮 | `.fin__acts button` 无按下态（`proto:world.css:588-589`） | `cf-pressed{opacity:.8}`（`xcx:pages/playkit/components/chapter-flip/index.wxss:29`） | DIFF → 归 AUDIT-GAMES / finale |
| 故事站点卡 `.nx` | `scale(.985)` .2s | `.98` 140ms（`xcx:pages/play/index.wxss:2074-2075`） | DIFF → AUDIT-PLAY |
| 加载 / 骨架 / 离线 / 重试 | 原型无（只有拍照「审核中」、签图「生成中…」） | 骨架（`index.wxml:1666`）、遮罩（`:11`）、「网络状态暂未刷新 · 点击重试」（`:152-155`）、玩法网络错重试（`:1356-1359`）、「重新同步」（`:1840`） | N/A（小程序独有，保留；不改后端文案） |
| 空状态 | 原型无 | `cy-empty`「暂无协作记录」，条件用 `.length`（`index.wxml:1880`） | 规则违例：WXML 里 `.length`。`pages/play/*.wxml` 共约 77 处（`index.wxml` 49 处）→ 跟进项（逐处预算数），本车道不在此波全改 |
| toast 排队 | 每次新建一个元素，**叠放**，各自计时（`proto:core.js:70`） | 单实例，新的**替换**旧的并重计时（`xcx:components/cy/toast/index.js:41-60`） | DIFF：原型叠放会重叠成一团，小程序替换更清楚 → **needs approval**，暂不改 |
| toast 默认时长 | `2200ms`（`proto:core.js:70`） | `2000ms`（`xcx:components/cy/toast/index.js:11`） | DIFF → 本车道 PR 4 |
| toast 图标 | 永远纯文字 | success 带勾、error 带警示（`xcx:components/cy/toast/index.wxml:3`） | DIFF → 本车道 PR 4（带外观的游玩页里不出图标） |
| toast 进出 | 进 `fadeIn .25s`，出直接移除 | 进 220ms、出 150ms 淡 | DIFF（≤30ms，归 POP 的 toast 进场） |
| toast 位置 | `bottom:120px`（`proto:world.css:599`） | 游玩页 `lift`：安全区 + 340rpx（约 204px，`xcx:components/cy/toast/index.wxss:32`，业主决定 C-03） | DIFF → **needs approval**（C-03 是业主早先定的） |
| toast 样式 | rgba(20,20,22,.9) 白字 600 13px/1.5 圆角 18 | `xcx:pages/play/proto-rows.wxss:36` 同 | MATCH（POP 已做） |

## 6. 过场、返回、状态栏、安全区

| 项 | 原型 | 小程序 | 判定 |
|---|---|---|---|
| 屏与屏 | 新屏 `fade-in .6s`、旧屏 `fade-out .45s`（`proto:core.js:74-79`、`world.css:55-57`） | 外观过场 cover 560 + reveal 660ms，作者可选种类（`xcx:pages/play/components/look-transition/index.js:8-10`） | DIFF → 归 gates（路线飞入 / 门） |
| 门 → 章节 | 「开始阅读」门 .8s 淡出同时 openChapter（`proto:gates.js:12`） | `_withLookTransition` 先盖再开（`xcx:pages/play/index.js:5072`） | DIFF → gates |
| 故事 → 整屏玩法 | 透明 .45s、scale 1.04→1 .55s（`proto:games.js:65-67`） | `.st--fullin` 同值（`xcx:pages/playkit/components/play-stage/index.wxss:162`），但外面又套了一层外观过场（`index.js:6629`） | DIFF → AUDIT-GAMES |
| 章末 → 下一章 | 「本章走完 / 进入下一章」卡（`proto:core.js:338-347`） | 业主 11-24 改为点继续 | DIFF（业主决定）→ AUDIT-PLAY |
| 通关 | 文案「生成分享卡 · 发朋友圈」「再走一条线」 | `xcx:pages/playkit/components/chapter-flip/index.wxml:141-142` 同 | MATCH |
| 故事页返回钮 | 弹 leaveConfirm：暂停 / 回到主题列表？/ 进度会保存在这一站，回来时从这里继续。/ 留在故事里 · 回到主题（`proto:core.js:181,215`） | 同文案同按钮（`xcx:pages/play/utils/play-look.js:311-317`） | MATCH |
| **故事页返回手势 / 安卓返回键** | 原型唯一出口是上面那句确认 | 只有英雄卡 / 站点故事 / 店主 / 弹层 / 玩法挂了 `cy-back-guard`（`xcx:pages/play/index.wxml:808,979,1040,1750,1752`），`chapterFull` 没挂：侧滑直接离开，不问 | **MISSING** → 本车道 PR 7 |
| 开场 / 玩法返回 | 开场直接回、玩法「退出这个玩法」直接关 | 同（`index.js:5121,8757`） | MATCH |
| 状态栏颜色 | PAL_LIGHT（`proto:palettes.js:1`） | `xcx:pages/play/utils/look-colors.js:41-51` + `play-look.js:356-366`，20 组外观 × 配色核过 | MATCH |
| 顶栏 / 安全区 | `.tophd` top 52、`.cb` 42px | `xcx:pages/play/cy-back.wxss` 按胶囊位置 | MATCH |

## 7. 设置（是否当场生效）

| 设置 | 原型 | 小程序 | 判定 |
|---|---|---|---|
| 动态效果 | `proto:stop.js:157` `#ph.reduced`，当场；`intro.js:82` RM 也认它 | `toggleReducedMotion`（`xcx:pages/play/index.js:8422`）当场 + 本机存 | MATCH；但触感没全跟上（§2 裸调）→ PR 3 |
| 大字号 | 同上 `#ph.big` 当场、压过外观 | 见 §3：原型模式下不生效，首帧不读 | **DIFF** → PR 1 |
| 角色语音 / 旁白 | 当场 | 当场 | MATCH |
| 背景音乐 | 当场；起停有淡入淡出 | 当场；无淡入淡出 | DIFF → PR 2 |
| 设置卡文案 | 「动态效果 · 章节开场与背景动画」「大字号 · 阅读文字放大一档」「角色语音 · X 开口说话」「背景音乐 · 主题配乐」（`proto:stop.js:157`） | `xcx:pages/play/components/tools-sheet/index.js:30-37` 同 | MATCH |
| 外观切换 | 原型面板（开发用） | 由主题 look_json 决定，玩家端不切 | N/A |
| 指南针 / 雷达模式 | 每局重置（`proto:core.js:123`） | 本机记住（`xcx:pages/play/play-topbar.js:8`） | DIFF（小程序记住更顺手）→ needs approval，不改 |

## 8. 首次提示、权限、分享卡、相册

| 项 | 原型 | 小程序 | 判定 |
|---|---|---|---|
| 首次引导 / 教练标 | 无（`hints.js` 是付费提示梯，`intro.js` 是正文显形） | 无 | MATCH（新增需批准） |
| 定位用途说明 | 交接页「小程序会调用微信的位置能力，交给你手机上的地图 App 做步行导航。走到后回到城印，下滑抵达。」（`proto:platform.js:113`） | `app.json` `permission.scope.userLocation.desc`「用于确定首页城市、到点打卡判定与漫游足迹记录」；拒绝后「打开定位 / 点右上角「···」→「设置」→「位置信息」…/ 去设置 · 扫站点码」（`xcx:pages/play/utils/play-location-once.js:43-48`） | DIFF（原型是演示交接页，小程序走微信原生授权 + 拒绝引导）→ 保留，交接页属新界面 needs approval |
| 打开地图 App | toast「将打开地图 App：X」+ 震 10（`proto:core.js:244`） | 直接 `wx.openLocation`（toast 会被系统地图盖住）（`xcx:pages/play/components/map-popup/index.js:85-93`） | MATCH（等效） |
| 分享卡 | 「生成分享卡 · 发朋友圈」，不剧透卡：封面 + 主题名 + 我点亮了 N 处 · 城市（`proto:platform.js:184-187`） | `xcx:pages/playkit/components/chapter-flip/index.wxml:141` 同按钮文案；画卡 `paintFinishCard` | MATCH（版式归 finale） |
| 存相册 | 演示 toast「长按图片即可保存」 | `wx.saveImageToPhotosAlbum`；拒绝 →「需要相册权限 / 保存足迹卡要用到相册，请在设置里打开「保存到相册」，回来会自动保存。/ 去设置 · 先不存」，回来自动重存（`xcx:pages/play/index.js:10428-10445`） | N/A（小程序真实实现，保留） |

## 业主决定（2026-12-09，lead 转达：「照原型，去掉多出来的钮」）

清单里原先标「needs approval / 保留 / 无害 / 有意」的，一律改照原型。例外只有三类：服务端判定（到站半径）、后端文案不改写、微信要求的授权说明文字。

| 项 | 决定 | 落在 |
|---|---|---|
| toast 叠放 vs 替换 | 照原型叠放：每条一块、各自计时，底 120px，纯文字，2200ms，.25s 淡入 | PR 4（`stack` 属性；可撤销提示条仍走单条） |
| toast 高度 C-03 | 照原型底 120px（叠放的每条） | PR 4 |
| 指南针 / 雷达模式 | 每局从罗盘开始，不记本机 | PR 8 |
| 设置开关开色 | #34C759 | PR 6 |
| 顶栏圆钮按下 | `.cb:active` scale(.92)，不变暗 | PR 6 |
| 旁白压低底乐 | .55 → .3 的比例（×0.545），0.4s 斜坡 | PR 2 |
| 底乐淡入淡出 | 2.5s / 0.8s | PR 2 |
| 触感强度 | 照原型（ms 越长越重：≤12 light、13–30 medium、>30 heavy） | PR 3 |
| 屏间淡入淡出 .6 / .45s | 照原型 | 归 gates（外观过场、门、飞越），本车道不动，已在「交给其他车道」 |
| 顶栏多出的 线索册 / 提示 / 案件册 / 旁白 | 去掉。线索册、案件册 → 更多「本局线索 · 你已经知道的」（原型 stop.js cluesList）；提示 → 更多「提示」（同条件，玩法卡里另有提示入口）；旁白 → 更多「旁白」开关 | PR 8 |
| 纸本网络字体 CY WenKai | 照原型：纸本外观 `wx.loadFontFace` 载 CyWenKai，排在 "Kaiti SC" 前；字体文件放 `assets/xfer-20261208/audit-system/` + OSS 清单，待业主上传（上传前回落系统楷体） | PR 9 |
| 定位交接页 | 原型是演示页；小程序走微信原生授权 + 拒绝后引导（微信要求的授权文字属例外） | 不改 |
| 大字号是否记住 | 原型不记；小程序本来就记（早于本车道），PR 1 只修「不生效」 | 仍开（如要照原型不记，删 reading-big 的写入即可） |
| WXML `.length` 约 77 处 | 非原型对齐项，项目规则跟进 | 仍开 |

## 本车道修复（每个一个小 PR，自 origin/master 切，各带单测）

| PR | 分支 | 内容 | 单测 |
|---|---|---|---|
| 1 (#181) | proto/audit-system-1208-1 | 大字号：首帧读 `play.readingBig`；`.play--read-big` 正文 37.5rpx 并压过各外观正文规则 | `tests/unit/audit-system-reading-big.test.js` |
| 2 (#182) | proto/audit-system-1208-2 | 主题 / 站点底乐 2.5s 淡入、0.8s 淡出；旁白压低 ×0.545、0.4s 斜坡 | `tests/unit/audit-system-bgm-fade.test.js` |
| 3 (#185) | proto/audit-system-1208-3 | 游玩流里裸调的 `wx.vibrateShort` 改走 `motion.haptic()`（减弱动态下不震） | `tests/unit/audit-system-haptic-gate.test.js` |
| 4 (#190) | proto/audit-system-1208-4 | 游玩页 toast 默认 2200ms、不出图标、叠放、底 120px | `tests/unit/audit-system-toast.test.js` |
| 5 (#193) | proto/audit-system-1208-5 | 排版：城市眉标 .1em、秒表数字随外观、标题 `text-wrap: balance` | `tests/unit/audit-system-type.test.js` |
| 6 (→ #198) | proto/audit-system-1208-6 | 图标：⋯ 38rpx、顶栏圆钮按下 .92 不变暗、设置开关开色 #34C759 | `tests/unit/audit-system-icons.test.js` |
| 7 (#192) | proto/audit-system-1208-7 | 故事页返回手势 / 安卓返回键走「回到主题列表？」确认 | `tests/unit/audit-system-back-guard.test.js` |
| 6+8 (#198) | proto/audit-system-1208-8（含 PR 6 的提交） | 顶栏去掉 线索册 / 提示 / 案件册 / 旁白，功能挪进更多；指南针每局从罗盘开始 | `tests/unit/audit-system-topbar.test.js` |

| 9 (#200) | proto/audit-system-1208-9 | 纸本外观载原型文楷 CyWenKai（OSS 待上传） | `tests/unit/audit-system-paper-font.test.js` |

CI：各 PR 的 `Mini program static gates / static checks` 红在 `lint:danger-confirm:selftest`，master（ec527431、76d7a80f）同样红——#166 把 `team-event-command.js` 复制进 `subpackageRoam/shared/` 后两条取消接口未登记危险动作，与本车道无关。`A3 全部包合计` 每个 PR 单独都在棘轮内；几个 PR 一起合会超出几 KB，按 brief 由 lead 合并时重设基线。

## 交给其他车道

- **gates**：路线飞越到终点缺 `[10,50,10,50,30]` 触感；飞越每站轻震裸调 `wx.vibrateShort`（减弱动态照震，`route-fly/index.js:145`）；纸本章节印触感；屏间淡入淡出 .6/.45s vs 外观过场；门→章节同时淡入；开场标题字体回退（末世衬线）。
- **AUDIT-GAMES**：`judge-haptic.js` 与 `gk-result.js` 两份判定触感去重合一；整屏玩法外层多套一次外观过场（`index.js:6629`）；通关按钮按下不应变暗；盖章触感。
- **AUDIT-PLAY**：故事站点卡按下 .985/.2s；走路模式两枚图标钮（旁白 / 音乐）；章末卡（业主决定）。
- **POP / MOTION-POP**：弹层关闭 ✕ 描边 2.2；`.pp__go.is-off` .32；toast 进场 250ms；岛展开 / 收起触感 8/6。
- **NAV**：雷达收起钮 fold 字形 31rpx / 2.2。

## Needs approval（不做）

- 纸本网络字体 CY WenKai（新外部字体资源 + OSS 上传）。
- toast 叠放（原型）vs 替换（小程序）；toast 高度（C-03）。
- 顶栏多出的案件册 / 提示 / 章节配乐钮去留。
- 指南针模式是否记住；定位交接页（新界面）。
- WXML `.length` 约 77 处逐个预算的清理波次。
