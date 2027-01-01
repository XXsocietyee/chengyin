# 星尘、纸本复核

从 webview 的 `e246e07e1` 开线，已包含 `6227497fe`。从 P3a 的 `e114b7e5f` 只取五个走查脚本。产品改动仅涉及 `pages/playrun/components/run-pet/bubble.js`。未改工作流、页面、滚动读点、答题逻辑或文案。

## 原始证据

[P3a 的四份作业日志](https://github.com/XXsocietyee/chengyin/actions/runs/52994836770) 对应 `e114b7e5f`。[纸本截图包](https://github.com/XXsocietyee/chengyin/actions/runs/52994836770/artifacts/18342559215) 和 [星尘截图包](https://github.com/XXsocietyee/chengyin/actions/runs/52994836770/artifacts/18343711240) 只有 quiz，两个 journey 作业在开局结束前就失败了。GitHub 连接器返回了两个 ZIP 文件引用，云端不能解包查看。以下旧结果取自日志，没有把整套场景重跑一遍。

| P3a 记录 | 新版复核 |
| --- | --- |
| 纸本 366×814，选择题结算时阿蓬压到「继续」6.4 px | P3a 的 m5 场景没传 `modern`。正式页由 `dice-lead.active` 决定，经过 run-stage 传给 q-shell。新版展开宠物时预留 132 px，采用 `buddy` 站位。用 Java 的 qaPick 再答错和答对两份相邻记录，经 `pickPlayKit`、选择、确认和结算复核。三个尺寸画布下沿都比按钮上沿高 10.48 px。旧版站位没有改。 |
| 两套开局读不到各自的 wet.png | 原来是地面绘制请求了不存在的贴图，走查因此退出。`ebeaf6a03` 已在 `wetPic` 判断湿度。366×814 调用真实场景画骰，星尘、纸本均不请求湿图，另外两套仍取各自的文件。 |
| 五宠报 getContext is not a function | 组件走查生成 wx-canvas 外壳，读取内层 canvas。题壳走查直接生成 canvas。两种结构都保留原有像素、遮挡、裁字及安全区断言。 |
| 体力归零和摇球报不认识的动作 | 原脚本把 shot 送给了动作解释器。核对真实时间线中最后一个标记的名称，执行全部前置动作后检查球场可见并截图。只测组件演示的摇动输入，未验实机传感器及恢复结算。 |
| 五次 page.screenshot 超时 | 均在字体就绪后的答错帧。纸本 366 选图和分类、320 选图，星尘 366 连线、430 选图。新版只补这五帧。用 Java 整题记录重放，选图在文字 PICK 选项上配仓库样图，保留原 ID、次序与判定。按 200 ms 分段推进并读回 WebGL 像素，不改 30 秒截图时限。旧日志不足以证明超时根因。 |

## 布局量测

| 纸本视口 | 阿蓬画布下沿 | 继续上沿 |
| --- | ---: | ---: |
| 366×814 | 707.52 | 718 |
| 320×712 | 605.52 | 616 |
| 430×932 | 825.52 | 836 |

单位为 CSS px。组件测试从最终变换和画布尺寸计算外框，浏览器另用透明度像素核验。上方按 47、下方按 34 留位。后端依据是仓内 Java 回归记录，本次未启动服务或执行在线判题。

## 阿蓬长气泡遮挡

[第一轮浏览器 7/8](https://github.com/XXsocietyee/chengyin/actions/runs/53081806420/job/164373570688) 用包内阿蓬复测，366 和 320 的「继续」重叠均为 0，原 `quiz-long` 的默认长气泡却分别覆盖了 77、61 个 alpha 至少为 140 的采样点。已在 `9c09ed14f` 先写明计划，只改 `pages/playrun/components/run-pet/bubble.js` 的默认多行侧气泡与宠物之间的间距。保留单行、显式指定的气泡位置和字样，不改 `pages/play/index.wxml` 或 `index.wxss`。

- `9c09ed14f` 的外框断言改前失败。`51245b6a8` 把默认多行偏移从 118 调至 134，外框断言与包内站姿通过。
- [第二轮动作图](https://github.com/XXsocietyee/chengyin/actions/runs/53083411392/job/164378596867) 暴露了站姿没覆盖的问题。两套外观三档宽度的阿蓬各有 9 个采样点被挡，其他四宠为 0。同轮 `measure/dom.test.js` 在 5348 屏里发现 9 屏不合格，360 宽、1.3 倍字的答错气泡离左边仅 9.3 px。
- `8ded43b15` 增加大字边距回归，改前失败。多行偏移现在按剩余宽度计算，最多 144，给测量与渲染的字宽差预留 4.5%。不改变字号、行数、动画和判定阈值。

## 验证范围

- 本地 Node 两组分别 134、63 项通过，共 197 项，0 跳过。覆盖直接引用 bubble.js 的用例和静态依赖它的测试，包括 run-pet、run-pet-mode、run-ground、run-duel、答题、故事及页面避让。题壳生成件与源码一致，题壳、宠物、摇球三个场景构建无报错。
- [第一轮](https://github.com/XXsocietyee/chengyin/actions/runs/53081806420) 合跑三档结算时到达单文件 240 秒上限。此后按已有分片规则每档独立运行，未延长任何时限。只派 `ci.yml` 的 `selected_jobs=playrun`。
- 复核脚本在 `chengyinhub-xcx/tests/playrun/p3a-look` 内。在仓库根运行 `node --test chengyinhub-xcx/tests/playrun/p3a-look/paper-366.test.js` 可单测纸本结算。浏览器采用 Playwright 1.62.0 自带的 chrome-headless-shell。五宠动作图来自 P3a 使用的同仓公开版本 `03691b752`。其他场景使用包内阿蓬断网站姿。
- 本轮没有目检结论。现有 playrun 作业将 PNG 写入托管机临时目录，未归档。旧截图包仅取得引用。设备上还需复看字体、气泡与跳动的边界，检查安全区、摇动手感、湿地缺图时的开局以及弱网加载后选图反馈。真实在线判题与真机传感器未测。

## 最后一轮

[托管机 playrun，代码 8ded43b15](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771)。下面的“过”仅指自动断言，截图时长为 page.screenshot 一次调用所用时间。

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 湿地贴图 | 过 | 本地 `p4b-1231/ground.test.js` 四套资源选择通过。开局画面未目检。 |
| 五宠动作图 | 过 | [30 帧](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405305) 均读到有效像素，遮挡为 0，无裁字或越界。阿蓬每帧 29554 个有效点。 |
| 大字 | 过 | [四套外观、四档宽度、两档字](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405318) 及字宽低估测试通过。 |
| 包内站姿、摇球 | 过 | [站姿 6 帧、球场 12 帧](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405312) 均完成，两套外观三档宽度均覆盖。 |
| 答错截图超时 | 过 | [纸本 366 选图 107 ms、分类 83 ms](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405321)，[纸本 320 选图 155 ms、星尘 430 选图 58 ms](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405340)，[星尘 366 连线 86 ms](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405318)。未复现超时，不据此判定旧版根因。 |
| 纸本选择题结算 | 过 | [366](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405301)、[320](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405367)、[430](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405312) 均检测到宠物，继续按钮可用，`pet: 0`、`bad: []`。366 的有效像素下沿约 698.15 px，按钮上沿 718 px。 |

合计 56 次截图调用成功。没有把截图成功当成画面目检通过。

### 其他线仍需核对

整轮 playrun 不过，20 个分片有 4 个失败。以下文件第一轮改气泡前就有失败，本线未改。

- [guard/rules.test.js:74](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405346) 检查开题时故事滚动的绑定。
- [slow-net/dice.test.js:32](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405337) 返回后断网和慢回话两项。
- [q-guard/submission.test.js:140](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405278) 四套外观选图缺图时的文字回退。上表选图答错用完整样图，不能覆盖这一项。
- [freeze-1231/webview-frames.test.js:87、98](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405321) 本轮拼字录像中断，选图和拼字重置时确认键残留。

前两轮失败的 [q-stuck/end.test.js:24](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405268) 章底重铺在最后一轮通过，未改。
