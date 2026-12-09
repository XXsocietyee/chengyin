# kitsA · 问答 / 推理 / 互动 21 个玩法对齐原型(proto/kitsA-1208,第 2 轮)

**完成度:21 / 21 个玩法都逐状态核对并修过一遍**(另加原型后来并进这三组的指认、盲品、对照、命名 4 个,共 25 个原型 key、23 个组件)。「核对过」不等于「零差异」:每个玩法剩下的差异都写在各行最后一列,需要主理人拍板的集中在文末。

**没有在微信开发者工具里看过。** 本车道跑在云端:结论来自原型 `prototype/web/mp.html`(390×844 无头 Chromium,导出 DOM 与计算样式,px→rpx ×750/390)与小程序 WXML / WXSS / JS 的逐值比对,加单测。像素差(目标 ≤5%)需主车道实测。

参考截图:`docs/handoff/proto-parity-1208/kitsA/<原型 key>-<状态>.jpg`(80 张,均 ≤150KB;g0 初始、sel 选中、bad 判错、ok 判对瞬间、won 判对 750ms 后收起)。没截到的状态(sort 全部、classify 判错 / 判对、compare 判错 / 判对、accusation 结局、blindTaste 作答)按源码 + 计算样式核对,表里写「—」。

## 第 2 轮新增(ROUND2-kits.md)

| 项 | 原型 | 之前 | 现在 | 仍未完成(原因) |
|---|---|---|---|---|
| 台面归属 | — | 第 1 轮把抖点波、文字色散、绿闪、`.gk-inl` 写进了 `play-stage/**` | **全部撤回**:`play-stage` 三个文件与 master 逐字相同;`gk-frame.wxss` 只多一行末世卡后磨砂。波由 kitsB 的台面画,本车道只经 `stage.ring(false)` / `stage.nudge()` 报一声 | 文字色散(`dchroma`)和台面卡的判对绿闪(`gkFlash`)随撤回丢了:都要挂在台面根上,请 kitsB / 主车道决定要不要加 |
| 判对触感 | games.js:74 `[15,40,25]` 一次 | gk-result 一下 medium + 各玩法自己的若干下 + 台面 + 页面 | `gk-result.js` `hapticOk`:轻一下、55ms 后中一下;同一玩法实例 400ms 内只一组。问答 / 推理 / 互动 19 个玩法里其余 `motion.haptic` 全部去掉(原型这些玩法只在判对 / 判错时震) | 还会多震的两处不在本车道:台面 `win()` / `fail()` 里的一下(kitsB 负责去掉);`pages/play/index.js:8142` 到站「双震」(M8),玩法完成后点继续时会再来两下 —— 该文件不归本车道,跨分包也没法引用 gk-result,**未动** |
| 判错触感 | games.js:77 `60` 一次 | heavy + 冷却条再补一下 light | `hapticBad` 一下 heavy;`mistake-cooldown.js` 不再震 | — |
| 减弱动态 | 不震 | — | 两种都走 `motion.haptic({ reducedMotion })`,开了就不震 | — |
| 互动组内嵌卡面 | `.gk--inline` × data-look | 靠台面根上的 `.gk-inl` | 外观类只给变量 `--gki-*`(gk-looks.wxss),玩法自己内嵌时在 `.gk` 上挂 `.gk--inl` 才读(`utils/gk-inline.js`,10 个玩法 + 分类 / 盲品 / 指认 / 对照 / 命名) | — |
| 答对记号单项皮肤 | 编辑器「答对记号」流星 / 印章 / 雨滴 / 电线 | `look-answer--*` 类发出来但没人读,记号只跟外观 | `utils/gk-answer.js` 读页面 `lookClass` 里的 `look-answer--*`,在选项组上挂 `gk-ans--*`;`gk-kit.wxss` 按它整组换掉选项记号变量。接了有选项记号的三个:问答、分支、预测 | 没单独选时不挂类、照旧跟外观。只按 look_json,不认主题 id。真机效果未看 |
| 收起后的角标 | 收起的卡不显示右上角标 | 一直显示 | `gk-kit.wxss` `.gk--won` 不再排除 `.gk__ic` | 这条共用规则也作用于 kitsB 用同一收起的玩法 |

## 问答(qaPick / qaText / music / hangman / branch + musiccorner、blindTaste)

