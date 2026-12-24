# HP：清单和给别组的补丁

名字只在 `pages/playrun/core/hp.js` 写一次：`hpName(run, own)`。作者起过名字的照作者的；空着、「生命」「生命值」都叫 HP。

## 哪里原来写着「生命」
| 在哪看到 | 文件 | 现在 |
|---|---|---|
| 答错、补回来的读屏 | `run-feel/engine/plan.js` | 改了：「HP 还剩 3」 |
| 答错时顶上那排心 | `run-feel/index.*` | 改了：`run-hp` 一颗心加「HP 4/5」 |
| 只剩 1，宠物说的话 | `q-shell/cue.js`、`run-pet/pets.js` | 改了：「HP 只剩 1 了，慢慢来。」 |
| 恢复球的气泡、读屏 | `run-ball/engine/game.js`、`index.js` | 改了：「没 HP 了。摇一摇，撞回来！」 |
| 得幸运那一排星 | `run-feel` | 改了：一颗星加「幸运 3/5」 |
| 背包三格的小图形 | `playkit/components/proto-bag` | 改了：掷骰局用分点那屏的材质，没开掷骰的还是原来三张 |
| 「幸运值」 | `core/hp.js` 的 `statName` | 掷骰局改叫「幸运」 |
| 背包读数、归零那行、道具「+1」、「已经是满的」 | `panel-items/` | 改了 |
| 我的状态 | `panel-run/index.js` | 改了 |
| 结算「生命值全满」 | `panel-run/index.js` | 改了：「HP 全满」 |
| 分点的名字 | `run-open/engine/say.js`（`run-points` 从这里取） | 改了 |
| 掷骰加成的读屏「一颗心」 | `run-duel/index.js` | 改了 |
| 最近几次变化 | 服务器给的「答错 -1」 | 本来就没有这两个字 |
| 组件坏了的静态画面 | `run-stage/engine/view.js` | 补丁 |
| 没有画布的文字按钮路 | `pages/play/utils/dice-plain.js` | 补丁，要和上一条一起合：`same.test.js` 逐字比对 |
| 「我的状态」没有变化时那句规则 | `pages/play/utils/play-hud-overlays.js` | 补丁 |
| 主题自己的物品、费用里的「生命值」 | `pages/play/utils/theme-backpack.js` | 补丁 |
| 找不同、带图排序「这次不扣生命」 | `playkit-compare`、`playkit-sort` | **没改**：这两个组件不知道开没开掷骰，要页面多传一个属性 |
| 老的 d20 检定「生命 3」 | `playkit-journey-check` | 不用改：开了掷骰的主题不能同时有它 |

没开掷骰的主题一个字没变，`run-hp/test/hp.test.js` 守着。

## 合之前要知道
- `_applyBagRun`、`_applyRunPanels` 在 `pages/` 里没有人调用。背包、「我的状态」、结算的掷骰版要等 `panel-items/HOOK.md`、`panel-run/HOOK.md` 的接线接上才看得到，HP 也一样。下面的补丁不含那段接线。
- 作者起的名字要靠补丁里 `dice-run.js` 和 `dress.js` 那两处才传得到答错和恢复球；没合之前这两处显示 HP。宠物那句「HP 只剩 1 了」和静态画面固定写 HP。

- 答错不再左右抖，题面也不让开：`run-feel` 不发 `stage` 了，`run-stage` 里接它的 `onStage`、`_quake`、`_dim` 没人用，可以删，这里没删。

## 还排开着的
| 哪里 | 归谁 |
|---|---|
| 恢复球顶上那排空心心、闪电，场上的空心轮廓（`run-ball`） | 11 号 |
| 掷骰时加成那一排，HP 几点就几颗（`run-duel/engine/fields.js:29`） | 9 号 |

## 补丁
在仓库根目录 `git apply`。

