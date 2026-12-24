# M4-l 网页对照表：四种地面和地上的东西

网页在 `proto/dice-run` 的 `proto/run/site/`，小程序在 `chengyinhub-xcx/pages/playrun/components/`。对比图在 `../shots/m4-l-*.jpg`，上网页、下小程序，同一个假时钟，390×844。宠物是网页自带的阿蓬图；另外四只没验。

| 网页元素 | 出处 | 小程序文件 | 做到没有 | 差在哪 |
|---|---|---|---|---|
| 木头人、数秒、比大小的数：影子、石板倒影、躺久了褪色 | play3d.js:20、:24、:124 | run-pet-mode/words.js:49-50、:47 | 组长已做 | 原来没有，这次合并进来的；小游戏里的画面按任务书没对 |
| 只有字的站（剪刀）的影子、倒影 | play3d.js:20、:24 | index.js `scene` | 没接 | 现在还是网页字加一条椭圆影。改法在下面，接上 `words.js` 就有；字比网页正一点（网页斜 .3 弧度），远处不发雾 |
| 远处发雾 | play3d.js:34 | run-ground/things.js `haze`、fx.js `fog` | 做到 | 原来没有。按 70～300 往天色里掺，和网页同一条曲线 |
| 地面远处化进天色 | play3d.js:28 `far`、`al` | run-ground/ground.js `land` | 做到 | 逐段平均色：纸、石板差 3.3 以内，雪差 3 以内，只有雪地 600～700 那一段差 7.8，是起伏的花纹不同 |
| 纸的折痕、纤维，石板颗粒 | play3d.js:28 | ground.js `PLEAT`、`landJob` | 做到 | 哪块石板深、哪里起伏和网页不是同一张 |
| 空中飘的 | play3d.js:45、:134 | fx.js `high` | 做到 | 多少、快慢、大小同一套算法；雪地十次平均的亮度差 1%。位置是随机的，对不上同一颗 |
| 星空 | play3d.js:38、:122 | fx.js `stars` | 做到 | 原来没算雾，星星多又亮；现在平均一屏七颗亮的。每颗的位置随机 |
| 雪地闪点 | play3d.js:28 | fx.js `low` | 差一点 | 淡出曲线照网页；只在连续图里看过，没有单独量 |
| 脚印 | play3d.js:44、:73、:135 | fx.js `walked`、`low` | 做到 | 走完以后留下的脚印和网页落在同一处；横着走的左右脚只有测试，没并排 |
| 跑起来扬的尘 | play3d.js:46、:73、:136 | fx.js `puff`；生成在 scene.js | 差 | 一团的样子一样；网页一步一团，这里大约少四成。改法在下面 |
| 走路时镜头起伏 | play3d.js:123 | scene.js `bob` | 差 | 网页连宠物和大件一起动，近处最多 6 像素；这里只有地面动，最多 2 像素。没给改法 |
| 走路时宠物和镜头谁先谁后 | play3d.js:72、:123 | scene.js `spot`、`frame` | 差得多 | 网页宠物先跑过去，镜头跟上来；这里镜头先走，宠物贴到最前面大一圈，约 1 秒。改法在下面，试过每个时刻差 0.4 以内 |
| 太空里镜头慢慢浮 | play3d.js:123 | fx.js `sway` | 做到一半 | 脚印、星尘跟着动了；大件还差，改法在下面 |
| 脚下影子 | play3d.js:43、:133 | fx.js `shadow` | 做到 | 宠物的只看过，没量 |
| 大件影子的宽、深、浓淡 | play3d.js:122 | things.js `shadows`、run-pet-mode/things.js `O` | 做到 | 宽 .98～1.08，深 .98～1.09，浓 1.00～1.01 |
| 大件影子的左右 | play3d.js:122 | things.js `shadows` 第三个数 | 差 | 十四件偏 2.4～8.8 像素，电报机 36.7。要 index.js 改一行；改完都在 2 以内 |
| 大件颜色 | props.js | `tools/run-assets/pet-props` | 差一点 | 平的地方中位差 1～4；六以内的占比：电报机约 64%，印章 72～86%，机器人 77～79%，保险柜 74～83%，其余 84% 以上（太空里路牌 72%） |
| 大件位置 | play3d.js:62 | run-pet-mode/things.js `SEAT` | 大半做到 | 22 件里 14 件四边都在 2 像素以内；石柱、电表、收音机、保险柜 3.3，大钟、印章 4，木箱 11，电报机 16。太空里要等镜头浮那一行 |
| 大件朝向 | play3d.js:62 | `tools/run-assets/pet-props/export.js` | 差 | 导图的镜头离得远、放得平，还多斜 .05 弧度，所以看得到右侧面、看不到顶面，这是上面两行剩下那些差的来源。要用网页那个镜头（离 27、高 9.6、东西偏右 2.4、斜 .3）重导，再删掉 `SEAT`。没试 |
| 会动的 15 件 | props.js `run` `tick` `hit` `open` `lift` | run-pet-mode/move.js | 做到 | 每件 6 帧并排看过。改了摇把、路牌、电表红点、机器人钥匙、放映机的光；路牌转过来没有近大远小的梯形，机器人胳膊摆得小一点 |
| 收音机红针没转过时的位置 | props.js `radio` | move.js | 没照 | 网页第一次转之前红针停在刻度盘外面的木头上，像是漏写；这里停在刻度盘中间 |
| 唱片上的小白条 | 网页没有 | move.js `shine` | 小程序多的 | 只在转的时候出来，看得出在转 |
| 减弱动态 | `RM()` | 全部 | 做到 | 纸和太空，第 3、4 秒的画面一个点都不差；石板、雪没验 |

