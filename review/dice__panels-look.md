分支：dice/panels-look　提交：a856cea0616bfa2ea471ec10714ea2216d8986b7　PR：#715
结论：可以合（没有要拦的；两条记后补）
对着：`feat/dice-run` 的 53596af4
试合并：没有冲突
包：主包 1932.2 → 1933.1（自己的线 1950），pages/play 1824.6 → 1826.2，playkit 1411.2 → 1416.3，playrun 1235.9 → 1240.4

## 没开掷骰的主题：没有被带着变
- 按钮、题头、邮票齿孔都写在 `.is-dice` 下面；毛边写在 `.sh--cut` 下面。这两个类只有外观类里带 `look-dice` 才加，而 `look-dice` 只在 `diceRun.enabled` 时才有（`pages/play/utils/play-look.js:92`、`:97`）。
- 「这一趟」那几处加了「有才显示」。没开掷骰时结局名没有就写「走完了」，评语也总有一句，所以不会少一行。
- 两份「改之前」的指纹测试都过：没开掷骰时，数据、画面、请求和改之前一字不差；中途急停能回到原样。

## 样式差别是不是真的有意改
- `skyline-webview-equiv` 对主线报 119 处「没登记」。看了一遍，分三类：掷骰才有的新样式；新元素自己的样式；`.keep`、`.stamprow` 从 `chapter-flip/index.wxss` 挪到 `keep.wxss`。
- 挪的那 16 行逐行比过，一个字没改，不是画面变化。
- 这支没有往允许清单里登记，PR 也这么写。所以没有「偷偷登记成有意」的问题，但要有人统一登记，不然门禁会一直红。

## 关了再开、快速连点、没网
- 用掉、丢掉、装进背包：连点只发一次；没回音九秒后松开按钮，能再点。测试里有，过了。
- 满了点「装进背包」给一句话，不去问服务器。
- 图没下来：换成第一个字，不空着。
- 注意：页面里还没有人叫 `_applyBagRun`、`_applyRunPanels`，所以合了以后玩家暂时看不到这些变化。PR 也写了，归接线那边。

跑过：改到的和引用这些文件的旧测试 269 份 → 3014 过、9 红、1 份超时
- 超时的 `nav-route-exists` 是机器太忙，单独重跑 12 过
- 9 条红在 7 份里：`action-ledger`、`l16-festival-overlay`、`press-feedback-coverage-contract`、`r17-l17-journey`、`sky-forlist-1220`、`reduced-motion-coverage-contract`、`wx-key-empty-q107c`。主线上同样这几份也红，没有新增
- `action-ledger` 第一次红是生成文件还没做好；做好后重跑，主线和这支都是 46 过 2 红，同样两条
没跑：开发者工具、真机

### 1. [一般] 纸本毛边用的写法，Skyline 可能不认（记后补，要真机看）
- 位置：chengyinhub-xcx/components/proto-pop/sheet/index.wxss 的 `.sh--cut`；chengyinhub-xcx/pages/playkit/components/proto-bag/index.wxss 的 `.is-dice.pb--paper .pb-btn`
- 用的是 `clip-path`。仓库自己的清单（`docs/delivery/routes16-1219/skyline-inventory-full.md:100`）写官方属性表没列它，不认就当没写
- 看到：不认的话毛边变直边，卡片和按钮照样能用，不会空
- 把握：读代码和清单看到的，没有真机

### 2. [一般] 119 处样式要统一登记（记后补）
- 把握：跑出来的

## 收尾时对新主线 324d59f53 又验了一次
试合并没有冲突；面板自己的 3 份测试 → 41 过 0 红，没有重跑全部 269 份。
