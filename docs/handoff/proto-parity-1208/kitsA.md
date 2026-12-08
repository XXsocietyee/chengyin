# kitsA · 问答 / 推理 / 互动 21 个玩法对齐原型(proto/kitsA-1208)

原型:`origin/design/prototype-web` 的 `prototype/web/mp.html`,390×844,`OVR={style:null,pal:null}; startGame(GAMES[0])` 后经 `tryGame(key)` 打开;逐状态截图 + 导出渲染后的 DOM 与计算样式(px→rpx ×750/390),与小程序 WXML / WXSS / JS 逐值比对后移植。
参考截图在 `docs/handoff/proto-parity-1208/kitsA/<原型 key>-<状态>.jpg`(80 张,均 ≤150KB;g0 初始、sel 选中、bad 判错、ok 判对瞬间、won 判对 750ms 后收起)。

**没有在微信开发者工具里看过**:本车道跑在云端,所有结论来自原型渲染值与小程序源码的比对,像素差需主车道实测。

## 共用层(台面 / 卡面 / 判定)

| 状态 | 原型截图 | 差异 | 修复提交 | 仍未完成(原因) |
|---|---|---|---|---|
| 判对那一下 | kitsA/shared-wave-ok.jpg | 只有卡框外圈亮一下,没有原型的彩色抖点波、文字色散、整块软晃 | 7bf24cfa:play-stage 逐值移植 `dither.js ditherWave`(5px 网格、4×4 Bayer、1050ms、从按下处扫出),软晃用原型两根弹簧积分后交给 `this.animate` | 波画在 1 倍 canvas 上(与原型同),真机清晰度待看 |
| 判错那一下 | kitsA/shared-wave-bad.jpg | 是一下淡红闪(原型没有) | 7bf24cfa:改成全红抖点波 520ms + 横向顶一下;淡红闪撤掉 | — |
| 判对 750ms 后 | kitsA/shared-won-flash.jpg | 没有卡边一圈绿(gkFlash) | 7bf24cfa:`.gk-wonflash` | 卡收起时高度是直接变(原型 `morphH` 滑动高度;不许过渡布局属性) |
| 外圈 `.dring` | 同上 | 时序不对(原型 30% 处到 .95 再淡) | 7bf24cfa | — |
| 按压 | — | 各处是变淡 / 轻缩 | 7bf24cfa、04c32486:`--liq-in / --liq-out` 两段曲线挂台面;共用按钮、选项、短语、字块挤扁回弹 | 弹簧是两段贝塞尔近似(hover-class 做不了真弹簧) |
| 末世卡面 | kitsA/shared-look-survival.jpg | 实心橄榄卡;原型是半透明磨砂 + 左上切角,圆圈 16px,按钮是带切角的胶囊 | 33d18f06 | 整屏玩法背后的磨砂没做(台面底色归外观车道) |
| 城市按钮 | kitsA/shared-look-cyber.jpg | 胶囊;原型 8px | 33d18f06 | — |
| 互动组内嵌卡 | kitsA/shared-look-paper.jpg 等 | 11 个玩法的内嵌卡只有一种卡面(固定投影),不跟外观 | 33d18f06:台面认出内嵌后挂 `.gk-inl`,按外观给星尘虹彩发丝边 / 纸本暖影 / 末世斜纹 / 城市顶条 | 纸本的纸纹贴图没搬(图片不进包) |
| 判定屏 play-verdict | kitsA/qaPick-ok.jpg | 整屏成功绿 + 「通过」章 + 「轻点继续」 | aa0350a9:原型 `.gres` —— 56px 点阵勾 / 叉、一句 14.5px/1.6、整宽 50px「继续」主钮,底色用外观的底 | 判负是终局屏,原型没有对应;保留两个字 + 弱提示。原型的结果块是接在玩法内容下面,这里仍是盖住内容的一层 |
| 结果行接波 | — | 互动组的 `gk-result` 不通知台面 | 23614510 | — |
| 主钮光晕 / 输入框 | — | `.sbtn2.pri` 白光晕写死给所有外观;`.gin` 104rpx 控件底 | 23614510、a5 提交:光晕只留星尘;输入 52px、墨色 8% | — |
| 翻卡牌面 | kitsA/random-g0-paper.jpg 等 | 所有外观都是星尘玻璃牌 | 互动第一批提交:`--gk-rd-*` 纸本 / 末世 / 城市 | 城市 18px 等宽印字、星尘牌后磨砂未搬 |

