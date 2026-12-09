# proto-1208 · 车道 theme —— 通用主题外观配置(编辑器)+ 服务端规则

分支 `proto/theme-1208`(从 master `e483e8fc` 起,先合入唯一碰到本车道文件的 Cursor PR #94「末世红档叫雨」)。

原型没有"编辑器"页面;本车道对照的原型是 `core.js showGallery()`(组件库:"同一套组件,4 种外观 × 5 种配色。新主题只要选外观、配色和一个角色")、`data.js EXTRA`(五个官方主题的领路角色)、`palettes.js / weather.js`(配色即天气 / 时段),以及五个官方主题的 look_json(`sql/draft_20261207_theme_fixes.sql` D 段)。截图在 `docs/handoff/proto-parity-1208/theme/`(390×844,原型 mp.html)。

## 状态对照表

| 状态 | 原型截图 | 原差异 | 修复提交 | 仍未完成(原因) |
|---|---|---|---|---|
| 服务端:作者提交 palette XMAS | — | 任何作者直调接口都能把主题存成圣诞 | 2f0beb32 `ThemeLook.normalizeForCreator`,建题 / 编辑两处接线;库里已是圣诞的官方主题可原样保存 | Java 测试未在本机跑(仓库规则:Java 构建 / 测试只在 VPS / GitHub runner),交 CI |
| 服务端:每章天气 / 时段 | — | `times` 只收末世;没有每章天气 | 2f0beb32 `times` 放开所有风格,新增 `weathers`,上限 4096 | 同上 |
| 章节开场(gate)单选 | gallery-*.jpg | 只存不画:章节门只看风格 | 29df5349 `gates.variantFor` 读 `look.gate` | — |
| 弹窗(pop)单选 | gallery-*.jpg(问题 · 底部弹窗) | 只存不画 | 29df5349 `deckle.lookKind` 先认 `look-pop--` | 原型居中弹窗 `proto-pop/index` 游玩页尚未接入(别的车道),它也已认 pop / press |
| 背包(bag)单选 | — | 只存不画;且会被弹窗款式带偏 | 29df5349 proto-bag 认 `look-bag--`,交给 proto-sheet 的类里去掉弹窗款式 | — |
| 答对记号(answer)单选 | gallery-*.jpg(选中项) | 只存不画 | 29df5349 `flow.wxss .play.look-answer--*`(与风格默认同值,写在其后) | — |
| 按压(press)轻按 | — | 只存不画 | 29df5349 根节点 `data-press-rm="{{reducedMotion \|\| lookPlain}}"`,proto-pop / proto-sheet 同理 | — |
| 开场云层(intro)关 | — | 只存不画 | 29df5349 route-fly `no-clouds` | — |
| 陪伴角色(companion) | gallery-*.jpg(右下角色) | 只认五个官方主题 id,玩家自建主题永远没有 | 29df5349 `companionOf(topicId, server, look)`:按 `look.companion`,名字 / 开场白取 `look.story.guide / open`;NONE 关掉 | 静帧图仍是五种 kind 的 OSS 图(已有) |
| 天气 / 时段(主题级 + 每章) | gallery-survival.jpg / brief-cat.jpg | 天气只存不画;时段只有末世 | 29df5349 `theme-look.chapterLook`;`.look-tint` 层画天光与雾;wfx 按本章天气撒雨 / 雪 / 雷暴(夜城也落);末世按本章天气换天色;8e871ecd 选择器按风格写(单色门禁) | 晴 = 不撒粒子(星尘晴天仍是星) |
| 编辑器:一键预设 | gallery-*.jpg | 只有 ~20 行平铺 | b70df8a1 9 套:一猫三主 / 迟到情书 / 七封信 / 爷爷的画 / 旧物罢工(与 SQL 种子同值 + 原型领路角色)+ 星夜 / 宣纸 / 雪原 / 黄昏城;套上整组换,作者的每章天气 / 时段、故事读数、底图保留 | 预设色卡是风格 × 配色底色 + 字体"文",未做缩略实景 |
| 编辑器:高级分组 | — | 平铺 | b70df8a1 画面 / 文字 / 弹窗与组件 / 天气与时段 / 开场与动效 / 陪伴,覆盖目录里每一项(含转场、底图、每章天气 / 时段、陪伴名字与开场白) | "转场"重新给作者可选(旧决定为"跟随风格,作者不选",本简报要求同一套工具);如需撤回删 motion 组一行 |
| 编辑器:预览 | gallery-*.jpg | 只有示例正文 + 一行选项 | b70df8a1 按组件库问题卡:玩家页 `.lk-card` / `.lk-btn`(look-tokens 逐字副本,`apply-shared`)、同值答对记号、同一份 `press.wxs` 弹簧、第一章天光;点"确认"弹真的游玩页底部卡 `proto-sheet` | 章节门(chapter-flip 在 play 分包)无法在发布分包里挂,预览里没有章节门;罗盘 / 2/8 药丸 / 角色没进预览 |

## DevTools 看哪里

- 发布页 `pages/publish/fabu/index` → 主题详情 → 画面风格:预览(问题卡 + 确认弹底部卡)、预设横滑、风格、主题配色、"高级"展开六组。
- 游玩页 `pages/play/index`:给任一非官方主题的 look_json 设 `{"style":"CYBER","gate":"PAPER","pop":"SURVIVAL","bag":"STARDUST","answer":"PAPER","press":"PLAIN","intro":"OFF","companion":"CAT","story":{"guide":"阿青"},"weathers":["RAIN","SNOW"],"times":["DUSK","NIGHT"]}` 走一遍:第一章雨 + 日落天光、第二章雪 + 夜晚;章节门是纸页;工具底卡是雾面玻璃;背包是星尘;答对是印章;按下不弹;开场不穿云;顶栏有猫"阿青"。

## 共享文件改动(非本车道文件,均为最小改动)

- `pages/play/index.js`:3 行内改(章节门 look 带 `gate`;两处 `companionOf(..., that._look)`;非 World 外观也调 `_fallWx`),行号不变。
- `pages/play/index.wxml`:第 1 行 `data-press-rm` 加 `|| lookPlain`;阅读面加 `<view class="look-tint">`;route-fly 传 `no-clouds`。
- `pages/play/index.wxss`:时段天光改到 `.look-tint` 层 + 雾;雨丝样式去掉"只限末世"。
- `pages/play/flow.wxss`:4 行 `look-answer--*`。
- `pages/play/utils/{play-look,play-fly,play-companion,proto-world}.js`、`pages/play/components/{chapter-flip/gates.js,route-fly/*}`、`pages/playkit/components/proto-bag/*`、`components/proto-pop/{deckle.js,index.*,sheet/index.*}`。

## 测试

- 新增 `tests/unit/theme-look-universal-1208.test.js`(每个选项对玩家自建主题走到游玩页消费处)、`tests/unit/theme-look-editor-presets-1208.test.js`(预设 / 高级 / 预览)。
- 改旧测试(每处一行原因):`theme-look.test.js`(纸本收 times、天光层、编辑器新结构)、`home-look-xfer-20261207.test.js`(分组)、`xfer-pop-20261207.test.js`(lookPlain)、`xfer-games2-20261207.test.js`(companionOf 第三参)、`l-icons-20261111.test.js`(gate)。
- Java:`ThemeLookTest` 加每章天气 / 时段与圣诞规则;新 `ThemeLookCreatorWiringTest`。本机未运行(仓库规则),交 CI。
- 结果见 PR 正文。

## 包体积(estimate 相对合入 #94 后的 master)

MAIN +0.4KB(proto-pop 三个已上架文件小改)· pages/play +2.9KB · pages/playkit +0.4KB · pages/publishkit +2.5KB · pages/publish +5.3KB(预算 +60KB)。没有新图片(`docs/handoff/xfer-20261208-oss-manifest-theme.json` 为空清单)。

## 仍未完成

1. 预览里没有章节门(chapter-flip 在 play 分包,发布分包不能引用);可以后续把 gates 的静帧导出成小图放进预览。
2. 原型游玩态截图只拿到一猫三主出发前一张:headless Chromium 进入其余主题时浏览器崩溃(地图 WebGL),组件库四张是本车道的主参考。
3. 发布页编辑器无法在本机 DevTools 像素比对,等 lead 校。
