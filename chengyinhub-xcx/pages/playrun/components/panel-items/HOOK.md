# 背包、线索、证据卡接线（给故事页和总控）

已接：页面这一侧在 `playrun/story/bag.js`，和「我的状态」、结算一起由 `dice-run.js` 的 `_dicePanels` 调；下表的行号是写表时的，按内容找。按钮版也调，分包没来时用 `dice-plain.js` 里只有数的那份。

页面上的名字是 `_bagRun`，和 `dice-run.js` 的 `_dice` 是两样东西。没开掷骰就不调 `_applyBagRun`，或给 `enabled:false`，什么都不会变。

| 文件 | 哪里 | 改成 | 为什么 |
|---|---|---|---|
| `playrun/entry.js` | 导出 | 加 `panelItems: require('./components/panel-items/index.js')` | 故事页跨分包只能从入口拿 |
| `play/utils/dice-run.js` | `onDiceRun(e)` | 再调 `this._applyBagRun(e.detail.run, this._diceKit.panelItems)`；`nodes` 变了再调一次 | 背包、线索、任务、待领取、获得小卡都从这里更新 |
| `play/utils/dice-run.js` | `_diceOff` | 调 `this._applyBagRun(null)` | 急停以后背包回到原样 |
| `playrun/story/host.js` | `act(type, payload)` | `item`：`page.tell('act', {op:'item', args: p})`；`heal-open`：`page.tell('heal')` | 背包照现有写法发 `onDiceAct({detail:{type,payload}})`，这两样 host 还不认 |
| `run-stage/engine/wire.js:7`、`view.js:29` | `item` | `[a.do, a.stop, a.from]`；找道具时也比 `from` | 问话送的那件带 `from:'ask'`，不传会动到同一站答对送的那件 |
| `play/index.js:4054` | `clueRows(nodes, clues)` | 末尾多传 `this._bagRun` | 大字换成玩家的答案，加上赢来的线索 |
| `play/index.js:5811` | `evidenceCount: evidenceKit.evidenceCards(nodes).length` | `this._bagRun ? this._bagRun.panel.photos(this._bagRun.run, nodes).length : 原来那句` | 掷骰局数的是照片 |
| `play/index.wxml:219` | 背包按钮的条件 | 加 `\|\| bagRunOn` | 主题自己没配物品也有背包 |
| `play/index.wxml:418` | 本局线索的条件 | `themeBag.clues[0]` 换成 `(themeBag.clues[0] \|\| bagRunOn)` | 一条都没有时也能打开 |
| `play/index.wxml:419` | 案件册那一行的条件 | 加 `&& !bagRunOn` | 免得两行「本局线索」 |
| `play/index.wxml:422` | `evidenceCount > 0` | `evidenceCount > 0 \|\| bagRunOn` | 0 张也能打开，空状态已经写好 |
| `run-stage/engine/flow.js` | `PAGE` | 加 `heal: (s) => { if (s.run.zero.length) go(s, 'ball'); }` | 作者写了「这一段不弹球」时，背包里那一行也要能进 |

- 不用等 `onDiceAct` 的结果。新的 `run` 到了按钮就松开；9 秒没到也松开。没办成的话由总控的提示条说。
- 「我的状态」（M7-g）：`stat.js` 的 `statRows(run, names)` → `[{key,name,value,max,zero}]`，顺序是生命、体力、幸运；分点以前是 `[]`。
- 「获得」小卡左边的图（PN-030，M7-g）：按名字取 `item-art.js` 的 `itemArtFor(名字)`。
- 没有新的列表来源要登记：任务行画在 `proto-bag` 里，不在页面模板里。

## 案件册并进「线索」（book/）

`<clue-book book look-class>` 画念头、人物、代价，放在现有线索后面。`book = { thoughts, relations, costs }`，三份都原样给：`thoughts` 是 `routeState.thoughts`，`relations`、`costs` 是 `GET /api/play/journey/casebook` 回来的同名两份。不给就什么都不画。下面这一段在 dice/pet-9 的真故事页上试接过，`git apply --unidiff-zero` 可用：