| 玩法 · 状态 | 原型截图(kitsA/) | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| qaPick · 初始 | qaPick-g0.jpg | 题目 44rpx(原型 22px = 42rpx);选项字 32rpx(原型 16px = 31rpx) | `playkit-qa/index.wxss` | 选项依次入场(`optIn` .5s、错 50ms)没搬:要新关键帧,且与 2026-11-21「首屏立刻可读」规则冲突 |
| qaPick · 选中 | qaPick-sel.jpg | 选项过渡缺 `box-shadow .25s`;圆圈细环变粗环没有 `.2s` 过渡 | `playkit-qa/index.wxss`(减弱动态下关掉) | 圆圈过冲弹一下(`pop2` .35s)没搬:要新关键帧 |
| qaPick · 判错 | qaPick-bad.jpg | 错的那行丢了行顶高光;反馈句缺 `.gres__t` 的边距(2/8/6px),卡矮 8px;入场是 .26s / 16rpx,原型 `gkIn` 是 .4s / 12px + 6px 模糊;安静句 32rpx(原型 15.5px) | `index.wxss` `index.wxml`:沿用已有 `qa-fb` 关键帧改成 `gkIn` 的值(没加新关键帧),句子包进 `.qa__fb-t` | — |
| qaPick · 判对 | qaPick-ok.jpg | 无(`--gk-yes` 底、彩虹细边、圆圈位 22px 记号、600 字重) | — | 原型把「继续」放在卡里;内嵌时小程序藏掉自己的按钮,由故事流画继续(`pages/play`,不是本车道) |
| qaPick · 收起 | qaPick-won.jpg | 两行截断加在整个反馈块上(会把 56px 记号也算进去);句子 28rpx(原型 15px) | 截断挪到 `.qa__fb-t`,字号 `--gk-fs-opt` | 绿闪与高度滑动归台面 / gk-result |
| qaText · 初始 | qaText-g0.jpg | 输入为空时「提交」变淡 .55;原型按钮一直是亮的(空点无反应)。输入字 32rpx 对 16px | `index.wxml`:空输入不再挂变淡类(`aria-disabled` 与点击保护不变) | — |
| qaText · 判错 | qaText-bad.jpg | 输入框多了红色内描边(原型输入框不变);句子缺边距 | `index.wxss` | 判错后聚焦并全选保留(现有行为,原型没有) |
| qaText · 判对 / 收起 | qaText-ok.jpg qaText-won.jpg | 收起后记号丢了 4px 上边距 | 去掉那条 `margin-top:0` | 同 qaPick 的「继续」 |
| music · 初始 | music-g0.jpg | 播放器里曲名没有 1.3 行高和单行省略;副标缺 500 字重;时间行用了等宽字体(原型 UI 字体 + tabular-nums、12px) | `index.wxss` | 纸本外观的播放器变体(6px 圆角、墨色 5%)没搬:要在 `gk-looks.wxss` 加外观变量 |
| music · 播放中 | — | 已播的条用了 `--cy-color-play-accent`(原型 `--acc`);播放头是最后一根亮条(原型是它后面那根) | 条用 `--gk-hi`;播放头 = `index === litBars` | — |
| hangman · 初始 | hangman-g0.jpg | 每行 7 个 46px 键在 294px 卡里放不下会溢出,原型是一条居中换行的流;格字 56rpx(29px)对 26px;题目 44rpx 且没有 30px 右让位;提交钮上距 20px 对 18px | `playkit-hangman/index.wxss`:字池换行(`.lp__row { display: contents }`)、字号、间距 | 交互因约束不同:原型点一个键判一个;这里放好字再「提交」给服务端判,所以保留「清空」「提交」。「怎么填」一行(CG-01-P2-5)保留 |
| hangman · 判错 | hangman-bad.jpg | ✗ 和句子夹在字池与「清空」之间、没有 16px 上距、不淡出、把按钮顶下去 | `index.wxml`:卡底一块 `.hm__res--bad`(内嵌时提交钮进卡);`index.js`:2.2s 淡、2.7s 撤 | 句子是服务端回话或「还不对，再看看题面」,不是「第 N 格不是「X」」(没有逐格判) |
| hangman · 判对 / 收起 | hangman-ok.jpg hangman-won.jpg | 解开的格带着旧「绿色逐格」规则的 70ms 延迟;句子字号不对 | `index.wxss` | 解开时字池立刻消失(原型多留 750ms);卡里没有「继续」(同 qa) |
| branch · 初始 / 选中 | branch-g0.jpg branch-sel.jpg | 正文和选项字 28rpx(14.5px)对 15px;选项过渡缺 `box-shadow .25s`、圆圈缺 `.2s` | `playkit-branch/index.wxss` | 弹层外框(液态玻璃、30px 圆角、背后模糊)由台面画,未比对 |
| branch · 结尾 | branch-end.jpg | 原型在卡里显示标题 + 正文 +「就这样」;这里结尾走 `stage.win(body, {neutral:true})`,判定块显示正文 +「继续」 | — | **未改**:继续的通路是台面 `verdicttap` → `closePlayKit`,不敢盲改 |
| musiccorner · 初始 | musiccorner-g0.jpg | 波形 17 根(原型 46);提示句是页面传的「坐下来，听完这一首」(原型固定「按下播放就可以继续；音乐会一直陪你走到下一站。」);内嵌卡没有逐外观材质;题目 44rpx、时间行等宽、按钮 28rpx 对 14px | `playkit-musiccorner/index.js` `body.wxml` `index.wxss`:46 根、从宿主页取外观类、卡读 `--gki-*` | `hint` 属性还声明着但不再显示;`pages/play/utils/playkit-view.js:788` 仍传旧句(不是本车道文件)。「到点」胶囊保留 |
| musiccorner · 播放中 | — | 播放头是最后一根亮条 | `body.wxml` | 点波形跳播没搬:分发器没给这个玩法绑 seek 事件 |
| blindTaste · 初始 / 第 1 步 | blindTaste-g0.jpg blindTaste-stage1.jpg | 在故事里没有卡:台面式眉标、没有角标、按钮在外面;若干字号差 .5–1px;按钮上距 20px 对 18px | `playkit-blindtaste/index.wxml` + 新 `btns.wxml` + `index.wxss` + `index.js`(接 `gkInline`):内嵌时根是一张卡 | 卡由玩法自己画(台面 `CARD_TYPES` 里没有盲品) |
| blindTaste · 闭眼 | — | 眼睑 #000(原型 #0A0A0A);呼吸圈白 18%→35%(原型灰 45%→85%);倒数 56rpx 等宽(原型 44px 斜体);提示是灰(原型浅色 62%) | `index.wxss` | 内嵌时眼睑只盖住玩法区域,盖不到整屏:fixed 层被故事段落的 transform 困住 |
| blindTaste · 作答 / 判错 / 判对 | — | 选项按压变淡 .7(原型挤扁);冷却条是共用红字样式(原型红 14% 底、无边、墨字、3px 轨);字号 | `index.wxss` | 没有结果句和卡内「继续」/ 收起:玩法收不到反馈文案。`xpLabel` 一行保留 |

## 推理(sort / match / classify / barter + accusation、compare、diyname)

