'use strict'
// 合计金额逐位翻:把新旧两串金额右对齐成列,变了的那几位才动。
// ¥ 钉在最左不动;位数变少时多出来的高位收窄消失(¥128 → ¥39 里的「1」)。
// 纯函数,不碰 wx:页面拿去 setData,单测直接跑。

const STAGGER_MS = 45
const COL_MS = 420

function splitAmount(text) {
  const s = String(text == null ? '' : text)
  const at = s.indexOf('¥')
  return at < 0 ? { head: '', digits: s.split('') } : { head: s.slice(0, at + 1), digits: s.slice(at + 1).split('') }
}

/**
 * @returns {{cols: Array<{k:string,o:string,n:string,cls:string,d:number}>, ms:number}}
 *   cls: '' 不动 / 'chg' 换数字 / 'gone' 这一位消失 / 'add' 多出一位(o 里放的就是新数字);
 *   d 是这一列的起跑延迟;ms 是整段翻完的时长
 */
function buildRoll(fromText, toText) {
  const a = splitAmount(fromText), b = splitAmount(toText)
  const len = Math.max(a.digits.length, b.digits.length)
  const ad = a.digits.slice(), bd = b.digits.slice()
  while (ad.length < len) ad.unshift('')
  while (bd.length < len) bd.unshift('')
  const cols = []
  let moved = 0
  const push = (o, n) => {
    const cls = o === n ? '' : (n === '' ? 'gone' : (o === '' ? 'add' : 'chg'))
    cols.push({ k: 'c' + cols.length, o: cls === 'add' ? n : o, n: cls === 'chg' ? n : '', cls, d: cls ? moved++ * STAGGER_MS : 0 })
  }
  if (a.head || b.head) push(a.head, b.head)
  for (let i = 0; i < len; i++) push(ad[i], bd[i])
  return { cols, ms: moved ? COL_MS + (moved - 1) * STAGGER_MS + 60 : 0 }
}

/**
 * 位数变了的时候,剩下的数字要让位 / 补位。宽度过渡每帧都要重排,所以改成量一次列宽、全用位移:
 *   · 消失的那一列原地淡出,它右边的列一起左移它的宽度;
 *   · 多出来的那一列脱离文档流、淡入在它的最终位置,右边的列从「还没让位」移到「让好位」。
 * @param {Array} cols buildRoll 的列
 * @param {number[]} widths 每列渲染出来的宽度(px),与 cols 一一对应
 * @returns {Array} 带 x0(起点位移)与 x(终点位移)的列,单位 px
 */
function place(cols, widths) {
  let gone = 0, add = 0, kept = 0
  return cols.map((c, i) => {
    const w = Number(widths[i]) || 0
    let x0 = 0, x = 0
    if (c.cls === 'add') {
      // 绝对定位在行首,直接放到最终位置:它左边所有「最后还在」的列宽之和
      x0 = x = kept
      add += w
      kept += w
    } else {
      x0 = 0            // 起点:多出来的列不占位,所以谁也不用动
      x = add - gone    // 终点:给多出来的列让位,或补上消失的列留下的空
      if (c.cls === 'gone') gone += w
      else kept += w
    }
    return Object.assign({}, c, { x0: Math.round(x0 * 100) / 100, x: Math.round(x * 100) / 100 })
  })
}

module.exports = { buildRoll, place, STAGGER_MS, COL_MS }
