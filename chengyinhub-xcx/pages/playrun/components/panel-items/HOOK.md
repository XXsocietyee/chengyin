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