| 玩法 · 状态 | 原型截图(kitsA/) | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| sort · 初始 | —(未截;源码 + 计算样式) | 内嵌卡在原型间距上又叠了 24rpx 列距和 48rpx 按钮上距;行带了只有选项才有的星尘行顶高光;第一条 ↑ / 最后一条 ↓ 被置灰;末世 / 城市序号不是等宽 | `playkit-sort/index.wxss` | 字号留在 `--cy-type-*`(差 ≤1px);末世序号字距 .12em 没搬(要外观变量);每次换位的行重入场(`gkIn .3s`)没搬 |
| sort · 判错 | — | 结果是「记号 + 31rpx + 文字」放在按钮上方;原型是按钮下方一块 `.gres`(上 16px、记号 4/10px、文字 2/8/6px) | `index.wxml` `index.wxss`:新 `.so__res` 块 | 文案仍是「还没排对，挪一挪再交」:服务端不回错在哪一条 |
| sort · 判对 / 收起 | — | 不收起;行变绿、箭头和按钮立刻消失。原型行不变,750ms 后收成眉标 +「排序全对」+ 结果 | `index.js` `won` + 750ms;`index.wxml` `.so__won-a` | 卡内没有「继续」(故事流自己有);绿闪和高度滑动归台面 |
| match · 初始 / 选中 / 已连 | match-g0.jpg match-link.jpg | 块圆角跟 `--gk-tr`,原型固定 14px(纸本 3px);白配色 / 纸本没有块边;同样的内嵌间距;没连完时按钮置灰(原型一直亮) | `playkit-match/index.wxss` `index.wxml` | 纸本 / 白配色下原型的外观阴影盖掉了已连的环(特异性副作用),这里保留环可见 |
| match · 没连完就确认 | — | 缺这个状态。原型显示 ✗ +「还有没连上的」,不提交 | `index.js` `onSubmit`:本地 `verdict:'inc'`,2.2s 淡,不发请求 | 原型此处还有红波和 60ms 震动,**未加**(本轮触感调用冻结在 gk-result) |
| match · 判错 / 判对 / 收起 | — | 同 sort 的结果块位置;不收起 | `.ma__res`、`won`、`.ma__won-a`「连线全对」 | 判错文案泛泛(服务端不给条数);卡内没有「继续」 |
| classify · 初始 / 放了一张 | classify-g0.jpg classify-one.jpg | 多了「还有 N 条没分」一行和置灰的「分好了」;空箱高了 12rpx;箱圆角跟 `--gk-tr`(原型固定 16px,纸本 3px);内嵌间距;题目下缺 14px | `playkit-classify/index.wxml` `.wxss` `.js`(接 `gk-inline`) | **结构差异**:原型最后一放即判、错了重置;这里放完才出「分好了」并可取回。自动提交会因误触烧掉一次服务端次数 —— **请主理人定** |
| classify · 判错 / 判对 / 收起 | — | 结果块间距;不收起 | `.cf__res`、`won`、`.cf__won-a`「分类全对」 | 判错文案泛泛;卡内没有「继续」 |
| barter · 初始 / 换一次 | barter-g0.jpg barter-one.jpg | 目标是图标胶囊(原型一行灰字「目标：…」);没配图标的背包块显示首字圆;「还换不了」在第一行(原型挂在第二行右侧);次钮是「撤回上一步」(原型「重来」,一直亮);主钮「就这样换」一直显示 | `playkit-barter/index.wxml` `.js` `.wxss`:「目标：」行、「重来」清空整份计划、本地预演达成目标才出主钮 | 线上独有的留着(多目标、已用环、次数点、提交时服务端重放);块的 `pop2` 入场没搬 |
| barter · 判对 | — | 原型:卡内 ✓ +「换到了X」+ 收成「换到 X」;这里走 `stage.win('')` 的判定块 | — | **未改**:判定呈现在台面 / play-verdict 的通路上 |
| accusation · 初始 | accusation-g0.jpg | 内嵌没有卡框 / 眉标 / 角标(不在台面卡名单里);便签、嫌疑人卡、头像圈用了弹层色(卡里应是卡底色);图钉是世界强调色;内嵌间距和 48rpx 底栏上距(原型 14px);「再想想」在所有外观都带星尘高光;判定态标题消失 | `playkit-accusation/index.wxml` `.wxss`:自己画卡(`ac--card gk--inl`、眉标「指认」、角标) | 「上一位」箭头保留(原型靠左右滑回看;业主 2026-12-07 定的是两颗按钮、不接滑动)。台面若以后把指认加进 `CARD_TYPES` 会出现两层框,要去掉一层 |
| accusation · 确认 / 线索弹窗 | accusation-confirm.jpg | 主钮用了卡高亮色(弹窗在卡外,应是世界墨色底 + 世界底色字、600);「收起」用块色(原型中性灰 16%);文字色读 `--gk-*` 而非世界色 | `index.wxss` | 弹窗字号留在全站令牌(22px 标题 → 44rpx 等) |
| accusation · 判错 / 结案 / 失败 | — | 插图下距 44 → 42rpx;无图首字小了 7px。其余一致(112px 记号、30px/900、.5/.8/1.3s 依次升起) | `index.wxss` | **有意未搬**:原型结案约 1.85s 后把卡收成「结案 · 名字」,会盖掉作者写的结局段 —— **请主理人定** |
| compare · 初始 / 已标 | compare-g0.jpg compare-pick.jpg | 内嵌没有卡框 / 眉标 / 角标;块间 24rpx、按钮 48rpx;标签 / 时间 / 反馈字号各差 1rpx;锁定行还有按压反馈 | `playkit-compare/index.wxml` `.wxss`:自己画卡(「时间轴对照」) | 同指认的双框提醒 |
| compare · 判错 / 判对 / 收起 | — | 通过后不收起 | `index.js` `won` + 750ms;`.so__won-a`「时间轴对照 · 全标对了」 | 内嵌卡内没有「继续」 |
| diyname · 初始 / 选了备选 | diyname-g0.jpg diyname-sel.jpg | 卡是两半拼的 `--lk-card` 平涂,没有逐外观材质 | `playkit-diyname/body.wxml` `index.js` `index.wxss`:整张卡、读页面 `lookClass`、卡走 `.gk--inl` | 备选胶囊 88rpx(点按目标下限),原型 44px = 85rpx;「演示：…」一行是演示文案,未搬 |
| diyname · 已存 / 收起 | diyname-ok.jpg diyname-won.jpg | 结果行混用了收起前后的值;「继续」14px / 上距 18px(原型 15.5px / 12px) | `body.wxml` `index.wxss` | 结果入场(`gkIn`)和绿闪没搬 |

## 互动之一(estimate / pricePair / hidden / predict / random)

