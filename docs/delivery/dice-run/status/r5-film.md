STATUS: PARTIAL 光都画上了，四套主题分得清赢、险胜、输、掷出 20 和幸运；还差：两条别人名下的红测试要打补丁、真机没跑、和网页还有几处小差（见下）

# r5-film 放图的骰子也有输赢的光

分支 `dice/r5-film`，已合 `dice/m1-g`（#648）和最新的 `dice/dice-integ`。`park`、`film` 两样都在。

## 做了什么
- `run-win/engine/flat/`：`play.js` 外层，`field.js` 地和天的明暗，`cracks.js` 金缝、砖缝、纸边，`bits.js` 二十片光和尘雪，`kit.js` 小图。
- 时刻、震动、宠物、镜头、快进都还是 `run-win/engine/win.js` 自己在走，这里只读它走到哪一刻再画。以后改时间表，两边一起变。
- `run-duel/parts.js`：骰子是放图的就用这一份。`index.js`：补上 `film`、`park` 两样，小图提前画好。
- 画在骰子那块二维画布上，没加新画布。包里没加图。

## 验收
| 条目 | 结果 | 证据 |
|---|---|---|
| 时刻和立体一毫秒不差 | 过 | `test/flat/time.test.js`：3 场 × 8 种结果 × 有没有递线索，比震动、宠物、镜头、`marks`、`onHand` |
| 每帧画图、填色、描边 ≤ 60（连骰子） | 过 | 最多 59（星尘五颗幸运）；掷出 20 最多 52；要够 30 格时 55 |
| 每帧不建渐变，不用 `filter`、`shadowBlur` | 过，只管光这一层 | 骰子自己改写数字时用了 `shadowBlur`，没有图时会建渐变，在 `run-die-film` 里，没动 |
| 开关 30 次不涨 | 过 | 光一层、真外壳各一条；小图共不到 1.5 MB，收掉归零 |
| 换画布、切后台、快进、半路离开 | 过 | `flat.test.js` 四条，`shell.test.js` 走真外壳 |
| 放图时 `park` | 过 | 图先下、小图先画，停着一帧不走；点开用原来那份，不再下图。测试用假画布 |
| 减弱动态 | 过 | 第一帧就是结果；图只出了星尘一套 |
| 同毫秒并排图 | 有 | `shots/r5-film/`，左网页、中立体、右放图，每张都打开看过 |
| 真机 | **没跑** | |

测试：`flat` 9 条、`time` 2 条、`shell` 5 条、`run-duel` 67 条全过；`run-die-film` 的 `film`、`faces` 过。
`dice-check` 跑了 `duel`、`win`、`die`：红的只有整个分包超 1200 KB（现在 1794 KB）；1000 局那条时间不够，只跑了 442 局。截图那条没跑。

## 快慢
无头浏览器里把处理器放慢 6 倍，连骰子算一整帧：九成在 11～23 毫秒，最忙是掷出 20 刚放开；开演第一帧约 70 毫秒。提前画小图约 250 毫秒，在等玩家扔的时候做。**这不是真机数。**
明暗图是 12 像素一点的小图，每次重算后贴一次：平常隔一帧算，光铺开那一段每帧算。

## 加了多少 KB
光这一份源码 38 KB，压缩后 23.7 KB，gzip 11 KB；外壳另加约 1 KB。**超过 12 KB**：四套主题的光各是一种（圆、纸片、冰、石板），金缝要算出裂在哪，明暗要照着色器逐点算。换成烤好的图能省代码，但要加图、占内存，也对不上站位。放图骰子本身（`run-die-film`）另有约 55 KB 源码，是 m1-g 的。

## 和网页还差什么
1. 它那颗灭了以后还看得见数字，星尘那套整颗也太黑：在 `run-die-film`，黑的程度见补丁一，数字没改。
2. 有幸运时，落定到变金之前约 400 毫秒，我那颗是普通样子，网页已经是金边：出图时没有这几格，见 `tools/run-die-film/README.md`「取舍」。
3. 掷出 20 放开后约 100 毫秒，宠物比网页淡：满屏的光盖在它上面，二维画布不能只加亮不加不透明度。
4. 末世的雪比网页少、小（按任务减半），地上的闪点没做；二十片光是平的，没有冰的纹路。
5. 星尘二十片光的边是点线，网页是碎粒；放开时天上那一圈是一片淡绿，网页是碎粒。
6. 城市石板上没有放射的反光条纹，近处砖缝淡一点。
7. 纸本天上那几层纸的边是糊的，地上的边是清楚的。
8. 金缝交叉的地方没有网页那么亮。
9. 掷出 1、差一点、开局、结尾：走过测试；掷出 1 和差一点没放并排图。别的配色、屏宽 320 和 430 没截。