```diff
diff --git a/chengyinhub-xcx/pages/play/utils/dice-plain.js b/chengyinhub-xcx/pages/play/utils/dice-plain.js
index f5c1bf03a..458e7055d 100644
--- a/chengyinhub-xcx/pages/play/utils/dice-plain.js
+++ b/chengyinhub-xcx/pages/play/utils/dice-plain.js
@@ -16,7 +16,7 @@ const ACTIONS = {
 }
 const WHY = { DR_LOGIN: 'login', DR_NEED_UPDATE: 'update', DR_OFF: 'off', DR_CONFLICT: 'conflict' }
 const NOTE = { slow: '还没回来', net: '断网了', conflict: '刚才有别的操作', login: '登录过期了', update: '小程序要更新', refused: '没办成' }
-const NAMES = { hp: '生命', sta: '体力', luck: '幸运' }
+const NAMES = { hp: 'HP', sta: '体力', luck: '幸运' }
 
 function verdict(body) {
   if (!body) return 'unknown'
diff --git a/chengyinhub-xcx/pages/play/utils/dice-run.js b/chengyinhub-xcx/pages/play/utils/dice-run.js
index 6792f4231..152d0d09b 100644
--- a/chengyinhub-xcx/pages/play/utils/dice-run.js
+++ b/chengyinhub-xcx/pages/play/utils/dice-run.js
@@ -289,7 +289,8 @@ function methods(req, tools) {
     g.p.value = timing(down ? 1 : 0, { duration: down ? PF.DOWN : PF.UP, easing: Easing.linear })
   },
   onPageFall() {},
-  onDiceRun(e) { if (this._dice) { this._dice.run(e.detail.run); this._quizAgain() } if (this._dicePet) this._dicePet.run(e.detail.run) },
+  onDiceRun(e) { const hpName = ((this.data.themeBag || {}).names || {}).hp || '', { page } = this.data.dice; if (page && page.hpName !== hpName) this._diceSet({ page: { ...page, hpName } })
+    if (this._dice) { this._dice.run(e.detail.run); this._quizAgain() } if (this._dicePet) this._dicePet.run(e.detail.run) },
   onDiceView(e) { if (e.detail.scene === 'ending' && e.detail.step === 'solo') this._diceEndAsk().catch(() => {})
     if (this._dice) { this._dice.view(Object.assign({ notice: this._diceStage && this._diceStage.data.notice }, e.detail)); this._quizAgain() } if (this._dicePet) { this._diceHead.view(e.detail.scene, e.detail.step); this._dicePet.view(e.detail) } if (this._diceLook) this._diceLook.view() },
   onDicePage(e) { if (e.detail.type === 'keep') { storyResume.patch(this._runSessionScope(), { points: e.detail.payload.state }); return } if (this._dice) this._dice.page(e.detail.type, e.detail.payload); if (this._dicePet) this._dicePet.page(e.detail.type, e.detail.payload) },
diff --git a/chengyinhub-xcx/pages/play/utils/play-hud-overlays.js b/chengyinhub-xcx/pages/play/utils/play-hud-overlays.js
index a480d78e7..82824aea7 100644
--- a/chengyinhub-xcx/pages/play/utils/play-hud-overlays.js
+++ b/chengyinhub-xcx/pages/play/utils/play-hud-overlays.js
@@ -93,6 +93,7 @@ function diceCharView(dice, name, src, you) {
   pop.bars.forEach((bar, i) => { bar.k = c.kinds[i]; });
   pop.facts = c.facts;
   if (c.log.length) Object.assign(pop, { log: c.log, note: false });
+  else pop.log = [CHAR_NOTE.replace('生命值', ((n) => (/^\w/.test(n) ? ' ' + n : n))((src.names || {}).hp || 'HP'))];
   return view;
 }
 
diff --git a/chengyinhub-xcx/pages/play/utils/theme-backpack.js b/chengyinhub-xcx/pages/play/utils/theme-backpack.js
index b5d5a150a..7e9bc7bc8 100644
--- a/chengyinhub-xcx/pages/play/utils/theme-backpack.js
+++ b/chengyinhub-xcx/pages/play/utils/theme-backpack.js
@@ -267,7 +267,7 @@ function methods(req) {
     },
     _applyThemeView(view, quiet) {
       this._themeRaw = view;
-      if (this._bagRun) view = Object.assign({}, view, { awaitingChallenge: false, zeroHp: null });   // 掷骰局归零只有恢复球
+      if (this._bagRun) view = Object.assign({}, view, { hpName: this._bagRun.panel.nameOf('hp', { hp: view.hpName }), awaitingChallenge: false, zeroHp: null });   // 掷骰局归零只有恢复球；没起名字的叫 HP，费用、效果那些字一起换
       const previous = this.data.themeBag;
       if (previous.sessionId === view.sessionId) { const ids = new Set((previous.events || []).map(e => e.id)); const added = (view.events || []).find(e => !ids.has(e.id)); if (added) toast(added.name || '获得新线索'); }
       const bare = present(view, this.data.nodes), next = this._bagRun ? this._bagView(bare) : bare;
diff --git a/chengyinhub-xcx/pages/playrun/components/run-stage/engine/dress.js b/chengyinhub-xcx/pages/playrun/components/run-stage/engine/dress.js
index a513e2ca9..ac5836d21 100644
--- a/chengyinhub-xcx/pages/playrun/components/run-stage/engine/dress.js
+++ b/chengyinhub-xcx/pages/playrun/components/run-stage/engine/dress.js
@@ -34,7 +34,8 @@ function road(run, { way, ...m } = {}) {
 function dress(part, run, page = {}) {
   const d = part.data;
   if (part.name === 'run-duel') return { ...d, icons: page.icons || {} };
-  if (part.name === 'run-points' || part.name === 'run-ball') return { ...d, ...(page.ball && part.name === 'run-ball' ? page.ball : {}) };
+  if (part.name === 'run-feel') return { ...d, hpName: page.hpName || '' };
+  if (part.name === 'run-ball') return { ...d, hpName: page.hpName || '', ...page.ball };
   if (part.name === 'q-shell') return d.stop === 0 ? side(run, d) : d;
   if (part.name === 'run-pet-mode') return { ...road(run, page.petMode), ...d };
   if (part.name === 'run-pet') return { ...page.petAt, ...d };
diff --git a/chengyinhub-xcx/pages/playrun/components/run-stage/engine/view.js b/chengyinhub-xcx/pages/playrun/components/run-stage/engine/view.js
index d0ddff0b7..db3b5e15b 100644
--- a/chengyinhub-xcx/pages/playrun/components/run-stage/engine/view.js
+++ b/chengyinhub-xcx/pages/playrun/components/run-stage/engine/view.js
@@ -1,5 +1,6 @@
 'use strict';
 // 流程状态 → 现在画什么。只读，不改状态。
+const { hpName } = require('../../../core/hp.js');
 const { SAY } = require('../../run-duel/engine/beat.js');
 
 const SLOT = { mid: 'mid', end: 'end' };
@@ -68,7 +69,7 @@ function focus(s) {
 function still(s) {
   const { scene, step, run, broken: b } = s;
   if (!run || s.away || s.back) return null;
-  const stat = (v) => [{ k: 'hp', name: '生命', n: v.hp }, { k: 'sta', name: '体力', n: v.sta }, { k: 'luck', name: '幸运', n: v.luck }];
+  const stat = (v) => [{ k: 'hp', name: hpName(run), n: v.hp }, { k: 'sta', name: '体力', n: v.sta }, { k: 'luck', name: '幸运', n: v.luck }];
   if (sent(s)) return scene === 'open' ? { text: run.say.lead, btn: '掷', do: 'visit' } : { num: String(run.start.base), btn: '分点数', do: 'visit' };
   const over = (d) => ({ num: String(d.n), ok: d.ok, text: d.ok ? '过了' : '没过' });
   if (scene === 'open' && step !== 'after' && b['run-duel']) return run.start ? { ...over(run.start), btn: '继续', do: 'next' } : { text: run.say.lead, btn: '掷', do: 'start' };
diff --git a/chengyinhub-xcx/tests/playrun/m7-g/panels.test.js b/chengyinhub-xcx/tests/playrun/m7-g/panels.test.js
index bcd16c714..f55096db4 100644
--- a/chengyinhub-xcx/tests/playrun/m7-g/panels.test.js
+++ b/chengyinhub-xcx/tests/playrun/m7-g/panels.test.js
@@ -197,7 +197,7 @@ test('041 最近四次变化：新的在前，一样的两句都留着；没有
   assert.deepEqual(chips.map((t) => t.replace(/\u200b/g, '')), ['一次答对 +1', '走到旧书店 -1', '一次答对 +1', '答错 -1']);
   assert.equal(new Set(chips).size, 4);
   p._applyRunPanels(run('走故事', { log: [] }));
-  assert.match(p.data.charOv.view.pop.log[0], /^答错会掉生命值/);
+  assert.match(p.data.charOv.view.pop.log[0], /^答错会掉 HP，/);
 });
 
 test('急停：中途关掉掷骰，面板回到老样子', async () => {
diff --git a/chengyinhub-xcx/tests/playrun/m7-t/plain.test.js b/chengyinhub-xcx/tests/playrun/m7-t/plain.test.js
index f50fad276..99002109c 100644
--- a/chengyinhub-xcx/tests/playrun/m7-t/plain.test.js
+++ b/chengyinhub-xcx/tests/playrun/m7-t/plain.test.js
@@ -49,7 +49,7 @@ test('全赢：开局、分点、路上、支线、结尾都按得动，走到
   const w = await plain({ rolls: [15, 19, 18] }); t.after(() => w.close())
   assert.equal(w.stage.c, null); assert.deepEqual(names(w), ['掷']); assert.equal(D(w).lost, true)
   await press(w, '掷'); const first = list(w)[0]; assert.equal(first.num, '15'); assert.equal(first.word, '过了')
-  assert.deepEqual(first.rows.map((r) => r.t), Object.entries({ 生命: 'hp', 体力: 'sta', 幸运: 'luck' }).map(([n, k]) => n + ' ' + state(w).suggest[k]))
+  assert.deepEqual(first.rows.map((r) => r.t), Object.entries({ HP: 'hp', 体力: 'sta', 幸运: 'luck' }).map(([n, k]) => n + ' ' + state(w).suggest[k]))
   await press(w, '就这样分'); assert.ok(state(w).stat); assert.equal(D(w).lost, false, '读故事时提示条还挡着')
   await to(w, 'mid'); assert.equal(w.page.data.chapterParas[list(w)[0].at].bk, 't' + state(w).place.afterStop)
   await press(w, '掷'); assert.equal(list(w).find((b) => b.k === 'mid').num, String(state(w).mid.total))
```
