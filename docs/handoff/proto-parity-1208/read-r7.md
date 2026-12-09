# proto/read-r7 — 阅读面(REVIEW-r7-states 第 5 / 6 / 11 条 + 四种外观的正文块)

原型参考图:`shots/read-r7/proto-<route>-read.jpg`(mp.html,`OVR={style:null,pal:null}; startGame(GAMES[i]); openChapter()`,等 4s,390×844)。

## 根因

r7 的小程序截图在章首入场动画半路拍的:`_shot_states.js` 的 `read` 在 `continueGate` 后固定等 1800ms,而章节门收起 + 入场(hold→arm→on→go,正文 1.25s 回位)还没走完。
入场半路里正文整块下移(约 60px),路线清单(`.ch-route`)还是 opacity 0,所以 r7 看到「正文低 60px、没有本章要走 N 站」。
在 Node 里用真页面代码 + 同一份 `_shot_parity.js` 夹具回放(applyPreviewData → startStoryIntro → continueChapterGate),5 条路线的 `chapterRoute` 都有站(2 / 3 / 3 / 5 / 2 站),第一段带 `routeAfter`;入场落定后正文起点与原型同为 226px(`.chfull__pad` 435rpx)。
距离:预览屏蔽 GPS,`_distText` 没有玩家位置也没有已完成站时返回空串,所以罗盘下没有字。

## 状态表

| 状态 | 原型截图 | 差异 | 修复 | 仍开放 |
|---|---|---|---|---|
| 顶栏 · 距离(第 5 条) | proto-*-read.jpg | 罗盘下无「210 米」 | harness `previewFix`:预览给一个离下一站约 200 米的位置,走真 `_distText` / `_flowSync`;罗盘与右侧圆钮改为顶对齐(原型 .hud2),距离字不把圆钮往下推 | 真机无定位时仍不出字(不造假距离) |
| 顶栏 · 背包(第 5 条) | 同上 | 主题没开物品栏时没有背包钮 | 有外观(lookOn)就一直出背包,图标换成原型 `icon('bag')` 购物袋(SVG 遮罩,currentColor) | — |
| 顶栏 · 头像(第 5 条) | 同上 | 静帧整身缩在圆里,显小 | 原型 petThumb 裁到脸:静帧放大 210%、头部填满 42px 圆钮,底色 22% 强调色,首字隐藏 | 其他 4 个角色静帧构图略有差,按猫的取景统一裁 |
| 顶栏 · 进度药丸 | 同上 | 药丸在中间(列布局里 align-self:center) | 贴右边圆钮、间距 8px、与 42px 圆钮竖直居中 | — |
| 章首路线(第 6 条) | 同上 | 截图里缺 | 代码在 master 已有;harness `settleRead` 等入场走完再拍;分钟数按原型把第一站来路(上一章末站 → 第一站)计入 | — |
| 正文起点(第 6 条) | 同上 | 低约 60px | 同上(入场半路) | lead 重拍确认 |
| 旧物罢工署名(第 11 条) | proto-jiuwu-read.jpg | 「Littlest Tokyo …」压在边走边听上 | 原型 city.js 只在出发前(mode brief)画署名;阅读面隐藏 | 出发前那条(第 8 条)属 gates/home |
| 正文图(四外观) | — | 证据图是直角 widthFix 小图,不能点大图 | 都走原型 hero 框:4:3、出血 30px、18px 圆角、下沿渐隐;点开从**点中的那张**长出大图(原来总从第一张) | — |
| 延伸阅读 / 旁注(四外观) | — | 一块一张卡、标题与预告两行、右箭头 | 原型 .more:每行一张卡,卡头一行「延伸阅读 + 前 16 字…+ 下箭头」,展开后署名小标 + 正文;纸本 4px 细线小笺 | — |
| 故事选择(四外观) | — | 编号 + 发丝线行;原型是 .opt 54px 圆角浅底单选行 | 未改 | **仍开放**:pages/play 已在 1950KB 硬上限下(本 PR 后余 271B),写好的 1.7KB 样式放不下;5 条官方路线没有故事选择块,参考图里不出现。需要先给 pages/play 腾体积 |
| 说话人(四外观) | — | 名字挂在左页边 30px 里 | 原型 .ln .who:正文上方强调色 12px 小标(可点时命中区仍 88rpx) | — |
| 正文字族 | — | 默认「手写」字体路线正文是手写体 | 原型星尘 / 末世 / 城市正文是系统无衬线,纸本楷体;段首「[手写]」的信件仍是手写体 | — |

## 改到的别的 lane 文件

- `chengyinhub-xcx/scripts/_shot_states.js`(harness):`read` 状态加 `previewFix` + `settleRead` 两步,只动 dev 脚本。

## 验证

- 单测:`read-r7-1208`(新,4/4)、`flow-walk-xfer-20261207` 13/13、`shot-states-harness` 13/13、`theme-look` 15/15、`play-ui-contract` 37/37、`pro-editor-story-flow` 45/45、`play-chapter-story-blocks-contract` 84/84、`cast-play-1119` 12/12、`play-story-page-look-1121` 5/5、`reading-pace-1121` 6/6、`chapter-flip-looks-xfer-20261207` 11/11、`r14-video-response` 5/5。
- `ds-hardcode-gate.sh --ci` 通过。
- 包体:pages/play est 1,996,304 → 1,996,529(+225 B)。master 只剩 496B 余量(1950KB 上限,`play-package-split-guard`),所以删了 index.wxss 里 28 个确认无人引用的类的样式(章首旧头、自由探索旧卡、旧工具层、相册旧按钮等,wxml/js 零引用、非拼接类名)抵掉新增。
