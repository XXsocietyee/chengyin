'use strict'
/**
 * 阅读面效果的构建期开关(routes16-1219 perf 第三轮,真机 A/B 用)。把名字写进 off 就关掉那一项,off: [] = 现状。
 *   hero   章节图随滚动 / 陀螺仪的 3D 倾斜与视差(story-lines.wxs heroes)
 *   lines  星尘外观逐段渐隐下沉(story-lines.wxs lines)
 *   wfx    字后漂浮物(.wfx 不挂载,不跑每帧)
 *   tilt   陀螺仪倾斜(tilt.js 不开传感器)
 *   textfx 逐字 / 打字 / 解码等正文文字动效(play-look _textFx 不给 fx,正文直接整段显示)
 *   blur   阅读面与顶栏上的 backdrop-filter 毛玻璃(flow.wxss .pf-off-blur)
 *   hud    读的时候罗盘朝向 / 距离读数的实时刷新(play-topbar 不开罗盘、flow-walk 阅读面不刷读数)
 *   radar  左上雷达(停在罗盘,不画雷达图、不挂原生小地图)
 *   bgfx   外观背景的动的那层(远景画布每帧绘制、背景层跟字滚、街景视频)
 *   cards  卡片阴影 / 立体(flow.wxss .pf-off-cards)
 */
module.exports = { off: [] }

const off = module.exports.off
const NAMES = ['hero', 'lines', 'wfx', 'tilt', 'textfx', 'blur', 'hud', 'radar', 'bgfx', 'cards']
const pf = {}
NAMES.forEach((n) => { if (off.indexOf(n) >= 0) pf[n] = true })
module.exports.has = (n) => pf[n] === true
/** 页面 data:pf = {名字: true}(模板条件)、pfOff = ',a,b,'(给 wxs 读 dataset)、pfCls = 根节点类 */
module.exports.data = { pf, pfOff: ',' + NAMES.filter((n) => pf[n]).join(',') + ',', pfCls: ['blur', 'cards'].filter((n) => pf[n]).map((n) => 'pf-off-' + n).join(' ') }
