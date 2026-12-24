# pages/play 的补丁（dg-gear，给 base 合）
原因：`.play` 铺满又裁边，Skyline 里它里面的层压不过排在它后面的骰子层，原来靠「开设置、背包就把骰子层藏掉」让面板露出来，后面就成了故事页。浏览器里另有一处：背包和骰子层同是 107，骰子层排在后面，背包开在底下看不见。
做法：掷骰的主题里，这三样面板挂到骰子层和顶栏后面；骰子层不再藏。没有掷骰的主题照旧在 `.play` 里。

| 文件:行 | 改前 | 改后 |
|---|---|---|
| `index.wxml:4` | `<include src="theme-backpack.wxml" />` | 外面包 `<block wx:if="{{!dice.ready}}">` |
| `index.wxml:6` | `<include src="play-overlays.wxml" />` | 同上 |
| `index.wxml:1941` 骰子层的 class | `storyMap \|\| sky && (pSheet \|\| themeBackpackOpen) \|\| dice.scene…` | `storyMap \|\| dice.scene…` |
| `index.wxml:1941` `dice-top.wxml` 后面 | — | 加 `<view wx:if="{{dice.ready}}" class="play play-over …">`：背包、状态卡两个 include 和 `proto-sheets` |
| `play-topbar.wxml:27` | `<proto-sheets …/>` | 外面包 `<block wx:if="{{!dice.ready}}">` |
| `dice-top.wxml:2` 宠物模式顶栏 | `dice.bar && !storyMap && !(sky && (pSheet \|\| themeBackpackOpen))` | `dice.bar && !storyMap` |
| `index.wxss:2725` | — | 加 `.play-over { position: relative; z-index: 330; width: 0; height: 0; overflow: visible; background: none; }` |
| `index.wxss` `.dice-bar` | `z-index: 108` | 第 8 包里仍是 `108`：面板已经在 330，不用降；`guard/rules` 也要它比骰子层高 |
| `utils/dice-pet.js:107` | — | 加 `watch`：宠物模式里每 0.1 秒看一眼面板开没开，叫 `run-pet-mode.freeze` |
| `utils/dice-pet.js:180` | `under(turn, 0)` | `under(turn, 0); watch(turn)` |

样式名 `play` 要留着：面板的颜色、字号都从它取。两边逐个比过，一样。
