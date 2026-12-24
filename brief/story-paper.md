# story-paper：纸本故事页的真纸和毛笔字（业主点名，最先）
从 dice/pack-8 切（已推了的话），没有就从 dice/pack-7 切。只往 dice/story-paper 推。

## 现在手机上
纸本故事页一块平色，没有纸纹：掷骰的深色、没掷骰的米黄都一样。电脑上看得见。安卓真机，Skyline。
## 已经查到的
- 纸纹在 `pages/play/index.wxss` 的 `--lk-tex`，由 `.look-tex` 那一层画，`background: var(--lk-tex); mix-blend-mode: var(--lk-tex-blend)`，heavy 那档还有 `filter: contrast(1.4)`。
- 每一色都是好几层背景叠着（渐变 + SVG），蓝、白等几色的 SVG 里还有 `feTurbulence`。
- 官方表（2026-10-16 版）：background-image 不支持多张图片；mask-image 不支持多张；filter 不支持 url、不支持几个函数叠用；z-index 不支持层叠上下文、只对兄弟节点生效；inline 布局不支持，inline-block 只在 text 里能嵌套。mix-blend-mode、clip-path 表里没写，当成「不知道」。
- **线索**：同一台手机上，没掷骰城市线的出发页（`.st-intro--brief`，也直接用 `--lk-tex`）纸纹是出来的。所以先对比这两层差在哪：混合模式、层级（被底色或正文盖住）、尺寸是 0、`position`、父节点。把真原因写清楚，再改。查不出来就写「没查出来」，别编。

## 要做成
1. **真纸**：找 CC0 的真纸扫描（ambientCG、Poly Haven 这类，写明出处和许可），烘成五色各一张。看得见纤维、几道折痕、边上旧一点。上下能无缝接着滚，跟着字一起走，不是钉在屏上。用普通的 `<image>` 直接铺，不靠混合模式、SVG 滤镜、多层背景。五色的底色照 dice/pack-7 里 `scene.js` 那五张纸本故事底（paper-*-story），别差太多，掷完骰子回故事不跳色。每张 ≤ 180 KB 的 webp，宽 1080；不进小程序包，放 `docs/dice-audit/story-paper/assets/`，文件名带指纹，组长传。地址表留好，图没到或取不到时用现在的底色，不闪。
2. **毛笔字**：一字一字写进来，墨先湿后干，边有一点洇，和纸的纹理咬在一起。清楚第一：停下来以后正文对比 ≥ 7:1，读着不累。先查现在的 `tfx--ink` 等（`filter: blur`、`clip-path`、逐字排版）哪几条在 Skyline 上会失效，换成能演的写法。停下来以后是系统的字，不留画布。
3. **另外三套出字**照网页各自的（星尘对焦、末世凝出、城市打字），一样逐条查，失效的换掉。网页在 origin/dice/web-one。
4. 滑动 ≥ 50 帧；减弱动态时字直接出、纸照样有。读屏念整句，不逐字念。
5. 没开掷骰的纸本主题一起修，样子要和电脑上现在看到的一样，不改设计。`.look-tex` 别的页面也在用的，一起看。
6. 纸本·蓝压深字对比最低只有 6.0，字底下再提亮一点。

## 交什么
先推一个最小的样子（一色真纸 + 一段字）再做全，第一推写 STATUS: PARTIAL。测试要会红；跑 `tests/playrun` 里 story、skins、m7 相关和 `m7-aa/same.test.js`，和起点同一头比。390×844 五色停住的图、出字的逐帧拼条，放 `docs/dice-audit/story-paper/`，自己逐张看，和网页并排。写一份 `docs/dice-audit/story-paper/给App.md`：五张文件名、指纹、宽高、怎么接缝、字咬进纸里的几个数（透明度、洇开多宽、湿到干多久）。PR 对 feat/dice-run，不派整套 20 片。
