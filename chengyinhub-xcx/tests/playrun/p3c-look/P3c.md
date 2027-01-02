# P3c 星尘与纸本复核记录

基线为 webview 的 `e246e07e1`，包含 `6227497fe`。本线在云环境中断超过 45 分钟后按约交报告。仅提交这份记录，未合并分支、复制工作流、改动页面或派发检查。

## 核对范围

读取了 [P3a 的五个脚本](https://github.com/XXsocietyee/chengyin/tree/e114b7e5f/chengyinhub-xcx/tests/playrun/p3a-look) 和 [四份作业日志](https://github.com/XXsocietyee/chengyin/actions/runs/52994836770)。两个开局作业都在出图前退出。两组题面作业取消前保留了[纸本](https://github.com/XXsocietyee/chengyin/actions/runs/52994836770/artifacts/18342559215)和[星尘](https://github.com/XXsocietyee/chengyin/actions/runs/52994836770/artifacts/18343711240)的部分截图。连接器取得 ZIP 引用，工作区下载返回 403，未解包目检。

并行的 [P3d](https://github.com/XXsocietyee/chengyin/blob/feature/dice-1231-P3d-look/chengyinhub-xcx/tests/playrun/p3a-look/P3d.md) 从相同基线开出，承接了同一套脚本并修改了 `pages/playrun/components/run-pet/bubble.js`。下表引用其已有日志，区分基线与并行线。P3c 未重跑或重复提交这些改动。

| P3a 问题 | 核对结果 |
| --- | --- |
| 纸本 366×814 选择题结算时阿蓬压“继续”6.4 px | 旧场景未传 modern。P3d 用新版站位的像素断言在 [366](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405301)、[320](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405367)、[430](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405312) 测得重叠均为 0。旧站位未验。 |
| 两套开局缺少 wet.png | 基线源码核对过。scene-pic 中两套 wet 都为 0，run-ground/scene.js 的 wetPic 在取图前已返回 null。未补拍开局。 |
| 五宠读像素时报 getContext 错误 | 旧脚本直接读外壳。并行线改为读取实际画布后发现了独立的长气泡遮挡，见下。 |
| 体力归零、摇着报不认识 shot 动作 | 旧脚本把拍照标记传给动作执行器。P3d 分开处理后，[两套三档共 12 帧](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405312) 有截图记录。未验传感器。 |
| 五次答错截图超时 | P3d 的[纸本 366 选图和分类](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405321)、[纸本 320 和星尘 430 选图](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405340)、[星尘 366 连线](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405318)分别用时 107、83、155、58、86 ms。旧超时原因未定。纸本 366 所在作业另有 WebView 进退、滚动复位失败，不能报整组通过。 |

## 仍需收口

- **不过，基线阿蓬长气泡遮挡。** [产品修改前的记录](https://github.com/XXsocietyee/chengyin/actions/runs/53081806420/job/164373570688)显示纸本 366、320 分别遮住 77、61 个采样点。P3d 修订后，[五宠两套三档 30 帧](https://github.com/XXsocietyee/chengyin/actions/runs/53084950771/job/164383405305)均有有效像素且遮挡为 0。修订仅在并行线上，P3c 未改共享组件。
- **没测，画面验收。** 本线未能安装配套的 chrome-headless-shell，未执行本地浏览器、单测或后端判题，未补拍。并行线的自动断言不能替代目检。
- 真机仍需看三档安全区、系统大字、宠物跳动与气泡边缘、继续按钮可点范围、开局及答错反馈，验证摇动输入与体力归零后的恢复。
