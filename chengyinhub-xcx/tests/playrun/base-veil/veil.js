'use strict'
// 在浏览器里跑真的 story-veil/model.js：烘那张图，摆法读 index.wxss。给出图和测试用，不是真机。
const fs = require('node:fs'), path = require('node:path'), X = path.join(__dirname, '../../..'), D = path.join(X, 'pages/playrun/components/story-veil')
const { bundle } = require(path.join(X, 'scripts/dice-shot/bundle.js')), CSS = fs.readFileSync(path.join(D, 'index.wxss'), 'utf8'), { skin } = require(path.join(X, 'pages/playrun/skins/index.js'))
const SRC = bundle(path.join(D, 'model.js'), 'VEIL')
/** 盖到 host 上；没有底图就一条渐变。回盖了几个节点 */
const put = (p, { edge, H, look, pal, img, host }) => p.evaluate(async ([src, css, e, H, look, bg, img, host]) => {
  if (!window.VEIL) (0, eval)(src)
  let st = VEIL.fade(bg, e, H)
  if (img) { const im = new Image(); await new Promise((r) => { im.onload = r; im.src = img }); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; VEIL.cut(c, im, e, H, look === 'paper'); window.CUT = c; st = 'background-image:url(' + c.toDataURL('image/png') + ')' }
  const v = document.createElement('div'); v.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;z-index:3'; v.innerHTML = '<style>' + css + '</style><div class="sv"><div class="sv__e ' + (img ? 'sv__i ' + (look === 'paper' ? 'is-paper' : '') : '') + '" style="' + st + '"></div></div>'
  document.querySelector(host || 'body').append(v); await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); return v.querySelectorAll('.sv *').length
}, [SRC, CSS, edge, H, look, skin(look, pal || 'default').bg, img || '', host || ''])
module.exports = { put }