| 玩法 · 状态 | 原型截图(kitsA/) | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| estimate · 初始 | estimate-g0.jpg | 滑轨多了一段高亮「已填」;原型滑轨是纯 `--gk-tile`。滑块光晕用了 `--lk-a`,原型是 `--gk-hi` 28% | `playkit-estimate/index.wxml` `.wxss`:去掉 `.est__fill`,光晕改 `--gk-hi` .28 | 大数字 112rpx(58px)对原型 54px:没有 104rpx 档的字号令牌,`playkit-fidelity-contract` 钉着令牌 |
| estimate · 已提交(收起前 / 整屏) | — | 一锁定「就猜这个」就消失、滑杆变淡 .55;原型两样都不变,结果接在下面 | `index.wxml`:`.acts` 不再随 `locked` 撤(按钮失效 + `aria-disabled`);去掉 `.est__r--off` | 原型有 4 档结果(含「有点远。」),服务端只回 HIT / CLOSE / MISS |
| estimate · 收起 | estimate-won.jpg | 无 | — | 结果句 28rpx 对 15 / 15.5px(≤1px,令牌) |
| pricePair · 初始 | pricePair-g0.jpg | 图块多了 `--gk-tile` 底;按压用 `transform`,已标错的图块挤不动、松手没有回弹 | `playkit-pricepair/index.wxss`:去底,按压改独立 `scale` 属性 + `--liq-in/out` | 等服务端时图块变淡 .7(原型没有等待态),保留作为唯一的在途反馈 |
| pricePair · 判错 | pricePair-bad.jpg | 无(.3 透明 + .96、红叉 +「不是这一张」、2.2s 淡 / 2.7s 撤) | — | — |
| pricePair · 判对 / 收起 | pricePair-won.jpg | 圈色是成功令牌 #22C55E,原型 #34C759 | — | **未改**:2026-11-24 业主规则(`fixa-pass-green-fail-red-all-playkits`、`audit-f02b-verdict-colours`)把通过态钉在令牌上 |
| hidden · 初始 | hidden-g0.jpg | 等服务端时画面变淡 .92 | `playkit-hidden/index.wxss`:忙时只 `pointer-events:none` | 图按自身比例留边,原型是 `cover` 裁切;保留(点位是整图百分比,裁切可能把目标裁掉) |
| hidden · 点空 | — | 点空的圈从回执后 200ms 起淡出;原型点下 700ms 后直接撤 | `index.js`:`ringDropDelay()` 从点下起算 700ms,不淡 | 原型第三次点空给的提示行(「提示：在画面右半边」)没搬 —— 服务端不下发位置 |
| hidden · 找到 | hidden-ok.jpg | 白圈直接跳成绿;原型 `box-shadow .6s` 过渡 | `index.wxss`:`.hd__ring--ok` 加 `box-shadow .6s` | 绿用令牌(同 pricePair) |
| predict · 初始 | predict-g0.jpg | 选项没有依次入场(原型 `optIn`:上移 16px、.97、.5s、每条错 50ms);禁用主钮还带星尘光晕 | `playkit-predict/index.js` `.wxml` `.wxss`:两步切类 `pd--pre` → `pd--in`(不加关键帧,减弱动态跳过);`gk-kit.wxss`:禁用主钮无光晕 | 错峰让入场多了 ≤150ms,而 2026-11-21「不再错峰」规则曾把共用 `.pe` 入场的错峰去掉 —— 这里按原型,**请主理人确认** |
| predict · 选中 | predict-sel.jpg | 圆点不弹(原型 `pop2`:.6 起、过冲、.35s);选项过渡缺 `color .2s` / `box-shadow .25s` | `index.js` `popI` 切换;`.wxss` `.pd__i--pop` | 选项字 28rpx 对 15px(令牌) |
| predict · 已押 | predict-ok.jpg | 「就选它」被藏、未选项变淡 .55;原型按钮留着、不变淡。结果句末尾多「。」,没有时间时留下悬空的「 · 」 | `index.wxml`:按钮留到商家开奖;去掉 `.opt--locked` 变淡;`index.js` `waitLabelOf` 不带句号 | 线上文案(截止 + 开奖时间)比原型「明天 15:00 公布」长;已开奖三态原型没有参考 |
| random · 初始(星尘) | random-g0.jpg | 牌面没有背后磨砂,下面那张的「城印」会清楚地透上来;.92 透明度套在了所有外观的印上(原型只是星尘的字色) | `playkit-random/index.wxss`:牌背 16px / 牌面 18px `backdrop-filter`(`--gk-rd-back-bd` / `--gk-rd-front-bd`);.92 收进默认印色 | 3D 翻转里的磨砂在微信渲染器上**未验证**;原有的透明度交叉淡入兜底还在 |
| random · 初始(纸本 / 城市 / 末世) | random-g0-paper.jpg random-g0-cyber.jpg random-g0-survival.jpg | 纸本:无。城市:印字 22px,原型 18px。末世:拿到的是星尘的磨砂(16px sat 1.4),原型 20px sat 1.3 | — | **未改**:两处都要在 `gk-looks.wxss` 加逐外观变量;城市字号还要过字号门禁 |
| random · 翻开 | random-pick.jpg | 牌面「任务」标签是 `--gk-mute`,原型星尘是白 .7 | — | **未改**:`games-polish-1121-review` 在一次白底白字事故后钉了 `--gk-mute`。几何、时序(翻面 0.8s、900ms 出结果)、文案一致 |

## 互动之二(profile / note / mixer / objectCard / bingo / album)

| 玩法 · 状态 | 原型截图(kitsA/) | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|
| profile · 初始 | profile-g0.jpg | 无(结构、文案、标签间距 12/8px、输入框 52px/16px 圆角、「建档」50px 胶囊、宽钮按压 .975/.96 均一致) | — | 字号走 `--cy-type-*`,与原型差 ≤1px(如按钮 14.5 对 14px) |
| profile · 判错 | profile-bad.jpg | 原型每次判错都换一块新的 `.gres.bad`(红叉重播);这里复用旧块 | `playkit-profile/index.js`:`gkResult.bad` 前先清 `gres` | — |
| profile · 判对→收起 | profile-ok.jpg | ①收起前 750ms 原型仍留着「建档」,这里一 `done` 就撤;②收起后右上角标应隐藏;③结果句最宽 300px,这里 600rpx | ①`playkit-profile/index.wxml` `.acts` 改 `wx:if="{{!done \|\| gkInl}}"`;②③ `gk-kit.wxss` | 「继续」原型 15.5px,这里 14.5px(共用 `.sbtn2` 令牌) |
| note · 初始 | note-g0.jpg | 「留下」是 322px 宽钮,按压应为 .975/.96,这里继承了 .93/.9 | `playkit-note/index.wxss` | 字数上限原型 60,这里由服务端配(默认 40);历史留言列表是线上独有 |
| note · 选短语 / 判错 | note-bad.jpg | 无 | — | — |
| note · 判对→收起 | note-ok.jpg note-won.jpg | 同 profile:短语和「留下」在 `done` 时立刻消失 | `playkit-note/index.wxml`:按 `!done \|\| gkInl` 留到收起 | — |
| mixer · 初始 | mixer-g0.jpg | ①音轨圆角原型四种外观都是 16px,这里跟 `--gk-tr`(纸本 3px 等);②播放钮是整宽,按压应 .975/.96 | `playkit-mixer/index.wxss` | 播放图标是 CSS 三角而非 `▶` 字形,另有「停止」态(真音频),保留 |
| mixer · 判错 | mixer-bad.jpg | 原型 `.no` 立刻变淡;这里有 .25s 透明度/阴影过渡 | `playkit-mixer/index.wxss`:只留按压 transform 过渡 | — |
| mixer · 判对 | mixer-ok.jpg | 原型计算样式里选中音轨没有绿圈(`gameskin.css:81` 盖掉了) | — | **未改**:`audit-f02b-verdict-colours.test.js` 要求保留 2px 绿圈,留给主理人定 |
| mixer · 收起 | mixer-won.jpg | 角标仍显示 | `gk-kit.wxss` | — |
| bingo · 初始 | bingo-g0.jpg | ①纸本 / 白配色下点亮的格丢了边线;②格内数字有 .35s 颜色过渡,原型没有 | `playkit-bingo/index.wxss` | ①原型常驻的「演示：点一格 = 走到那里」是演示文案,未移植;②星尘白点亮格光晕原型白 .18,这里用深色 `--gk-sel-sh`(变量在 `gk-looks.wxss`);③格字 13.5 对 14.5px 令牌 |
| bingo · 纸本 | bingo-paper.jpg | 同上一行的点亮格修复;3px 圆角与墨线已一致 | — | — |
| bingo · 连线→收起 | bingo-ok.jpg bingo-won.jpg | 无(「连成一线！奖励已放进背包」、收起标题「九宫格连线」) | (角标走 `gk-kit.wxss`) | — |
| album · 初始(整屏) | album-g0.jpg | 原型第一张照片淡入(.6s),这里直接出现 | `playkit-album/index.js`:`show` 时走 `_paint(0)` | 整屏壳的开合动效与卡内角标位置归台面(kitsB) |
| album · 下一张 | album-next.jpg | 无 | — | — |
| album · 看完 | album-ok.jpg | 原型把结果行滚进视野(60ms 后 `scrollIntoView`),这里不滚 | — | **未做**:3:4 照片下结果行和「继续」落在首屏以下,需把 `.gk` 根换成 `scroll-view`,没有真机不敢动 |
| objectCard · 取景 | objectCard-g0.jpg | ①四角框透明度 .85;②关闭图标 22px;③底栏与提示 .15s 后 .35s 淡入;④「从相册选」「跳过拍照」按压应挤扁 .93/.9;⑤卡标题应是这一站的标题,这里写死「把物品放进框里」 | `playkit-objectcard/index.wxss` `.wxml` `.js`(新增 `title` 属性) | ⑤**未通**:分发器 `playkit/index.wxml:222` 没把 `title` 传进来(不是本车道文件),需加 `title="{{kit.title}}"`;提示色纸本下原型是白、其余是 `--gk-mute`,这里统一白 .82 |
| objectCard · 已拍下 | objectCard-taken.jpg | 四角框应 .3s 淡出,这里瞬间消失 | `.oc__c` 保持挂载 + `.is-off` | — |
| objectCard · 审核中 | objectCard-wash.jpg | ①转圈应是 26px 圆环 .8s 匀速;②缺白点阵 .55;③中间那组应在 44% 处、.5s 后淡入 | `playkit-objectcard/index.wxss` `.wxml` `.js` | 绿色仍从底部涨(共用 `wash.wxs`),不是从按下的钮长成圆;底下照片不糊;结尾没有扩散圈(要关键帧) |
| objectCard · 结果 | objectCard-ok.jpg | 原型停在取景卡上收起成「拍物成卡 ✓ 藏品卡已收进背包」;这里走线上的揭示→信息卡流程,结果块在末尾 | — | **未改**:现有线上流程,「AI 生成」标识需保留 |

