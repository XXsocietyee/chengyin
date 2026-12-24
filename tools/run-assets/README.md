# 掷骰素材：切字体、查宠物图

切出来的文件在 `out/`，不进仓库；这里只有脚本、字表、许可。

## 装
```sh
python3 -m venv /tmp/run-assets && /tmp/run-assets/bin/pip install fonttools==4.69.1 brotli==1.2.1 pillow==13.0.0
PY=/tmp/run-assets/bin/python
```

## 跑（在 `tools/run-assets/` 里）
| 命令 | 做什么 |
|---|---|
| `$PY fonts.py` | 从官方地址取原字体（核对 sha256），切好放进 `out/` |
| `$PY fonts.py --check` | `out/` 和 `assets-manifest.js` 的 `fonts` 对得上，字没漏 |
| `$PY fonts.py --compare` | 重新量整包和分段的体积 |
| `$PY heavy.py` | 护照的特黑字，裁好放进 `out/fonts-2/`，许可在旁边。护照没挂上以前不进清单 |
| `node manifest-check.js [clips.js]` | 宠物图清单和宠物组动作表一致，五个宠物一致 |
| `$PY sheets.py <目录>` | 每张宠物图的尺寸、帧数、解开后内存（单张 ≤ 17 MB，一边 ≤ 4096；超过 2048 的标「iPhone 待真机」） |
| `node --test test/*.test.js`、`$PY test/test_sheets.py` | 检查脚本的自测 |

宠物组合进来之前，`clips.js` 从分支上取：
`git show origin/dice/pet-integ:chengyinhub-xcx/pages/playrun/components/run-pet/clips.js > /tmp/clips.js`

`sheets.py` 的目录按 `<宠物>/<动作>@stage.webp`、`@small.webp`、`<宠物>/still@small.webp` 放。

## 要上传的
放到同一个前缀下，保持相对路径；上传后组长给 `fonts` 的 `file` 补前缀。换字体改用 `fonts-2/`，不覆盖旧的。

| 相对路径 | 注册名 | 字数 | 字节 |
|---|---|---|---|
| `fonts-1/ma-shan-zheng.woff2` | `CyMaShan` | 3645 | 1,597,628 |
| `fonts-1/lxgw-wenkai.woff2` | `CyWenKai` | 3666 | 815,452 |
| 合计 | | | 2,413,080 |

桶要允许跨域读取，做法见 `chengyinhub-xcx/docs/发版checklist.md`「故事手写体」。

## 为什么切成一整个文件
字节，woff2，常用 3500 字按用得多少排，每段 500 字，第一段带标点：

| | 马善政 | 文楷 |
|---|---|---|
| **整包（选这个）** | **1,597,628** | **815,452** |
| 整包存成 woff | 1,861,144 | 1,053,912 |
| 分 7 段，全部加起来 | 1,644,160 | 925,356 |
| 只写「等她来拿」：2 段 | 423,992 | 232,924 |
| 样例故事一段：5 段 | 1,138,132 | 636,972 |
| 故事加六句玩家的话：6 段 | 1,388,996 | 780,608 |

- 一局下来要取 7 段里的 6 段，马善政省 13%，文楷省 4%。
- 每段要用不同的名字注册，全部字体栈都得跟着写七个名字；玩家边写边取，同一句话里的字会一个个变样。
- 文楷只在纸本用，马善政只有毛笔字用，按主题和题型取，一局不一定两个都要。

## 字表
- `chars/common-3500.txt`：《通用规范汉字表》一级字，3500 个，按常用程度排（次序由 jieba 词频算出，MIT）。
- `chars/extra.txt`：样例主题、宠物名里不在 3500 内的字，加标点。
- 马善政原字体没有「啰」「瞭」和 `·→←↑↓①–⑩□○●・`，这些用系统字体显示。
- 3500 以外的字（多见于人名地名）也用系统字体。加上二级字 3000 个，马善政变成约 3.0 MB，文楷约 1.5 MB。
- `chars/place.txt`：站名里常见、3500 以外的地名字，只有特黑字用。

## 许可
两套都是 SIL OFL 1.1，全文在 `licenses/`，版权和许可也留在切好的文件里。霞鹜文楷的保留字体名另有许可：只为网页字体切小、转格式，可以沿用原名。

特黑字是思源黑体 Heavy，SIL OFL 1.1，全文在 `licenses/SourceHanSans-OFL.txt`。许可保留了「Source」这个名字，裁过的叫 `CyHei`，版权和许可留在文件里。
