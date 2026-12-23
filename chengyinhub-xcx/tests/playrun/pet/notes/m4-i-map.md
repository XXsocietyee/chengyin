# M4-i 网页对照表：按压、减少动态、读屏

网页在 `proto/run/site`，小程序在 `pages/playrun/components`。

| 网页 | 网页写法 | 小程序 | 做到没有 |
|---|---|---|---|
| `pet.js:103` 戳它 | 整块是按钮「戳一下阿蓬」 | `run-pet-mode` 的 `rm__poke`、`run-ground` 的 `rg__pad`：「戳一下」加这一只的名字 | 做到。它溜达开时，念名字的那块留在家门口 |
| `pet.js:114` 给它看的东西 | 「把…给它看」 | 无 | 没做：小程序里还没有这排东西，做出来时按这个写法加 |
| `pet.js:124` 小游戏进度 | `aria-live` | `rm__pips`：念「2 / 5」，有对手时加它的名字和分数 | 做到 |
| `pet.js:124` 不玩了 | 「不玩了」 | `rm__quit` | 做到 |
| `pet.js:133` 球 | 「把球扔出去」 | `rm__ball` | 做到 |
| `pet.js:134` 饼干 | 「喂一块饼干，还有 n 块」 | `rm__ck` | 做到 |
| `pet.js:134` 要聊的、要装的 | 「跟…聊聊」「把…装上去」 | `rm__part`，字在 `index.js` 的 `partName` | 做到。没有零件的玩法念玩法名 |
| `pet.js:154` `:157` 切换条 | `tablist`、`tab`、`aria-selected` | `rm__seg` | 做到 |
| `pet.js:157` 整块 | 「宠物模式」 | 根节点，`dialog` | 做到 |
| `pet.js:157` 不在的那一面 | `inert` | 根节点 `aria-modal`；收起时整块不渲染 | 换了做法，真机读屏没验 |
| `play3d.js:12` 画布 | `aria-hidden` | `rg__cv`、`rp__cv`、`rm__die` | 做到 |
| `pet.js:29` `:30` 故事角落 | 「和…玩」「叫出…」「收起…」 | `run-pet` | 做到 |
| `hands.css:142` 按住 | 缩到 .97、变橙 | `rm__btn.is-down` | 做到，原来没缩 |
| `hands.css:140` 雪地上对手的点 | `#e8590c` | `.rm--survival` 的 `--him` | 做到，原来是另一种橙 |
| `pet.js:123` `:127` 发送、打字、说话 | 有 | 无 | 业主定了不做 |