字号说明:`playkit-typography-token-contract` 只许玩法屏用 `var(--cy-type-*)`,所以多数字号落在全站档上,与原型差 ≤1px(个别显示档差 2–3px);没有改这条门禁。

## 第 1 轮已做、本轮未变的共用层

| 状态 | 原型截图 | 差异 | 修复提交 | 仍未完成(原因) |
|---|---|---|---|---|
| 按压 | — | 各处是变淡 / 轻缩 | 04c32486:`--liq-in / --liq-out` 两段曲线;按钮、选项、短语、字块挤扁回弹 | 两段贝塞尔近似(hover-class 做不了真弹簧) |
| 末世卡面 | kitsA/shared-look-survival.jpg | 实心橄榄卡;原型半透明磨砂 + 左上切角 | 33d18f06 | 整屏玩法背后的磨砂没做(台面底色归外观车道) |
| 城市按钮 | kitsA/shared-look-cyber.jpg | 胶囊;原型 8px | 33d18f06 | — |
| 判定屏 play-verdict | kitsA/qaPick-ok.jpg | 整屏成功绿 +「通过」章 | aa0350a9:56px 点阵勾 / 叉、一句、整宽「继续」主钮 | 判负是终局屏,原型没有对应;原型的结果块接在玩法内容下面,这里仍是盖住内容的一层 |
| 翻卡牌面 | kitsA/random-g0-paper.jpg 等 | 所有外观都是星尘玻璃牌 | cf72fd36 | 见上表 random 行 |

## 改了的测试(旧外观 / 旧行为与原型冲突,各在测试里写了一行原因)

- 触感:`playkit-haptic-coverage-contract`(判对判错统一走 gk-result;分支、音乐角原型以 `api.done` 收尾不震)、`tg3-qa-shared-instance-contract`(mock 认 gk-result / gk-answer)
- 判定屏(第 1 轮):`l-kits-20261110`、`play-finish-start-1123`、`play-game-shell-1121`、`r12-k8-play-fixes`
- 版式 / 文案:`audit-f02-owner-defaults`、`audit-f02-playkit`、`audit-f02b-verdict-colours`、`questo-b2-player`、`playkit-mixer`、`play-estimate-result`、`games-polish-1121-review`、`games-polish-1121-a`、`x-fix4-accept-r2-20261111`、`f02-wrong-replies-1118`、`play-kit-head-p09-r4`、`r11-g4-play-walk`、`r12-k7-play-fixes`、`r11-g1-predict-closed`、`playkit-predict-wait-label`、`playkit-barter`(「撤回上一步」→「重来」)、`swipe-back-overlay-contract`、`press-feedback-resolves-contract`
- `motion-property-ratchet`:布局属性动画上限 8 → 7
- 新增:`proto-kitsa-1208-wave`(触感模式、去重、内嵌卡面、答对记号)、`proto-kitsa-1208-interact5`、`proto-kitsa-1208-reason-r2`

## 动到本车道之外的文件

- `pages/playkit/style/{gk-kit,gk-looks,gameskin,gk-frame,letter-pool}.wxss`、`pages/playkit/components/gk-mark/index.wxss`
- `pages/playkit/utils/{gk-result,mistake-cooldown}.js`(ROUND2 指给本车道),新增 `utils/{gk-inline,gk-answer}.js`
- `scripts/_shot_states.js`(玩法模式的呈现方式与演示内容,见「对 games-r2 的回应」)、`scripts/shared-copies.json`(撤掉玩法分包的 cy-illus 副本登记)
- 上面列出的单测。**没有动** `pages/playkit/components/play-stage/**`、分发器 `playkit/**`、`pages/play/index.*`、`app.json`、`scripts/baselines/package-size.json`;没有新增图片(所以没有 OSS 清单)。

## 检查结果

head `fc19a2b9`(已合入当时最新的 master),工作区不动的情况下跑完:

