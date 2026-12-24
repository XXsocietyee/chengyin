# q-choice · 选择题「竹简卷轴」（纸本、城市）

外壳按 `../q-shell/API.md` 用它，没有另外的属性和事件。

- `engine/model.js` 手和状态，纯函数；`engine/type.js` 排字；`engine/draw.js` + `engine/shaders.js` 画；`pet.js` 宠物的句子和站位。
- 画布一块，webgl，盖住 `area.top - 26` 到 `area.bottom + 26`。不可见时停。
- 大字用 `CyMaShan`，画布里走 `q-kit/pen.js`；字体没到时是系统楷体。
- 拿不到 webgl、着色器没编过：换成一列普通的句子，挤在题面下面，点一下就选，回执一到就算完；回应写在题面下（外壳那行字对竹简不显示，这里自己写）。
- 读屏：每句一个按钮，连点两次选它。
- 成品图走 `q-kit/shot.js`。

自测 `node chengyinhub-xcx/tests/playrun/m5-7/choice.test.js`。截图 `demo.js`。