## 逐玩法

| 玩法 | 状态 | 原型截图 | 差异 | 修复 | 仍未完成(原因) |
|---|---|---|---|---|---|
| qaPick / qaText / music | g0 | qaPick-g0 / qaText-g0 / music-g0 | 内嵌卡多叠了间距(题→内容 59rpx,原型 35) | `.qa--in` 归零,按钮 35rpx | 选项依次入场 `optIn` 没搬(要新 @keyframes) |
| qaPick | bad | qaPick-bad | 判错那句在按钮上方 | 挪到按钮下方 | — |
| qaPick | ok / won | qaPick-ok / qaPick-won | 对的那行有尾方块、没有彩虹细边;收起后还留着题目 | 加 1.5px 彩虹环,收起只留眉标 + 对的那行 + 一句 | 收起卡里的「继续」不显示(故事流自己有继续,现有合同测试) |
| qaText | bad / ok / won | qaText-bad / -ok / -won | 判错句是灰的;收起后还留输入框、没有答案行 | `.qa__won-a` 18px/700,输入收起 | — |
| music | g0 | music-g0 | 播放三角 / 暂停条偏小 | 改到 17×22 / 6×20px | — |
| hangman | g0 / bad / ok / won | hangman-* | 判对不通知台面;结果句染绿 / 红 | 接 `ring(false)`,结果句用墨色 | 原型逐字即判、没有「清空 / 提交」;这里整词交服务端判,两颗保留。错字抖动没搬(要 @keyframes) |
| musiccorner | g0 | musiccorner-g0 | 旧版式:波形下多一条进度条、次要按钮一直可点、没有卡 / 角标 | 按原型重排;「继续」按过一次播放才亮 | 不在 play-stage 里,所以没有逐外观卡面和抖点波(挪进去要改双壳合同测试) |
| branch | g0 / sel | branch-g0 / branch-sel | 段落间距被撑大,按压是变淡 | 间距归零,按钮 35rpx,挤扁回弹 | 原型是居中玻璃弹窗、从按下处长出、以「就这样」收尾(branch-end);这里仍是内嵌卡 + 中性判定屏 —— 弹层宿主不在本车道 |
| sort | g0 / bad | sort-g0 / sort-bad | ↑↓ 是 CSS 折角;结果句染色且不消失;文案「全排对了」 | 17px 字形箭头,2.2s 淡出,「顺序全对」,接波 | 判错文案仍是泛泛一句(服务端不给位置) |
| match | g0 / link | match-g0 / match-link | 连线是直线,两列都描边 | S 形曲线(内联 SVG 遮罩,.5s 画出),只描左列 | 遮罩曲线需在开发者工具里看一眼 |
| classify | g0 / one | classify-g0 / classify-one | 物品卡圆角跟外观(原型固定 18px),有原型没有的飞走残影 | 35rpx,去残影,下一张 .45s 落入 | 原型最后一放即自动判、错了重置;这里保留「分好了」提交(否则烧服务端次数) |
| barter | g0 / one | barter-g0 / barter-one | 按压变淡 | 宽控件挤扁回弹 | 原型即点即换 + 「重来」;这里是先排计划再提交 + 「撤回上一步」。箭头保留图标组件(仓内不许字符当图标) |
| compare | g0 / pick | compare-g0 / compare-pick | 套用排序的行样式 | 自己的 `.cp__*` 行、标签、反馈条 | — |
| accusation | g0 / confirm | accusation-g0 / accusation-confirm | 板、图钉、卡、弹窗都有 1rpx 描边;弹窗缩放滑入;结局用插图 + 红标题 | 去描边,弹窗只淡入,结局用 112px 点阵勾 / 叉 | 「上一位」箭头保留(原型靠滑动,滑动不许做唯一入口) |
| blindTaste | g0 / stage1 | blindTaste-g0 / blindTaste-stage1 | 标题 900、茶色渐变杯、旧白钮 | 18px/700 居中,步骤 / 杯 / 选项按原型值 | 眼睑仍是纯黑 |
| estimate | g0 / won | estimate-g0 / estimate-won | 结果记号是平面圆;不通知台面 | 点阵记号 + 接波 | 数字 58px(原型 54px),受字号 token 约束 |
| pricePair | g0 / bad / won | pricePair-* | 同上;图块按压 .98 | 点阵记号,接波,挤扁回弹 | — |
| hidden | g0 / ok | hidden-g0 / hidden-ok | 找到后提示行消失 | 保留提示行 | 单次点错没有波(原型第三次才提示) |
| predict | g0 / sel / ok | predict-* | 选项间距 27rpx(原型 10px),没有行高光 / 选中光晕 | 19rpx + 外观变量 | 选项依次入场没搬;提交后「就选它」仍收起(留着像还能点) |
| random | g0 / pick | random-g0 / random-pick | 牌面不跟外观;翻开后提示消失 | 牌面读 `--gk-rd-*`,提示常在 | 翻面等服务端回执(原型点了就翻);按压用独立 `scale` 属性,旧内核没有按压反馈 |
| profile | g0 / bad / ok | profile-* | 输入 104rpx 控件底 | 52px、墨色 8%、行顶高光 | — |
| note | g0 / bad / ok / won | note-* | 文本框 184rpx;记号是平面形状 | 177rpx,点阵记号且重判重播 | — |
| mixer | g0 / bad / ok / won | mixer-* | 播放行间距、网格间距;平面记号 | 按原型值,点阵记号 | — |
| objectCard | g0 / taken / wash / ok | objectCard-* | 不透明面板;快门直接提交(原型先定格「已拍下」再「重拍 · 提交」) | 暗幕层,卡落入,新增定格态 | 结果仍是服务端铸卡后的溶解 + 信息卡,不是原型的原位「✓ + 继续」;「跳过拍照」只是关闭(没有新增服务端合同);此屏不在 play-stage 里,没有抖点波 |
| bingo | g0 / ok / won | bingo-* | 点亮格白光晕写死给所有外观 | 读外观变量,间距 / 字号按原型 | — |
| album | g0 / next / ok | album-* | 圆角 36rpx;看完后翻页按钮消失 | 35rpx,按钮保留,点阵记号 | — |
| diyname | g0 / sel / ok / won | diyname-* | 整屏还是旧稿(青色描边、绿框照片) | 按原型重建卡、输入、短语、主钮;命名后原位一句 + 750ms 收起 | 不在 play-stage 里:颜色从 `--lk-*` 派生,没有虹彩边和抖点波 |

