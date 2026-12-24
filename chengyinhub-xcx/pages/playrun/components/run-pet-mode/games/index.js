/* 小游戏的框架。每个玩法一个文件 games/<代号>.js，导出：
     { id, start(o), input(state, ev), step(state, ms), view(state) }
   全是纯函数：不碰 wx，不改传进来的 state，同一个种子和同一串输入，结果一样。node 里能把一局玩完。

   start(o)   o = {seed, w, h, lv, leg, reduced}。w h 是组件宽高（css px），lv 难度从 0 起，leg 见 ../leg.js
   input      ev = {type:'down'|'move'|'up'|'cancel', x, y, t}  x y 是组件里的 css px，t 毫秒（可不给）
                 | {type:'btn'}  点了 view.btn      | {type:'hold', on}  按住 / 松开 view.btn（btn.hold 时）
   step       过了 ms 毫秒
   state.over 没完是 null，完了是 {win}。没有时限：不玩就停在示范，等多久都不完。完了以后 input / step 原样返回
   view       {
     pet:    {act:'idle'} 或 {pose:['cheer', 5]}，加 pos:{x, near}、flip、n（n 变了就重放一遍）。hide:true 不画
     things: [{id, img:'o:clock', text?, x, near, scale, wide, lift, rot, alpha, shadow, bump, mv}]   mv：对它做了什么，见 ../move.js
             img：o: 立着的，p: 缺的那块，c: 纸，x: 球、水滴和现画的（../sprites.js）。scale 高、wide 宽、lift 离地，都以「站在同一处的宠物身高」为 1
     prog:   {n, of, him?}   bar: 0～1   btn: {text, hold?}
     hint:   现在该做什么的示范 {kind:'turn'|'tap'|'up'|'side', at:[{x, near, lift, far}], u, still, rise}，没有就是 null。rise：箭头一遍往上走多少像素
     marks:  敲的那一排长短    dial: 正点的表盘    finder: true 取景框
     over, fx: [{i, k:'feel'|'say'|'hop'|'squash'|'lean'|'puff'|'ring'|'flash', …}]   i 只增不减，组件演过的不再演
   }
   公用的底子在 _kit.js，用 kit.define(id, {init, on, input, step, view}) 包一下就是上面的样子；不用它自己写也行。
   文件还没有的玩法不登记，入口就不出现。 */
const load = (name, f) => { try { return f(); } catch (e) { const m = String(e && e.message || e); if (m.indexOf("'./" + name) >= 0 || m.indexOf('games/' + name + '.js') >= 0) return null; throw e; } };
const G = {};
[
  load('turn', () => require('./turn.js')), load('code', () => require('./code.js')), load('strike', () => require('./strike.js')),
  load('catch', () => require('./catch.js')), load('hide', () => require('./hide.js')), load('toss', () => require('./toss.js')),
  /* 下面八个由 M4-d 写，文件到了自己就亮 */
  load('hop', () => require('./hop.js')), load('pose', () => require('./pose.js')), load('fit', () => require('./fit.js')), load('light', () => require('./light.js')),
  load('watch', () => require('./watch.js')), load('dice', () => require('./dice.js')), load('d20', () => require('./d20.js')), load('ask', () => require('./ask.js'))
].forEach(g => { if (g && g.id) G[g.id] = g; });
const has = id => !!G[id], get = id => G[id] || null, list = () => Object.keys(G);
/* 这一段能不能玩：有代号、有文件；玩法自己说不行（例如 ask 没有传句子）也不出入口 */
const can = leg => { const g = leg && G[leg.play]; return !!(g && (!g.can || g.can(leg))); };
module.exports = { has, get, list, can };
