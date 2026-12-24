# 小游戏怎么写

```
小游戏的框架。每个玩法一个文件 games/<代号>.js，导出：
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
  hint:   现在该做什么的示范 {kind:'turn'|'tap'|'up'|'side', at:[{x, near, lift, far, sway}], u, ms, still, rise}，没有就是 null。一进来一次、五秒没动再一次，最多两次；之后 still，留一个不动的样子；碰过就再也不出。u 是这一遍走到哪、ms 是一遍多久，sway 是左右箭头往一边走多少像素，rise 是往上的箭头一遍走多少像素
  dial: 正点的表盘    finder: true 取景框
  over, fx: [{i, k:'feel'|'say'|'hop'|'squash'|'lean'|'puff'|'ring'|'flash', …}]   i 只增不减，组件演过的不再演
}
落定不晃：选了、松手以后东西一次到位，0.35 秒停死，停了一点不动；不许拿 Math.sin 抖左右。往一个数靠用 kit.near，它会对齐停死。
公用的底子在 _kit.js，用 kit.define(id, {init, on, input, step, view}) 包一下就是上面的样子；不用它自己写也行。
```