## 给组长：合的时候要一起处理
### 补丁一 `run-die-film`（试过：星尘它那颗亮回来了；没放进代码）
收场时顺便还掉主画布，现在没还。
```diff
diff --git a/chengyinhub-xcx/pages/playrun/components/run-die-film/engine/film.js b/chengyinhub-xcx/pages/playrun/components/run-die-film/engine/film.js
index 178a41c21..c5fe6fb33 100644
--- a/chengyinhub-xcx/pages/playrun/components/run-die-film/engine/film.js
+++ b/chengyinhub-xcx/pages/playrun/components/run-die-film/engine/film.js
@@ -43,7 +43,7 @@ function sprite(S, R, n) {
   /* 重写的数字是亮着的那种颜色 */
   const lit = k => color(k) || T.glow;
   /* 代码画的那颗：颜色跟着同一套规矩 */
-  const palette = k => { const c = color(k), L = B.luck, z = Math.max(dim, out) * .7, d = q => z > .01 ? mix(q, '#000000', z) : q; return {base: d(c ? mix(T.base, c, .4) : T.base), ink: d(T.ink), edge: d(c || T.edge), tone: L ? f => f <= L ? d(T.luck[L - 1]) : null : null}; };
+  const palette = k => { const c = color(k), L = B.luck, z = Math.max(dim, out) * (S.look === 'stardust' ? .35 : .7), d = q => z > .01 ? mix(q, '#000000', z) : q; return {base: d(c ? mix(T.base, c, .4) : T.base), ink: d(T.ink), edge: d(c || T.edge), tone: L ? f => f <= L ? d(T.luck[L - 1]) : null : null}; };
   function look() {
     if (film) return film;
     const k = B.kind(), {n: n2, text} = B.pic(), tail = '|' + (text == null ? '' : text), g = /^wait/.test(k) ? 'wait' : k === 'crit' ? 'crit' : /^luck/.test(k) ? 'luck' : k ? 'face-' + k : 'face'; let c = k ? A.have(k, n2) : null;
@@ -56,7 +56,7 @@ function sprite(S, R, n) {
   /* 换字那一面离镜头近，比骰子中心低一点、大一点 */
   const paint = (g, s, r) => {
     if (s.img || s.cv) {
-      put(g, s.img || s.cv, s.sx || 0, s.sy || 0, r); const z = Math.max(dim, out) * .7;
+      put(g, s.img || s.cv, s.sx || 0, s.sy || 0, r); const z = Math.max(dim, out) * (S.look === 'stardust' ? .35 : .7);
       if (s.text != null) { g.save(); g.scale(r, r); g.translate(0, .045); g.scale(1.09, 1.09); drawLabel(g, posed(s.num), s.text, A.plate(s.id.split('|')[0], s.cv, posed(s.num)), z > .01 ? mix(lit(s.k), '#000000', z) : lit(s.k)); g.restore(); }
       if (s.cv && z > .01) { const m = A.dark(s.id.split('|')[0], s.cv); if (m) { const a = g.globalAlpha; g.globalAlpha = (a == null ? 1 : a) * z; put(g, m, 0, 0, r); g.globalAlpha = a == null ? 1 : a; } }
     } else { g.scale(r, r); drawDie(g, s.q, palette(s.k), s.text); }
diff --git a/chengyinhub-xcx/pages/playrun/components/run-die-film/engine/flat.js b/chengyinhub-xcx/pages/playrun/components/run-die-film/engine/flat.js
index c57966fa0..27b4c8ebd 100644
--- a/chengyinhub-xcx/pages/playrun/components/run-die-film/engine/flat.js
+++ b/chengyinhub-xcx/pages/playrun/components/run-die-film/engine/flat.js
@@ -1,7 +1,7 @@
 /* 放图那颗骰子的场景：样子和 run-die 的 createScene 一样，只是画在二维画布上，gl 是 null。
    layer 多认一个 draw2d(ctx, view)，和可省的 far()（世界 z，同一层里远的先画）。另收 film: {manifest, base}；没给就只有代码画的那颗。 */
 const {createScene} = require('../../run-die/engine/scene');
-const {sizeCanvas} = require('../../../core/canvas.js');
+const {sizeCanvas, freeCanvas} = require('../../../core/canvas.js');
 const {dieLook} = require('../../../skins/index.js');
 const {rgb} = require('../../../skins/color.js');
 const {createArt} = require('./art');
@@ -16,7 +16,7 @@ function createFlat(o) {
   S.resize = (w, h, d) => { size(w, h, d); if (canvas) S.dpr = sizeCanvas(canvas, w, h, d || o.dpr || 1); };
   S.draw = () => { if (!g || off) return; g.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); g.clearRect(0, 0, S.view.W, S.view.H); list.filter(l => l.draw2d).sort((a, b) => (a.z || 0) - (b.z || 0) || (a.far && b.far ? a.far() - b.far() : 0)).forEach(l => l.draw2d(g, S.view)); };
   S.tick = ms => { S.art.tick(ms); tick(ms); };
-  S.free = () => { if (off) return; free(); off = true; list.length = 0; S.art.free(); };
+  S.free = () => { if (off) return; free(); off = true; list.length = 0; S.art.free(); freeCanvas(canvas); };
   S.resize(o.W, o.H, o.dpr);
   return S;
 }
```
### 补丁二 `run-win/test/win.test.js:64`（试过：19 条全过）
它把 `engine/` 里每一项都当文件读，多了 `flat/` 文件夹就红。`flat/` 自己有同样的检查。
```diff
diff --git a/chengyinhub-xcx/pages/playrun/components/run-win/test/win.test.js b/chengyinhub-xcx/pages/playrun/components/run-win/test/win.test.js
index 94bd4eebd..ca2045e5f 100644
--- a/chengyinhub-xcx/pages/playrun/components/run-win/test/win.test.js
+++ b/chengyinhub-xcx/pages/playrun/components/run-win/test/win.test.js
@@ -68 +68 @@ test('它那颗灭到几成和网页一样：大胜灭不透，险胜、二十
-test('engine 不碰 wx、不随机点数、不用定时器、不引依赖', () => { const d = path.join(__dirname, '../engine'); fs.readdirSync(d).forEach(f => { const s = fs.readFileSync(path.join(d, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''); assert.ok(!/\bwx\.|Math\.random|setTimeout|setInterval|Date\.now|performance\.|new Function|\beval\(|document\.|window\./.test(s), f); (s.match(/require\('([^']+)'\)/g) || []).forEach(q => assert.ok(/'\.\.?\//.test(q), f + q)); }); });
+test('engine 不碰 wx、不随机点数、不用定时器、不引依赖', () => { const d = path.join(__dirname, '../engine'); fs.readdirSync(d).filter(f => /\.js$/.test(f)).forEach(f => { const s = fs.readFileSync(path.join(d, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''); assert.ok(!/\bwx\.|Math\.random|setTimeout|setInterval|Date\.now|performance\.|new Function|\beval\(|document\.|window\./.test(s), f); (s.match(/require\('([^']+)'\)/g) || []).forEach(q => assert.ok(/'\.\.?\//.test(q), f + q)); }); });
```
### 三 `run-die-film` 单独的外壳坏了
`dice-integ` 删了 `run-die/engine/fields.js`，`run-die-film/engine/play.js:3` 还在用，所以 `pick.test.js` 红。整场较量不经过它，不受影响。单独的 `run-die` 外壳已经删了，建议这里也删：`index.js/json/wxml/wxss`、`demo.js`、`engine/play.js`，和 `pick.test.js` 里用到它的部分。
### 四 `run-win/test/frames-entry.js`
`puffs(S)` 现在要第二个参数（扬尘颜色），不给就报错，立体那一列截不出来。我的 `test/flat/entry.js` 里给了，照那样补。
### 五 `run-duel/engine/stage.js`
只解了 m1-g 的合并冲突，没有别的改动。

## 怎么重出图
```sh
node tools/run-die-film/make.js --only stardust-default,paper-default,survival-default,cyber-default --font-paper <文楷>
node chengyinhub-xcx/pages/playrun/components/run-win/test/frames.js --only --proto <原型> --pets <宠物图> --out <目录>
node chengyinhub-xcx/pages/playrun/components/run-win/test/flat/frames.js --pets <宠物图> --film tools/run-die-film/out --out <同一目录> --sheet <成品>
```
这次出图的机器没有苹果字体，骰子上的字和正式的不一样。