没有截到的状态:sort ok、classify bad/ok、compare bad/ok、accusation 结局、blindTaste 作答。

## 改了的测试(旧外观与原型冲突,各在测试里写了一行原因)

- 判定屏:`l-kits-20261110`、`play-finish-start-1123`、`play-game-shell-1121`、`r12-k8-play-fixes`(通过章 / 不画继续钮 → 点阵记号 + 继续主钮)
- `audit-f02-owner-defaults`(音乐角进度条、作品命名描边色)、`audit-f02b-verdict-colours`(结果句不再染色,红绿在记号上)、`questo-b2-player`(指认结局)
- `playkit-mixer`、`play-estimate-result`、`games-polish-1121-review`、`games-polish-1121-a`、`x-fix4-accept-r2-20261111`
- `motion-property-ratchet`:布局属性动画上限 8 → 7(音乐角撤掉 `transition: width`)
- `press-feedback-resolves-contract`:被 `<include>` 的 `body.wxml` 按宿主 `index.wxss` 查按压类
- 新增 `proto-kitsa-1208-wave`:抖点波每帧格子与原型算法逐一相等,软晃 / 外圈 / 末世卡面取值

## 动到本车道之外的文件

- `pages/playkit/components/play-stage/**`(判定波、`.gk-inl`)、`pages/playkit/components/gk-mark/index.wxss`
- `pages/playkit/style/{gk-frame,gk-kit,gk-looks,gameskin,letter-pool}.wxss`、`pages/playkit/utils/gk-result.js`
- 上面列出的单测。没有动 `pages/play/index.*`、`app.json`、`scripts/baselines/package-size.json`。

## 检查结果

- `npm run test:unit`:见 PR 正文末次数字。
- `npm run lint`、`bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci`、`bash ci/xcx-check.sh`:见 PR 正文。
- 包体积:见 PR 正文。

## 需要主车道决定

1. **主题详情页预下载上限**:`pages/topic/index/index` 预下载 `subpackageMember + subpackagePlaykit`,合计必须 < 2048KB;master 上 playkit 只剩约 36KB 余量,远小于简报给的 +150KB。
2. branch 的居中弹窗 / 从按下处长出,需要弹层宿主配合。
3. musiccorner、diyname、objectCard 不经 play-stage,拿不到逐外观卡面和抖点波。
4. 判对后卡收起时的高度滑动(原型 `morphH`)与「不许过渡布局属性」冲突,未做。
