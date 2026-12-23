# 组件单独截图

```sh
cd chengyinhub-xcx
npm i --no-save playwright && npx playwright install chromium     # 云端第一次
node scripts/dice-shot/shot.js pages/playrun/components/run-die --out /tmp/die            # 四套主题，默认配色
node scripts/dice-shot/shot.js pages/playrun/components/run-die --pal all --scene roll --at 0,600,1800
node scripts/dice-shot/shot.js <目录> --reduced --size 320x568 --pet mian
node scripts/dice-shot/shot.js <目录> --html /tmp/a.html                                  # 没有浏览器时只出网页
```

组件目录里放 `demo.js`：

```js
module.exports = {
  scenes: {
    roll: {
      at: [0, 600, 1800],                    // 截哪几个时刻（毫秒）
      mount(env) {                           // 可以是 async
        const cv = env.canvas(300, 300, 45, 200);   // 宽 高 左 上；要 webgl 就自己 getContext('webgl')
        const die = makeDie({ canvas: cv, clock: env.clock, skin: env.skin });
        die.throw(17);
        env.text('17', 'left:0;right:0;top:540px;text-align:center');
        return { free: () => die.free() };
      },
    },
  },
};
```

`env`：`W H dpr look pal pet reduced clock skin root canvas() text()`。时间由 `env.clock` 走，截图用假时钟，每次结果一样。
绘制代码不许碰 `wx`；`demo.js` 只引用相对路径。demo 和 test 不进小程序包。
