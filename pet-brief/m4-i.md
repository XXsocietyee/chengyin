# M4-i 按下去的反馈、减少动态、读屏、写死的颜色
归你改：`run-pet`、`run-pet-mode`、`run-ground` 三个组件的 `index.wxml`、`index.wxss`；为了读屏和按压要补的字段，可以在这三个 `index.js` 里各加一小段，不动别的段。

1. 先找到仓库里管这些的检查：`chengyinhub-xcx/tests/unit` 下的 `reduced-motion-coverage`、`press-feedback-coverage`、`motion-property-ratchet`，跑一遍，把这三个目录报的全改对。不改检查本身，不加豁免。
2. 能点的都有按下去的反馈：普通按钮用 `hover-class`；整屏接手势的那一层用条件式 `hover-class`（按到东西才有，空地没有），不许整屏变暗。
3. 减少动态：组件根节点在 `reduced` 时加一个 `--reduced` 的类，类下面所有循环和进出动画停掉、直接到最后的样子。逐个查 `.rp__say`、`.is-na`、`.is-nb`、`.rm__slot.is-no`。
4. `run-pet-mode/index.wxss` 里过渡宽高的那处改成 `transform`；`run-pet/index.wxss` 里自己写的曲线换成 `--cy-ease-*`。样子和时长不变，前后各截一张对一下。
5. 模板里的文字字段给空值兜底（例如 `{{way.m}}`），不会显示 `undefined`。
6. 写死的颜色能用皮肤变量的换成变量；地面固定色（四套地面不跟配色）留着，行末写 `/* ds-ok: 原因 */`。
7. 读屏，名字照网页 `pet.js`：戳它的按钮 :103、小游戏进度 :124、要聊的东西 :134、整块 :157、不在的那一面 :157（要整块藏掉）、切换条 :154 和 :157、给它看的东西 :114、画面那块画布 `play3d.js:12`。宠物一律念它自己的名字（`pets.js` 的 `petOf(id).name`），不写死「阿蓬」。打字、麦克风、发送不做，已定。
8. `run-pet-mode/games/extra-demo.js` 挪进 `run-pet-mode/test/`，引用一起改；正式代码不许再引用它。
