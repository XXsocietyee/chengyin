# r5-die 骰子本身，滚和停逐帧对网页

只写 `components/run-die/**`（`engine/glyph.js`、`engine/digits.js` 除外，r4-a 在做）、`docs/delivery/dice-run/{shots,status}/r5-die*`、`compare/run-die.md`。

1. 拎起来、甩出去、滚、磕地、停、亮起来：四套主题逐帧和网页并排，看材质、棱边、影子、反光、数字。
2. 停下来的位置：留边已从 16 改成 40 像素（量过：每 1000 把从切 2～49 次变成 0 次）。确认落点 1000 次的测试照过、不压着对手那颗、不挤到气泡，停的位置看着还自然；镜头推近最大 1.28 倍时整颗都在屏幕里。把「整颗都在屏幕里」写成一条测试。
3. 掷出 1、掷出 20、幸运那颗、幸运 0～5 的样子。
4. 减弱动态、没有显卡时的退路各一张。

## 都一样的
- 从 `origin/dice/dice-integ` 拉分支，草稿 PR 目标 `dice/dice-integ`，正文第一行 `STATUS`。上一轮（r3-b、r3-d）推过的都已经在里面，接着做，别重来。
- **每做完一小块就提交并推一次，最多隔 10 分钟**。上一轮撞上用量上限，没推的全丢了。
- 真宠物的图：`git fetch origin dice/pet-art`，目录 `pet-art/<宠物>/<动作>.webp`（临时分支，不合并）。地面用 `run-ground` 本体。不许再用方块、圆片代替。
- 网页是 `proto/dice-run` 的 `proto/run/site`，左网页、右小程序，**两边同一组数、同一毫秒**。
- 要交的图：四套主题；赢和输；幸运那颗；掷出 20、掷出 1；只剩一颗心；屏宽 320、390、430。用不上的写明用不上。每张不超过 200 KB，放 `docs/delivery/dice-run/shots/<编号>/`；状态和还差的逐条写 `docs/delivery/dice-run/status/<编号>.md`。
- 减弱动态的类名写成 `xx--reduced`，再写一条 `animation: none`，检查器只认这个。
- Skyline：transform 里不用 `em`，`setData` 的字段明写出来，按钮带 `hover-class`。颜色写死的地方行尾标 `/* ds-ok 用途 */`。
- 只在自己的文件里改；要动别人文件的，把补丁原文写进状态文件。

## 又看出来的
- 滚的时候网页不震，`run-die/engine/play.js` 单独用时也把磕地的震动去掉。
- 星尘的地：网页近处只有很淡的细点，这里又亮又密。这是 `run-ground` 的，查清哪一行、改成多少，补丁写进状态文件。
