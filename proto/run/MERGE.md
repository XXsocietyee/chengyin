# 网页总稿 `finale/web-final`（12-24）

一支里要有：四套进场（星尘用黑洞 A、城市、纸本、末世）、掷骰、故事页、护照新定稿，票夹进、票夹出，走两遍不刷新。
样子各认一个来源，都是业主看过的，**设计一点不改**：
| 段 | 认谁 |
|---|---|
| 护照 | `origin/finale/book-flip` 85bab4f3 |
| 星尘进场 | `origin/finale/hole-a` c131c6b1（现在是默认，不用带参数） |
| 城市进场 | `origin/finale/in-cyber` f261f5df |
| 纸本进场 | `origin/finale/in-paper` cc541c6e |
| 末世进场 | `origin/finale/in-survival` 6cf2ad97 |
| 连线、换外观、返回 | 本支原来的 join-all（a15811d5） |

## 已经并好
护照的新文件和素材、`hole-a.js`、`build.py` 的清单、`badge` `tally` `sticker` `book-stardust` `book-cyber` `book-survival` `core` `dream`。
「跟我摇骰子」、分点的数字、加成加了 `data-noink`：不然自动补对比度会在屋里还黑的时候把字写死成白，亮纸上看不清。

## 还要做
1. `src/fin/book.js` 现在整份是 book-flip 的，join-all 加过的几处还没接回来。`proto/run/merge/book.js.txt` 是三方对照（拆成一句一行）。护照怎么动听 book-flip；join-all 里别处还在用的口子（换外观、章用各自那一枚、照片晚到重拍、`late`、返回再进来）接回来。地图那头如果 `RMAP` 的 `plate` 两边不一样，以能接上为准。
2. `src/fin/wallet.js`、`wallet.css` 现在是 join-all 的，照 `merge/` 里两份对照把 book-flip 的改动并进来。
3. 对过没有漏并的：`die.js`、`rmap.js`、`rmap.css`、`desk.js`、`kcard.*`、`seal.js` 等，book-flip 和本支不一样的逐个看一眼，护照要用的以 book-flip 为准，掷骰那屏要用的以本支为准。
4. `cd proto/run && python3 build.py` 重出 `site/`，不手改。
5. 减弱动态：点下去第一格会先露一下掷骰那屏，再从票淡过去。用真时钟四套各看一遍，修掉。
6. 做完删掉 `proto/run/merge/` 和这份以外过期的字条。

## 每条都要跑
- 四套各用真鼠标从票夹走到护照合上、回票夹、不刷新再走一遍；零报错。
- 护照那一条逐格和 book-flip 比：飞进来、连翻六张、盖章、再翻三张、合上，同一毫秒差多少写出来。
- 四套进场和各自来源逐格比一遍，交接那两格也比。
- 半路返回：进场、分点、地图、护照、清点。减弱动态。320×568。
- 纸本四种亮纸、星尘雪地、末世白：掷骰标题和数字都看得清，各截一张。
- `order.mjs` 四套、`mrz-check.mjs`、`walk.mjs`。慢的按外观拆开并行，一项都不少。
截图放 `shots-fin/web-final/`，单张不超过 600 KB，自己逐张看过；`说明.md` 写过了什么、还差什么、没验什么。
