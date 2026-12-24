合在一起：dice/guard d27fbc892、dice/pics-a 5c92e7382、dice/pics-b 3ea46c676（后来推的 31d0dcd7d 只有图和测试）（里面带着 #721），合进 feat/dice-run 9f2bfd1b9（`questions-integ` 已经在里面）
结论：三个可以一起合。合在一起没有多出来的毛病

冲突都好收：`q-shell/index.wxml` 一处（怎么收见 `dice__guard.md`）、`src.gen.js`（重新生成）、测试文件两处（`cmp-image/six.js`、`m5-2/wiring.test.js`）。

| 脚本 | 多少种 | 不对 |
|---|---|---|
| `hurry.js` 错了马上改 | 6708 | 0 |
| `swap.js` 连点不同的题 | 168 | 0，最多两块画布；开关 40 次内存稳住，不剩定时器 |
| `again.js` 重新来过 | 48 | 0 |
| `petwait.js` 宠物不来、不回话、被打断 | 648 | 0 |
| `hands-more.js` 来电、切后台、左边滑进来、左边搭一根 | 48 | 0 |
| `sortback.js` 分类交错、没回来就返回 | 4 | 0，都只错一次（上次是两次） |
| `limit.js` 限时的选择、选图 | 8 | 0（上次会掉回旧面板） |

最后又推了一次（guard、pics-a、pics-b 各一），`hurry`、`again`、`sortback`、手势和旧测试在最新一版上重跑过；其余几样是前一版（a25ca6921、a6b9e1caa、e17bc3705）的数，差的只有外壳和选字怎么发数据、纸本开场的基线。
更早一版（questions-integ 9d59661ab 加四个旧提交）也整套跑过，同样全过。

## 旧测试
`tests/playrun` 68 份 → 63 份过。红的：
- `m7-e/story-die`、`story-page/page`、`m7-i/page`：`feat/dice-run` 自己也红
- `feel/open`：多出来的 9 条，guard 带来的，见 `dice__guard.md`
- `guard/hands`：多出来的，只是测试按的位置，挪了就 36 样全过，见 `dice__guard.md`
- `m5-2/wiring`：`feat/dice-run` 红，合好以后绿了

`m7-i/page` 红的那条叫「没开掷骰的主题：不多节点、不发请求……」，听着像碰了硬规矩，查过不是：没开掷骰的那一半全对，一个请求没多。红的是最后一句数开了掷骰的那次，多取了一样，测试的数旧了。`feat/dice-run` 早就红着，最好顺手改掉。

没跑：真机、开发者工具、`ci/xcx-check.sh` 整套。门禁脚本是在早先那一版上跑的，没有多出来的。
