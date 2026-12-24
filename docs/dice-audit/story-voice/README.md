# 声音和念头

现状和要 base 补的字段在 `核对.md`。

## 图
- `星尘/纸本/末世/城市-390x844.jpg`、`-407x904.jpg`，纸本、城市另有 `-320x568.jpg`。从左到右：HP 3 幸运 0｜HP 1 幸运 5（窗外亮一点）｜得到念头（长的那句还在出）｜想通了
- `出字-心-*.jpg`、`出字-心剩一-*.jpg`：0、130、260、390、560、900 毫秒六格，后一种是 HP 剩 1

浏览器画的真故事页，**Skyline 和真机没验**。句子是占位的。「获得」那张卡截图台里没有画出来，只有测试验过它排队、只来一次。重拍的命令在 `chengyinhub-xcx/tests/playrun/story-voice/shoot.js` 开头。

## 怎么做的
- 样子和出字：`components/story-voice/`、`story-thought/`。读到了才出由两个组件共用 `story-voice/seen.js`
- 哪一句定下来、念头放哪、线索、宠物让一让：`story/voice.js`，记在本机这一局（`story-resume.js` 的 `vo`、`th`）
- 四套配色 × 五种，声音的字对底色最低 5.29（末世雾），名字最低 6.09（纸本宣纸）。照底色算的，没算背景图
- 授权了微信运动却取不到步数，原来连念头都不领；开了掷骰的照样领，只是不算步数
- 大小：`pages/play` 多 1.6 KB，`playrun` 多 25.0 KB（没压缩）

## 跑过的
- 新写的 65 条全过；在没改的 `a19feac8d` 上全红
- story-page、story-back、q-stuck、bag、m7-f：全过
- m7-aa/same：6 条红。没改的那份同样 6 条红，72 步的指纹逐一对过，71 步一样；颂歌「进故事」那一步第一次不同，两边各单独重走三遍都一样
- 用到这些文件的单测 518 个文件：我带来的一条（`index.wxml` 行数）已改好。其余红过的文件照 CI 先生成台账，两边各重跑一遍，红的是同样 7 条
- `ci/xcx-check.sh`：没过。红的 9 道在没改的那份上同样红，没有新红的门

整套没派。

## 顺手看到、没动的
`dice/base-9` 里 `subpackagePass/run/components/run-die/engine/body.js` 引用 `./shadow`，那个目录里没有 `shadow.js`（正文那份 `pages/playrun/components/run-die/engine/` 有）。截图台因此打不了包，票夹里那颗骰子很可能也起不来。交给 base。
