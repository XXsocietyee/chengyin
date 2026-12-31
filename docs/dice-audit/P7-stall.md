# P7 · Skyline 停帧排查

## 修改边界（动手前记录）

仅处理小程序画布和原生组件的生命周期。共享区预计涉及 `pages/playrun/components/run-pet` 的停画、截图回调和节点清理，以及必要时 `pages/play/index.wxml`、`index.wxss` 的挂载条件和隐藏方式。保持原来的画面、时间常量和判题链。遮罩、锁、业务状态和《圣诞颂歌》交给原负责人。**合并前移除仅用于此分支的 .github/workflows/line-1231.yml**。

## 证据范围

据甲组描述，07:55:50.6 选图答对后 ready 与停帧重合，脚本仍有心跳，查询 done 停在 91，两张地图均为 0。线程快照只说明采样时 UI 和 raster 睡眠、GL 和 JS 线程有活动，无法定位具体画布、等待对象或因果。Surface.release 警告、PSS 和 GL 用量也不能单独证明泄漏或死锁。云端没有手机和原始快照。下文把代码中能复现的时序缺口与引擎假设分开。

## 微信资料核对

- [基础库日志](https://developers.weixin.qq.com/miniprogram/dev/framework/release) 3.18.3（2026-12-04）列插件菜单、鸿蒙录音、横屏窗口信息，未列此类停帧。应另记 wx.getSkylineInfo 的引擎版本、微信客户端、机型和系统。
- [Skyline 引擎日志](https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/changelog.html) 0.9.8 修复 display none 的 Canvas Node 查询不回，0.9.10 修复 canvas 布局完成回调不触发，1.2.0 修复 snapshot 部分渲染异常，1.4.14 修复移除子组件可能崩溃。1.4.22 的手势返回卡死和 1.4.24 的 swiper transformer 卡死各有特定条件。不能把历史记录直接套在这次故障上。
- [canvas](https://developers.weixin.qq.com/miniprogram/dev/component/canvas.html) 的 WebGL 从 2.7.0、2D 从 2.9.0 支持，官方建议 WebGL 真机预览。[toDataURL](https://developers.weixin.qq.com/miniprogram/dev/api/canvas/Canvas.toDataURL.html) 从 2.11.0 支持，同步返回字符串。[canvasToTempFilePath](https://developers.weixin.qq.com/miniprogram/dev/api/canvas/wx.canvasToTempFilePath.html) 是异步导出，旧接口应在 draw 回调中调用。[1.7.0](https://developers.weixin.qq.com/miniprogram/dev/framework/release/v1.html) 记录不可见时导出失败和 crash，[2.12.2、2.17.0](https://developers.weixin.qq.com/miniprogram/dev/framework/release/v2.html) 也记录不可见时导出失败。
- [snapshot](https://developers.weixin.qq.com/miniprogram/dev/component/snapshot.html) 从 3.0.1 支持，离屏可移出屏幕，不可用 display:none 或 visibility:hidden 导出。picture 模式冻结子树。它与 Canvas 导出是两套接口。
- 开放社区有 [华为 P10 导出 create bitmap failed](https://developers.weixin.qq.com/community/develop/doc/000ee6527b8b58b7a5abe99925b000) 和 [小游戏 WebGL drawElements 闪退](https://developers.weixin.qq.com/community/develop/article/doc/000ac6fc7f44800bc7bfee0bd56c13) 个案。前者是导出失败，后者是小游戏崩溃。未找到能核实 3.18.3 上 WebGL、toDataURL、snapshot 或临时文件导出导致本例整页停帧的官方结论。两帧间隔是待验证的工程假设。
