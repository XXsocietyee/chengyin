# kitsA · r7（REVIEW-r7-paper.md 的 ## kitsA 五条，四个外观）

分支 `proto/kitsA-r7-1208`（基于 master `71b68d47`）。原型参照用 mp.html 新开页面 `OVR = {style, pal: 'default'}; tryGame(key)` 拍，四个外观拼在 `kitsA/r7/proto-*-4looks.jpg`。
没有开发者工具，小程序一侧没有截图；下表「核对」是按原型 DOM / CSS 读值后逐项对代码。

| 项 | 原型参照 | 差异 | 修法 | 提交 | 还开着 |
|---|---|---|---|---|---|
| 1 hidden | kitsA/r7/proto-hidden-4looks.jpg | 照片在 3:4 框里按原比例收、上下留米色空带 | 主车道拍板：框取照片自己的比例（`sceneBox`），横图框变矮、比 3:4 还竖的封顶原型框高并收窄居中；照片铺满不裁；点位仍按整张图报百分比。`playkit-hidden-frame.test.js` 改成新规则（2026-10-27 的「两侧目标点不到」仍被钉住） | 0f6984a0 | 末世外观照片框 / 下一张的橙色外发光（REVIEW 末世段）没做：原型 CSS 里没找到这条规则，等主车道给出处 |
| 2 branch 弹窗 | kitsA/r7/proto-branch-paper-stardust.jpg | 弹层壳带标题 + ✕，卡里又一遍标题 | 去掉外层 `lk-pop` 壳与 `bp__h` 头；`.gpopw` 压暗 .38 + 糊 10px（星尘 / 末世按原型 popskin.css:8 不糊），居中只留分支卡，左右 24px；点卡外 = 先不选回故事 | d3d44d07, 110b4077 | 卡的弹入（scale .9→1 弹簧）没做：wx:if 挂载 + 不加 keyframes，需要 this.animate，下一轮 |
| 3 profile | kitsA/r7/proto-profile-4looks.jpg | 三个输入框没有占位 | 编辑器试玩构造器丢了 `questions[].placeholder`，补上（`txt(q.placeholder \|\| q.hint)`） | f5c429ba | 正式游玩：服务端 `AdvancedGamePublicProjection.copyProfile` 不下发 placeholder，编辑页也没有这一栏 —— 线上作者配置的题没有占位例子。要改得动后端投影 + 编辑页，不在本车道 |
| 4 hangman | kitsA/r7/proto-hangman-4looks.jpg | 多了「怎么填」、描边「清空」、淡色「提交」 | 字母池模式：只留格子 + 候选字；最后一个字放下即自动交服务端判；冷却中填满的等冷却走完再交；刚判错的同一组字不自动重交；放过字才出小字链接「清空」（44px 命中区）。键盘模式不变（输入法要「提交」） | 58808db2 | 作者给了资料图（referenceUrl）时那一行链接仍留着 |
| 5 slowtask / silentorder / dailySign | kitsA/r7/proto-{slowtask,silentorder,dailySign}-4looks.jpg | 内嵌时没有卡（慢任务浮在故事上、每日签到是一块黑面板） | 新 `style/gk-selfcard.wxss`：原型 `.gk--inline` × 外观的卡面（星尘玻璃 + 虹彩边 / 纸本纸色 + 暖影 / 末世磨砂 + 斜纹 / 城市顶条）+ 种类角标；外观类只按 look_json 类名派生（`gk-look-host.gkLookClass`）。慢任务卡里不出 ✕、主钮换卡上的 `.sbtn2.pri`；每日签到深色打印台面收进卡里，题目走 `kit.title` | 110b4077 | 慢任务主钮随之变成外观高亮色（纸本砖红、星尘白、末世橙、城市黄）—— 与 LOOKTYPE 车道的强调色若有冲突以他们为准；沉默点单「已表演 / 认输说话」的强调色、眉标 / 题目字体按约定留给 LOOKTYPE；每日签到的题目服务端目前不下发（`seg.title` 没有就不出） |

## 验证
- `npm run lint`：通过；`bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci`：通过；`bash ci/xcx-check.sh`：通过（小程序静态门通过）。
- `npm run test:unit`：19966 项，19965 过，0 失败，1 跳过。
- 改过的旧断言：`playkit-hidden-frame.test.js`（框改为取照片比例）、`playkit-hangman-pool.test.js` / `verify-1119-mini-playkit.test.js`（字母池填满即判、「怎么填」只在键盘模式）、`playkit-embed-all.test.js`（内嵌档外多一层卡面），每处写了一行原因。
- 包体估算（package-graph）：pages/playkit +4.9KB，pages/play +18B，pages/publish +40B。
