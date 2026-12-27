'use strict'
// 游戏页的 index.wxml，把单放一个文件的几块放回原来的位置，测试照整页看
const fs = require('fs')
const path = require('path')
const DIR = path.join(__dirname, '../../pages/play')
const one = (f) => fs.readFileSync(path.join(DIR, f), 'utf8')
const playWxml = () => {
  const withIncludes = ['play-tools.wxml', 'dice-top.wxml'].reduce((s, f) => {
    const tag = '<include src="' + f + '" />'; if (!s.includes(tag)) throw new Error('index.wxml 里没有 ' + tag)
    return s.replace(tag, () => one(f))
  }, one('index.wxml'))
  return withIncludes.replace(/<import src="([^"]+)"\s*\/>/g, (_, f) => one(f))
}
/** 包一层测试自己的 read：读到游戏页就给整页 */
const whole = (read) => (p, ...a) => (p === 'pages/play/index.wxml' ? playWxml() : read(p, ...a))
module.exports = { playWxml, whole }
