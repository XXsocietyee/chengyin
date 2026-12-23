# run-feel 对照表
小程序路径相对 `components/run-feel/`。

| 元素 | 原型 | 小程序 | 做到没有，差在哪 |
|---|---|---|---|
| 图：一排心、星，只在变的时候出来 | `feel.js:27`、`run.css:43` | `index.wxml` `.rf__row` | 做到，自己避开胶囊 |
| 动效：排从上面滑进来、完了淡掉 | `feel.js:27-28` | `rf-in-* rf__row--bye` | 做到 |
| 动效：剩一颗一直跳，做完才停 | `feel.js:35,55`、`run.css:44` | `rf-beat`、`over` | 做到 |
| 动效：红边闪一下 | `feel.js:31`、`run.css:45` | `.rf__hit` | 做到 |
| 动效：题目抖一下 | `feel.js:31` | 发 `stage shake` | 组件碰不到题目，要题目接 |
| 动效：题目的字让开 | `feel.js:39`、`run.css:47` | 发 `stage dim` | 同上 |
| 动效：心从排里飞出来变大 | `feel.js:37` | `engine/plan.js` | 做到，等的时间 330 压到 160 |
| 图：四种材料碎掉 | `feel.js:13-16` | `engine/draw.js` `MAT` | 做到。1150～1500 压到 1000～1200，动作不少 |
| 动效：得到是倒着放，落回那一排、弹一下 | `feel.js:42-45` | `plan` | 做到 |
| 图：二十道光 | `feel.js:48` | `nova` | 做到。掷骰画面归 run-win，这里不画 |
| 图形的点 | `feel.js:8` | `run-ball/engine/shape.js` | 做到，和恢复球用同一份 |
| 颜色：心红、星绿、城市荧光绿 | `feel.js:5,25` | `engine/tone.js` | 做到。和底色不到 3:1 才压深一点：旧纸上的红比原型深 |
| 颜色：句号那版选择题跟着题目的字 | `feel.js:25` | `data.tint / bg` | 做到，浅底也 ≥ 3:1 |
| 状态：不在题里也能碎 | `feel.js:34` | `lose` | 都带那一排 |
| 一次掉几颗、接连掉 | 原型会重叠 | `engine/player.js` | 排队，一颗接一颗 |
| 震动：掉一颗 | `feel.js:34` | `feel loss` | 做到 |
| 震动：心裂开 | `feel.js:39` | `feel crack` | 做到 |
| 震动：得到 | `feel.js:43` | `feel gain` | 做到 |
| 震动：只剩一颗 | 原型不震 | `feel last` | 震动表里有，发了 |
| 减弱动态 | `feel.js:31,36,44,48` | `reduced` | 做到，不开画布 |
| 读屏：生命还剩 N | `feel.js:35,43` | `aria-live` | 做到，**未在真机听过** |
| 声音：no lose gain ok ok2 | `feel.js:34,39,43,55` | — | 先不做 |

用时：掉一颗 1392～1584 毫秒，得一颗 912～1040，二十道光 896。