- **CI(PR #126)**:全部通过 —— 20 个「Mini impacted tests」分片、「Mini program static gates」、Fast gates、Backend tests 都是绿的(29 项成功、5 项按范围跳过、0 失败)。
- **`npm run test:unit`(本地全量,前一个提交上)**:19920 条,19918 过 / 1 败 / 1 跳过;那 1 条是 `games-polish-1121-a` 里钉着已被盖住的分支选项字色声明,已在本 head 改钉生效规则,CI 上为绿。
- **`npm run lint`**:exit 0。**`ds-hardcode-gate.sh --ci`**:exit 0。**`ci/xcx-check.sh`**:exit 0。
- **包体积(`package-graph.estimate`)**:`pages/playkit` 754674 字节(master 752070,+2.5KB);主题详情页预下载合计约 2016KB(上限 2048KB);全部包合计 17893.3KB(棘轮 17896.1KB)。没有新增图片。

**体积是怎么回到线内的**(协调人 17:03 UTC 的要求:不许放宽测试):
1. 玩法分包里有一份 `cy-illus` 插图组件副本(约 47KB),第 1 轮把指认的结案 / 失败插图换成原型的点阵 ✓ / ✗ 之后,它只剩「结果确认中」一处在用,而原型没有这一态。现在该态只留那一行字,副本目录和 `scripts/shared-copies.json` 里的登记一起撤掉(其余三个分包的副本不动)。
2. 九个玩法样式里「前面那条被后面同名选择器盖住」的声明清掉约 5KB(只删同选择器、同属性、且后面还有一条的声明,层叠结果不变;没有合并规则、没有改顺序)。**这一步没有在真机上看过**,靠的是规则本身与 483 条相关单测。

## 对主车道 games-r1 热力图(FEEDBACK-games-r1.md)的回应

看了 `shots/games-r1/` 里 sort / music / qaPick / barter / profile / predict 的三联图。共同现象:小程序那一栏要么整屏空白(qaPick、music、predict),要么只有题目和按钮、列表内容全空(sort 没有行、barter 没有物品和交换项、profile 没有输入框)。这不是版式差,是内容没画出来,所以这一轮的百分比(包括 qaPick 的 6.8%)不能当作对齐程度看。**下面三条都是读源码得出的,我没有开发者工具,没有复现。**

1. **很可能的真 bug,已修(0fe243f3)**:`utils/gk-answer.js` 原来写成 `module.exports = Behavior({...}); module.exports.answerClassOf = …`。真机上 `Behavior()` 返回的是字符串标识,编译后的严格模式里往字符串上挂属性会抛错,引用它的组件整个加载不出来 —— 正好是问答(qaPick / qaText / music / 指认)、分支、预测、音乐角、命名。现在该文件只导出 Behavior,纯函数挪到 `utils/gk-look-host.js`;单测的桩也改成返回字符串。本地单测原来把 `Behavior` 桩成对象,所以没拦住。
2. **列表为空(sort / barter / profile)**:用线上分发器的属性绑定 + master 上 `_shot_states.js` 的 SAMPLE 题面,在 node 里把 23 个组件各挂了一遍(桩运行时):当前分支头上 sort 出 4 行、barter 3 个交换项、profile 2 个输入、match 4+4、classify 3 箱 6 项,观察器都不抛错。预览拍的那一刻(约 15:10 UTC)我的分支上正好是几次「进行中快照」推送(14:50–15:05,四个核对代理还在改同一批文件),很可能拍到了改到一半的代码。请用当前分支头重拍。
3. **呈现方式**:小程序里内嵌 / 弹层 / 整屏的名单在 `pages/play/utils/story-kit-card.js`(`KIT_FULLSCREEN_FROM_CARD` = album、ballshake、reaction、countdown、predict、random、stopwatch、hidden;`KIT_POP_FROM_CARD` = branch),与原型 `KIT_FULL` / `KIT_POP` 逐项相同。sort、music 看起来是整屏,是因为 master 上的 `_shot_states.js` 对每个玩法都是 `p.setData({ playKit: { show: true, kit } })` —— 一律交给整屏外壳 `#playKit`,没有走故事流里的内嵌卡。要比内嵌卡,脚本需要把 kit 放进阅读页当前站再拍(脚本归 harness 车道,带 kitFixture 的那一版没有推到任何分支,我没有改)。
4. **album 只有一个按钮**:SAMPLE 里 `album.images` 只有 `_fixtures/parity` 下存在的 a.jpg / b.jpg,目录不在仓库里时是空数组;组件在没有图时不出「上一张 / 下一张」和页码(有图就出)。给 4 张图(原型 DEMO 是 4 张)即可。

## 对 games-r3(FEEDBACK-games-r3.md)的回应:内嵌玩法「内容是空的」

**结论(未在开发者工具里验证):我判断是拍摄脚本的问题,不是玩家会看到的真 bug;已在脚本里修,需要重拍确认。**

依据:
1. 空的不只是内嵌,也不只是本车道。r3 的 match(内嵌,没有块)、predict(整屏,没有选项)、mixer(内嵌,没有音轨)和 r1 / r2 的整屏 sort、barter、profile 是同一个现象:**题目、眉标、按钮都在,凡是 `wx:for` 的列表一条不出**。
2. 九宫格给出了方向:它的九个格子只在观察器里生成,截图里格子在、编号在,但没有地名、没有点亮 —— 观察器在 `show=true` 时跑过,当时 `cellSpecs` / `filledPositions` 是空数组,而同一个 kit 里的 `title` 到了。也就是**标量属性到了子组件,数组属性落成了缺省的 `[]`**。
3. 所有玩法组件的列表属性都声明为 `type: Array`。拍摄脚本是 `mp.evaluate((pk) => page.setData({ playKit: pk }), kit)`:kit 由开发者工具一侧反序列化后递进逻辑层,里面的数组不是逻辑层自己的 `Array`。这种「外来数组」过不了组件属性的类型校验就会落回缺省值 —— 正好只丢列表、不丢标量和对象。线上 kit 来自 `wx.request`,在逻辑层里解析,不走这条路。
4. 本地佐证:用线上分发器的属性绑定 + 脚本产出的 kit,在 node 里把 18 个玩法各挂一遍,列表数据都在(sort 4 行、match 4+4、classify 3 箱 6 项、barter 4 个交换项、profile 3 项、mixer 4 轨、bingo 9 格、hangman 3 格 7 字、qa 3 个选项),观察器不抛错。玩法组件的属性声明和分发器绑定相对 master(本车道动手之前)没有变。

**我不能证明第 3 条**(没有开发者工具,也没有控制台输出);它是唯一同时解释「标量到、数组不到、所有玩法都这样、本地挂载正常」的说法。

改动(`scripts/_shot_states.js`):
- 交给页面之前,在逻辑层里把 kit 重过一遍 `JSON.parse(JSON.stringify(...))`(开局和判对 / 判错补丁两处),数组就成了逻辑层自己的。
- 演示内容补齐到原型 `DEMO`:九宫格九个地名 + 点亮 0/1/4;建档三项;相册翻看 4 张作者图;逐字猜词「霞 _ 路」+ 七个候选字(构造器不带答案时不排格子,所以之前是空的);以物换物四个交换项带人名、多一件「一张地图」;翻卡四张盖着的牌(之前传错了字段,牌数是 1);听歌识曲带题目音频地址(否则不出播放器)。仍然不带任何答案字段(单测钉着)。
- 内嵌 / 整屏的摆法用的是 master 上 kitsB 已合入的 `gameMount`,我原先在 #128 里写的那一版已撤掉,避免两套。

**如果重拍后列表还是空的**,那第 3 条就是错的,需要 sort 打开时控制台的第一条报错。

## 对 games-r2(FEEDBACK-games-r2.md)的回应

r2 表里星尘那一列的数字与 r1 逐位相同(sort 37.41、qaPick 6.81 …),截图上的时钟是 6:55–7:21(约 14:55–15:21 UTC),也就是说星尘没有重拍,末世 / 城市是在我修掉 `gk-answer.js`(15:17 UTC,`0fe243f3`)之前或同时拍的。看了 pair-sample、末世 sort、城市 qaPick 三张图,现象和 r1 一样。**以下都没有在开发者工具里验证过。**

1. **呈现方式(已改拍摄脚本)**:玩家页本来就按原型 `modeOf` 分三档(名单在 `story-kit-card.js`,与原型 `KIT_FULL` / `KIT_POP` 逐项相同):`playKit.show = false` 时,正文流里 `kind:'kit'` 那一段渲染 `<cy-playkit inline>`。之前所有玩法看起来都是整屏,是因为 `scripts/_shot_states.js` 对每个玩法都 `setData({ playKit: { show: true, kit } })`。现在脚本新增 `presentOf(kit)` / `gamePatch(kit)`:整屏 / 弹层照旧走外壳;内嵌档改成 `playKit.show = false` + 把正文换成只有这一段玩法卡(`chapterParas: [{ kind: 'kit' }]`、`readSkip: true`),与原型 `tryGame` 内嵌档「顶栏下只有这一张卡」对应。`GAME_MODE=full` 可回到一律整屏的旧拍法。manifest 多了一列 `present`。**风险**:章首标题(`.chh`)还在正文顶上,会比原型多一行;正文逐行显现的逻辑我只用 `readSkip` 关掉,没实机看过这张卡是否第一帧就可见。
2. **演示内容(已改拍摄脚本)**:九宫格换成原型 DEMO 的题面、九个地名和已点亮的 0 / 1 / 4(之前用的是编辑器试玩自带的「老张咖啡…」一盘,而截图里连这盘的字也没出来,见第 3 条);建档补上第三项「你走路快还是慢」;相册改成翻看 4 张作者图、不出上传入口(会话视图构造出来的是「玩家补照片」的相册,所以之前是一个空框 + 上传钮)。相册 / 找东西 / 猜图的图片仍取决于 `_fixtures/parity` 里有没有文件。
3. **列表内容为空(未解决,需要主车道看一眼控制台)**:sort 没有行、match 没有块、classify 没有卡和箱、barter 没有物品、profile 没有输入框、bingo 的格子没有字 —— 共同点是「直接绑定的属性(题目)出来了,由 `observers` 从数组属性派生出来的数据全没有」。我核对过:① 每一次推送里 sort 的 JS 都是自洽的(不是拍到改了一半);② 用线上分发器的绑定 + SAMPLE 题面在 node 里把 23 个组件挂了一遍,派生数据都在、观察器不抛错;③ 这些组件不引用出过问题的 `gk-answer.js`。所以原因要么在真机运行时(观察器抛了我本地桩看不到的错),要么在预览包的合并结果里。**请在开发者工具里打开 sort,把控制台第一条报错贴给我**;在那之前我没有可改的依据,不想盲改 23 个组件。
   - 一条更具体的线索(九宫格):`playkit-bingo` 的 `cells` 缺省是空数组,九个格子只在 `'show, labels, cellSpecs, filledPositions'` 这个观察器里生成。截图里九个带编号的格子都在、题目是构造器给的「这周的九宫格」,但格子里没有字、也没有点亮 —— 说明**观察器在 show=true 时跑过了,当时 `cellSpecs` 和 `filledPositions` 是空的**,而同一个 kit 里的 `title` 到了。也就是说到达页面的 kit 只剩标量字段、数组字段没到(或到的是空数组)。仓库里 master 的 `_shot_states.js` 走 `P._builders.bingo()`,产出的 kit 带 9 个 `cellSpecs` 和 `filledPositions:[0,1,2,4]`;反馈里提到的 `kitFixture` 不在任何已推送的分支上,请核对本地那一版把 kit 交给页面之前有没有丢掉数组(例如只拷了一层、或经过了只保留标量的序列化)。
4. qaPick / music / predict 整屏空白对应 `gk-answer.js` 的问题,`0fe243f3` 之后应当恢复,需重拍确认。

## 需要主车道决定

1. ~~预下载上限~~:已解决(见「检查结果」),测试没有放宽。
2. 到站「双震」(`pages/play/index.js:8142`)与台面 `win()` 的一下,和原型「判对只震一组」冲突(见第 2 轮表)。
3. classify:原型最后一放即判、错了重置;这里保留「分好了」提交,免得误触烧服务端次数。
4. accusation:原型结案后把卡收成「结案 · 名字」,会盖掉作者写的结局段,未搬。
5. predict:选项依次入场按原型加回了 ≤150ms 错峰,与 2026-11-21「不再错峰」规则相左。
6. mixer:原型计算样式里选中音轨没有绿圈,这里保留(现有测试要求)。
7. branch 结尾「就这样」、barter 判对的卡内结果:都走台面判定块,通路不在本车道。
8. objectCard 标题:分发器 `playkit/index.wxml:222` 需加 `title="{{kit.title}}"` 才能显示这一站的标题。
9. 判对后卡收起的高度滑动(原型 `morphH`)与「不许过渡布局属性」冲突,未做;选项入场 / 圆点过冲等要新 @keyframes 的也未做。

## 对 games-r4(FEEDBACK-games-r4.md)的回应 · 第二批(album / objectCard / pricePair / hidden)

看了四个外观的热图,这四行的差距主要不是样式,是**图没到**。以下都没有在开发者工具里验证过。

| 行 | 现象 | 原因 | 改动 |
|---|---|---|---|
| album | 空框,没有「1 / 4」和「上一张 / 下一张」,框比原型低 70px | 拍摄脚本要的是 `a.jpg`–`d.jpg`,HARNESS.md 让拷的是原型原名(`99146xx.jpg`),一张都对不上 → `images` 为空,组件没图不出页码和按钮(框因此没被顶上去);另外作者图是一串地址,组件读的是 `images[i].url` | `_shot_states.js`:改用原型原名(`DEMO_PICS`),并包成 `{ url }` |
| hidden | 空框 | 同上(要的是 `hidden.jpg`) | 用 `9914611.jpg`(原型 `img: 0`) |
| pricePair | 四个色块 | 文件名同上;且脚本把地址写在 `img` 上,构造器读的是 `imageUrl` | 两处都改 |
| objectCard | r4 拍到的是内嵌的普通拍照屏 | #130 已改拍摄脚本(待重拍);取景卡左上的题目一直是兜底的「把物品放进框里」,因为分发器没把 `kit.title` 传下来 | 分发器 `playkit/index.wxml` 加 `title="{{kit.title}}"`(kitsB 的文件,只加这一个属性) |

仍然存在、不归本车道的差距:内嵌卡整体偏高(kitsB 的滚动偏移,猜图的眉标和题目因此压在顶栏下);整屏的抬头小字和角标来自台面;纸本题目原型看起来更细是那台机器的楷体没有粗体。

**线上的一个问题(未改,需要主车道决定)**:R5 相册在玩家交照片之前,`albumKit()` 把作者配图放在 `authorImages`,但除了拍摄脚本没有任何地方读它 —— 分发器只传 `kit.images`(此时是空数组)。也就是说线上玩家打开一本还没交照片的相册,看到的是一个空框加上传按钮,作者放的照片看不到。原型的相册是「翻看作者的照片」。要显示的话,分发器传 `authorImages`(包成 `{ url }`)即可,组件本身已经支持图和上传入口同时出现;这会改变线上行为,所以没有擅自改。

## 对 games-r5(FEEDBACK-games-r5.md)的回应

r5 拍的是 master `42f49f75`,在 #132 合入之前。以下都没有在开发者工具里验证过。

1. **album 有页码和按钮但照片不出**:不是淡入类或高度的问题。拍摄脚本交给组件的 `images` 是一串地址,组件读的是 `images[i].url`(和线上完成回执的形状一样),所以 `images.length` 是 4(页码、按钮出来了),`images[0].url` 是空(`<image>` 不渲染)。#132 已把作者图包成 `{ url }`,重拍应当出图。
2. **hidden 的图是收在框里的(contain),原型铺满(cover)—— 没有改,需要主车道决定**。这是 2026-10-27 的线上修复:16:9 的场景图按 aspectFill 塞进竖框会裁掉一半多,作者标在两侧的目标玩家看不见、点不中(`tests/unit/playkit-hidden-frame.test.js` 钉着这条)。原型的演示目标正好在画面中间所以看不出问题。改回铺满等于把那个线上问题放回来;如果要像原型,得在编辑页按 3:4 裁切后的画面标点(不在本车道)。演示图换成 3:4 的图时两边一致。
3. **objectCard**:r5 已是整屏取景,剩下的差别是题目(#132 已传 `kit.title`)和取景画面(开发者工具没有摄像头,原型放的是演示图)。
4. **qaText / 纸本题目字体**:原型纸本的玩法题目是楷体(games.css:813),这里一直跟界面字体。`gk-looks.wxss` 给纸本加 `--gk-t-font`,`.gk__t`、内嵌的 `.qa__q` / `.hm__q` 读它;其余外观不变。
5. **拍摄脚本**:(a) `guardNetwork` 之前先 `waitRuntime`:轮询到 `wx.request` 是函数且 `getApp()` 有值(最多 60 次 × 0.5s),否则报清楚的错;(b) 演示图文件名 #132 已改成 `9914611/12/13.jpg` + `9914601.jpg`。

## 对 games-r6(FEEDBACK-games-r6.md)的回应

以下都没有在开发者工具里验证过。

1. **hidden 仍然没有改成铺满(cover)—— 第二次被要求,需要业主拍板,我不单方面改。**
   - 竖拍的手机照片本来就是 3:4,现在的做法(按原图比例收框)在这种图上与原型**完全一样**:图铺满 3:4 的框。
   - 两边只在「图不是 3:4」时不同。对比用的演示图是 3:2 的横图:原型裁掉左右各约四分之一铺满,小程序把整张图收在框里、上下留边。
   - 铺满的代价是玩法本身:目标坐标是按整张原图标的(编辑页同一把尺),横图被裁掉的两侧玩家看不见也点不到,作者把目标标在那里这一关就过不了。这正是 2026-10-27 线上出过的问题,`tests/unit/playkit-hidden-frame.test.js` 为它而写。
   - 可选的做法:(a) 保持现状,对比时给 hidden 换一张 3:4 的演示图(两边一致);(b) 改成铺满,同时编辑页改成在 3:4 裁切后的画面上标点(编辑页不在本车道,且已发布的横图关卡要迁移或接受边缘目标失效);(c) 直接铺满、接受边缘目标点不到(不建议)。
2. **objectCard(四个外观都约 55%)**:版式已与原型对上(取景卡、题目、关闭钮、四角、「取景中」、提示句、底栏三项)。剩下的像素差几乎全在取景画面:原型放了一张演示照片,开发者工具没有摄像头、`<camera>` 是黑的;另有底栏因底部安全区高出约 34px。这两项都不是样式问题,组件里没有可改的。
3. **music(纸本)**:原型纸本的播放器是 6px 圆角、墨色 5% 底加一圈细线(games.css:551),这里一直是 24px 圆角的灰底。`gk-looks.wxss` 给纸本加 `--gk-pl-r / --gk-pl-bg / --gk-pl-sh`,`.qa__player` 读它们。右端时长「0:42」不出是因为演示音频没加载(拍摄机上没有 `quiz-sijige.mp3`)。
4. **qaText / music 的选项与题目(纸本)**:故事流里的选项原型也是楷体(games.css:813),`.qa__opt` 现在读 `--gk-t-font`。题目楷体 #134 已加,r6 拍在它之后应已生效。
5. **estimate(纸本)**:卡内版式(题目、85 米、滑条、「就猜这个」)已一致,差别是卡片在屏上的位置(原型那张是滚动过的一摞卡)。末世按协调人说明暂不看位置。

