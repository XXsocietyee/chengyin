# r13-win：阿蓬换新图、合 r13-paper，两件都要在这支上做

## 1. 阿蓬的六个动作要换新图，得把宠物组那套一起带上
宠物组的 `dice/pet-next`（PR #780）把阿蓬的 `talk`、`walk`、`walkr`、`walks`、`sniff`、`cheer` 换成一格 420×420 的新图。我们现在按 480×508 的格子画，新图一上，真机就会像第一批图那样缩小、悬空。所以 `r13-win-more6.md` 里「产品代码不用改」只对现在线上这批图成立。
- 把 `dice/pet-next` 最新的并进来。`components/run-pet/`、`components/run-ground/`、`skins/assets-manifest.js` 要一整套，格子由 `run-pet/clips.js` 的 `boxOf` 认。和 r13-paper 在 `run-ground` 上有冲突就两边都留。
- 我们自己写死 480×508 的地方都改成照 `boxOf`：`run-win/engine/shaders.js` 约第 70 行（.6875、.0748、.6496）、`run-ground/scene.js` 里 480/330、508/330 那几处、`run-duel/engine/pet-port.js`。用 `grep -rn` 再找一遍，在状态里列出来。
- 测试：两种格子的图，画出来的脚底和身高一样，照在身上的光也对得上。
- 拍图时六个动作用新图（地址在它的 `assets-manifest.js`，取不到就写没取到），其余用 `dice/pet-art`；`r13-win-more6.md` 里「图宽不是 2880 就报错」改成按这个动作该有的格子查。

## 2. 合 `dice/r13-di`（9a084d84），打上它的补丁
`status/r13-di-duel.patch` 两处：镜头动了告诉地面；输赢那层「天」别盖住城。补丁第 2 处在红纸赢后，城顶上方还露一小截红格线，一起修掉。赢后远处的城比网页亮（红纸 47 对 83），照网页压下去。

## 3. 审代码的组要一张矮的宠物
五只里挑麻薯或咕嘟，末世「等着扔」和「赢」各拍一对：光点、气泡、脚下的影子都要跟着它的个头走。

先后：合 pet-next → 合 r13-di → 四套主题各拍一对 → 返回那段。每合一支推一次。
