# 星尘、纸本复核

从 webview 的 `e246e07e1` 开线，已包含 `6227497fe`。只取 P3a 的五个走查脚本。未改画面、文案、组件、页面或工作流。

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

## 共享文件改前记录

[第一轮浏览器 7/8](https://github.com/XXsocietyee/chengyin/actions/runs/53081806420/job/164373570688) 用包内阿蓬复测，366 和 320 的「继续」重叠均为 0，原 `quiz-long` 的默认长气泡却分别覆盖了 77、61 个 alpha 至少为 140 的采样点。计划只改 `pages/playrun/components/run-pet/bubble.js` 的默认多行侧气泡与宠物之间的间距。保留单行、显式指定的气泡位置和字样，不改 `pages/play/index.wxml` 或 `index.wxss`。