## 给组长：`scene.js` 和 `run-pet-mode/index.js` 要改的几行

这两个文件不归我，没有动。下面的改法在副本上试过：`comp.test.js`、`scene.test.js` 全过，对比图是 `m4-l-fix-road.jpg`、`m4-l-fix-word.jpg`。存成文件后用 `git apply --unidiff-zero` 可以直接打上。

```diff
diff --git a/chengyinhub-xcx/pages/playrun/components/run-ground/scene.js b/chengyinhub-xcx/pages/playrun/components/run-ground/scene.js
index 91d930dd..f12ef1dd 100644
--- a/chengyinhub-xcx/pages/playrun/components/run-ground/scene.js
+++ b/chengyinhub-xcx/pages/playrun/components/run-ground/scene.js
@@ -48 +48 @@ function createScene(o) {
-  function spot() { const p = mover.at(); if (!lag) return p; const q = L.toLand(v, p), d = Math.max(6, q.d - lag); return L.toPos(v, { X: q.X, d }); }
+  function spot() { const p = mover.at(), ahead = cam.to - cam.s; if (!lag && !ahead) return p; const q = L.toLand(v, p), d = Math.max(6, q.d + ahead - lag); return L.toPos(v, { X: q.X, d }); }
@@ -119,2 +119,2 @@ function createScene(o) {
-    if (cam.to !== cam.s) { const d = cam.to - cam.s, ds = reduced || d < .02 ? d : d * (1 - Math.exp(-dt * 1.9)); cam.s += ds; if (!reduced) lag += ds; }
-    if (lag) { lagV += (Math.min(Math.max(20, lag * 2.6), lag * 3.4 + 1) - lagV) * (1 - Math.exp(-dt * 7)); lag = Math.max(0, lag - lagV * dt); if (lag < .05 && cam.to === cam.s) { lag = lagV = 0; if (/^walk/.test(actor.want || '') && !mover.moving) actor.act('idle'); } }
+    if (cam.to !== cam.s) { const d = cam.to - cam.s, ds = reduced || d < .02 ? d : d * (1 - Math.exp(-dt * 1.9)); cam.s += ds; }
+    if (lag) { lagV += (Math.min(Math.max(20, lag * 2.6), lag * 3.4 + 1) - lagV) * (1 - Math.exp(-dt * 7)); lag = Math.max(0, lag - lagV * dt); if (lag < .4) { lag = lagV = 0; if (/^walk/.test(actor.want || '') && !mover.moving) actor.act('idle'); } }
@@ -124 +124 @@ function createScene(o) {
-    if (was && !away && !reduced) { const dx = q.X - was.X, ds = q.s - was.s, L0 = Math.hypot(dx, ds); if ((m.moving || lag > .3) && L0 > 1e-4 && L0 < 6) { fx.walked(q, dx, ds, L0); if (T.kind !== 'space' && dt && L0 / dt > 13 && Math.random() < dt * 9) fx.puff(q, 1); } if (was.hop > .01 && b.hop <= .01 && was.hop0 > .25 && T.kind !== 'space') fx.puff(q, 3); }
+    if (was && !away && !reduced) { const dx = q.X - was.X, ds = q.s - was.s, L0 = Math.hypot(dx, ds); if ((m.moving || lag > .3) && L0 > 1e-4 && L0 < 6) { fx.walked(q, dx, ds, L0); if (T.kind !== 'space' && dt && L0 / dt > 13 && Math.random() < L0 / 1.35) fx.puff(q, 1); } if (was.hop > .01 && b.hop <= .01 && was.hop0 > .25 && T.kind !== 'space') fx.puff(q, 3); }
@@ -198 +198 @@ function createScene(o) {
-    carry(src) { card = src ? (typeof src === 'string' ? { src } : { img: src }) : null; ver++; }, road(n) { cam.to += Math.max(0, n || 0); if (reduced) cam.s = cam.to; },
+    carry(src) { card = src ? (typeof src === 'string' ? { src } : { img: src }) : null; ver++; }, road(n) { cam.to += Math.max(0, n || 0); if (reduced) cam.s = cam.to; else lag += Math.max(0, n || 0); },
diff --git a/chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js b/chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js
index f9c2cb95..73df467f 100644
--- a/chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js
+++ b/chengyinhub-xcx/pages/playrun/components/run-pet-mode/index.js
@@ -86 +86 @@ Component({
-      const H = 120, S = b.h / H, W0 = b.w / S, p = l.thing ? null : { text: l.word, st: place({ left: b.left + (b.w - W0) / 2, top: b.top + b.h - H, w: W0, h: H }) + ';font-size:' + n1(H / 1.16) + 'px;--s:' + S.toFixed(4), far: this.mem.u < 1 };   /* 盒子固定 120 高，大小走 transform */ if (p || this.data.prop) this.setData({ prop: p });
+      if (this.data.prop) this.setData({ prop: null });   // 字也由 words.js 画（stage）
@@ -97 +97 @@ Component({
-    sole(name) { const o = T.O[name], p = PARTS[name]; return o && p ? [.62 * o.w / p.u[1], 3.6 / p.u[1]] : 1; },
+    sole(name) { const o = T.O[name], p = PARTS[name]; return o && p ? [.62 * o.w / p.u[1], 3.6 / p.u[1], -T.fit(o, name).dx / T.fit(o, name).h] : 1; },
@@ -100 +100 @@ Component({
-      const w = M.draw(name, m, mv, { t, still, date: new Date(Math.floor(Date.now() / 1000) * 1000) }), rot = (q.rot || 0) + w.rot, b = still ? 0 : q.bump || 0, press = q.press && !w.layers.length ? .03 : 0, up = (q.lift || 0) + (this.ground === 'stardust' && !still ? q.scale * .033 * Math.sin(t / 1.5) : 0);
+      const w = M.draw(name, m, mv, { t, still, date: new Date(Math.floor(Date.now() / 1000) * 1000) }), rot = (q.rot || 0) + w.rot, b = still ? 0 : q.bump || 0, press = q.press && !w.layers.length ? .03 : 0, up = (q.lift || 0) + (this.ground === 'stardust' && !still ? .4 * (c.foot - c.hor) / (C.EYE * c.tall) * (Math.sin(t / 1.5) - .625 * Math.sin(t / 1.9)) : 0);
@@ -131 +131 @@ Component({
-      this.lay(a.concat(this.words3(null, ms))); this.wear(l);
+      this.lay(a.concat(this.words3(p && l && !l.thing && l.word ? { words: [{ id: 'prop', text: l.word, d: p.d, x: p.x, u: l.word.length > 2 ? 4.6 : 6.4 }], walk: L.ROAD + L.REST - p.d } : null, ms))); this.wear(l);
```