```diff
diff --git a/chengyinhub-xcx/pages/play/index.js b/chengyinhub-xcx/pages/play/index.js
index 5709062a9..bb126aa5e 100644
--- a/chengyinhub-xcx/pages/play/index.js
+++ b/chengyinhub-xcx/pages/play/index.js
@@ -643,0 +644 @@ Page({
+    clueBook: null,
diff --git a/chengyinhub-xcx/pages/play/index.json b/chengyinhub-xcx/pages/play/index.json
index a2de4550f..8f7dec0f0 100644
--- a/chengyinhub-xcx/pages/play/index.json
+++ b/chengyinhub-xcx/pages/play/index.json
@@ -11,0 +12 @@
+    "clue-book": "/pages/playrun/components/panel-items/book/index",
@@ -146,0 +148 @@
+    "clue-book": "view",
diff --git a/chengyinhub-xcx/pages/play/theme-backpack.wxml b/chengyinhub-xcx/pages/play/theme-backpack.wxml
index a3ab75606..09f7ced29 100644
--- a/chengyinhub-xcx/pages/play/theme-backpack.wxml
+++ b/chengyinhub-xcx/pages/play/theme-backpack.wxml
@@ -31 +31 @@
-<view slot="clues" class="{{themeBackpackTab === 'clues' ? 'tb-pane-on' : ''}}"><view class="pb-cl-empty" wx:if="{{!themeBag.counts.clues}}"><text class="pb-cl-empty__b">{{bagRunOn ? '还没有' : '还没有线索'}}</text><text wx:if="{{!bagRunOn}}" class="pb-cl-empty__s">拍下的照片和站点给的线索会收在这里。</text></view><view class="pb-clues" wx:if="{{themeBag.counts.clues}}"><view class="pb-clue" wx:for="{{themeBag.clues}}" wx:key="id"><image wx:if="{{item.photo}}" class="pb-clue__img" src="{{item.photo}}" mode="aspectFill" aria-hidden="true" /><text class="{{item.run ? 'tb-clue-copy' : 'tb-name'}}">{{item.name}}</text><text wx:if="{{item.scopeText}}" class="tb-purpose">{{item.scopeText}}</text><image wx:if="{{item.image}}" class="pb-clue__img" src="{{item.image}}" mode="aspectFill" /><text wx:if="{{item.content}}" class="tb-clue-copy">{{item.content}}</text><text wx:if="{{item.emptyText}}" class="tb-purpose">{{item.emptyText}}</text><block wx:for="{{item.blocks}}" wx:key="k" wx:for-item="block"><text wx:if="{{block.source}}" class="tb-purpose">{{block.source}}</text><text wx:if="{{block.text}}" class="tb-clue-copy" user-select>{{block.text}}</text><image wx:for="{{block.images}}" wx:key="*this" wx:for-item="url" src="{{url}}" mode="widthFix" data-url="{{url}}" data-urls="{{block.images}}" bindtap="previewThemeClueImage" hover-class="cy-pressed" hover-stay-time="80" aria-role="button" aria-label="查看{{item.name}}图片" /></block></view></view></view>
+<view slot="clues" class="{{themeBackpackTab === 'clues' ? 'tb-pane-on' : ''}}"><view class="pb-cl-empty" wx:if="{{!themeBag.counts.clues && !clueBook}}"><text class="pb-cl-empty__b">{{bagRunOn ? '还没有' : '还没有线索'}}</text><text wx:if="{{!bagRunOn}}" class="pb-cl-empty__s">拍下的照片和站点给的线索会收在这里。</text></view><view class="pb-clues" wx:if="{{themeBag.counts.clues}}"><view class="pb-clue" wx:for="{{themeBag.clues}}" wx:key="id"><image wx:if="{{item.photo}}" class="pb-clue__img" src="{{item.photo}}" mode="aspectFill" aria-hidden="true" /><text class="{{item.run ? 'tb-clue-copy' : 'tb-name'}}">{{item.name}}</text><text wx:if="{{item.scopeText}}" class="tb-purpose">{{item.scopeText}}</text><image wx:if="{{item.image}}" class="pb-clue__img" src="{{item.image}}" mode="aspectFill" /><text wx:if="{{item.content}}" class="tb-clue-copy">{{item.content}}</text><text wx:if="{{item.emptyText}}" class="tb-purpose">{{item.emptyText}}</text><block wx:for="{{item.blocks}}" wx:key="k" wx:for-item="block"><text wx:if="{{block.source}}" class="tb-purpose">{{block.source}}</text><text wx:if="{{block.text}}" class="tb-clue-copy" user-select>{{block.text}}</text><image wx:for="{{block.images}}" wx:key="*this" wx:for-item="url" src="{{url}}" mode="widthFix" data-url="{{url}}" data-urls="{{block.images}}" bindtap="previewThemeClueImage" hover-class="cy-pressed" hover-stay-time="80" aria-role="button" aria-label="查看{{item.name}}图片" /></block></view></view><clue-book wx:if="{{clueBook}}" book="{{clueBook}}" look-class="{{lookOn ? lookClass : ''}}" /></view>
diff --git a/chengyinhub-xcx/pages/play/utils/play-topbar.js b/chengyinhub-xcx/pages/play/utils/play-topbar.js
index dd9b5d092..0afbb701e 100644
--- a/chengyinhub-xcx/pages/play/utils/play-topbar.js
+++ b/chengyinhub-xcx/pages/play/utils/play-topbar.js
@@ -110,0 +111,14 @@ function methods(req) {
+    /** 掷骰局背包「线索」页后半：念头用手里的路线状态，人物和代价问案件册；没读到就留着这一局上一份 */
+    loadClueBook() {
+      if (!this._bagRun) return Promise.resolve();
+      const route = this._routeState || {}, sid = String(route.sessionId || ''), seq = this._clueBookSeq = (this._clueBookSeq || 0) + 1;
+      const put = (d) => {
+        const thoughts = route.thoughts || [], relations = d.relations || [], costs = d.costs || [];
+        this._clueBook = { sid, d };
+        this.setData({ clueBook: thoughts.length || relations.length || costs.length ? { thoughts, relations, costs } : null });
+      };
+      put(this._clueBook && this._clueBook.sid === sid ? this._clueBook.d : {});
+      return req('/api/play/journey/casebook', 'GET', this._scope(), undefined, true).then((res) => {
+        if (seq === this._clueBookSeq && !this._playDisposed && this._bagRun && ok(res)) put(res.data);
+      }).catch(() => {});
+    },
diff --git a/chengyinhub-xcx/pages/play/utils/theme-backpack.js b/chengyinhub-xcx/pages/play/utils/theme-backpack.js
index 9eda8d68b..a341efb74 100644
--- a/chengyinhub-xcx/pages/play/utils/theme-backpack.js
+++ b/chengyinhub-xcx/pages/play/utils/theme-backpack.js
@@ -149,0 +150 @@ function methods(req) {
+      if (!on && this.data.clueBook) this.setData({ clueBook: null });
@@ -376 +377 @@ function methods(req) {
-    openThemeBackpack() { if (this._bagRun) this._applyBagRun(this._bagRun.run); this.setData({ themeBackpackOpen: true, themeBackpackTab: this.data.themeBag.awaitingChallenge || this.data.themeBag.healRow || this.data.zeroHpView ? 'game' : 'items', themeBagError: '' }); return this.refreshThemeBackpack(); },
+    openThemeBackpack() { if (this._bagRun) { this._applyBagRun(this._bagRun.run); if (this.loadClueBook) this.loadClueBook(); } this.setData({ themeBackpackOpen: true, themeBackpackTab: this.data.themeBag.awaitingChallenge || this.data.themeBag.healRow || this.data.zeroHpView ? 'game' : 'items', themeBagError: '' }); return this.refreshThemeBackpack(); },
```

- `tests/unit/get-auth-matrix-contract.test.js` 要登记这次多出来的一处 GET（同案件册那两行：`required`、`member`、`current-session`），总数加 1。
- 合 dice/story-voice 时去掉 `story/voice.js` 里的 `page._bagView`（它把念头也塞进线索），不然念头出两遍。它只放读到过的念头；要保留这一条，就在 `loadClueBook` 里按 `th.got` 先筛 `thoughts`。
- 「+1」是画上去的。服务器掷骰时还没有给想通的念头加 1，那一头上线以前先别接。
