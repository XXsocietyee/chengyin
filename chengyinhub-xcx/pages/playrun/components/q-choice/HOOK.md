# q-choice · 选择题「竹简卷轴」（纸本、城市）

外壳按 `../q-shell/API.md` 用它，没有另外的属性和事件。

- `engine/model.js` 手和状态，纯函数；`engine/type.js` 排字；`engine/draw.js` + `engine/shaders.js` 画；`pet.js` 宠物的句子和站位。
- 画布一块，webgl，盖住 `area.top - 26` 到 `area.bottom + 26`。不可见时停。
- 大字用马善政（`CY MaShan`）。谁来加载还没定；没加载时退到系统楷体，字能看，笔画不一样。
- 拿不到 webgl、着色器没编过：换成一列普通的句子，点一下就选，题照样能做完。
- 读屏：每句一个按钮，连点两次选它。
- 成品图走 `q-kit/shot.js`。

自测 `node chengyinhub-xcx/tests/playrun/m5-7/choice.test.js`。截图 `demo.js`。
