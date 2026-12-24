'use strict'
const { RUN } = require('../../../../../chengyinhub-xcx/pages/playrun/components/run-ball/demo.js')
const { PET_BASE } = require('../../../../../chengyinhub-xcx/pages/playrun/skins/assets-manifest.js')
// 宠物图：把 dice/pet-art 的 <宠物>/<动作>.webp 改名成 <动作>@small.webp，由截图脚本挂到 /__pets/，不进仓库
const lines = ['那天的雨下得很慢，巷子里只剩一盏灯还亮着。', '柜台上放着一把没人来取的伞，伞柄上缠着一圈旧红线。', '你把它拿起来，听见里面有东西轻轻响了一下。']
const assets = { [PET_BASE]: '/__pets/' }
const ball = (run, more) => ({ component: true, assets, props: { ball: run, lines: [], petMode: 'ball', ...more } })
const feel = (type, k, from, to, more) => ({ component: true, assets, props: { lines, feel: { event: { id: type + k + from, type, k, from, to }, ...more } } })
module.exports = { scenes: {
  hp: ball(RUN.hp), sta: ball(RUN.sta), all: ball(RUN.all), max: ball(RUN.max), one: ball(RUN.one), still: ball(RUN.hp, { reduced: true }), marks: ball(RUN.hp, { data: { marks: { bad: 3, ok: 0.5 } } }),
  lose: feel('lose', 'hp', 3, 2), last: feel('lose', 'hp', 2, 1), gone: feel('lose', 'hp', 1, 0), star: feel('gain', 'luck', 2, 3), nova: feel('nova'),
} }
