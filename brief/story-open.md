# story-open：第一章开场不空、不跳
先读 规矩.md、story-手机共同.md。从 origin/dice/fix-phone1（07a62606 或更新）切 dice/story-open。
能动：pages/play/utils/play-order.js（_orderBegin 和 STEPS 不许动，finale 正在那里加一步）、pages/play/index.js 里章节进场那几段（_scheduleChapterEntrance、_runChapterEntrance、_releaseChapterEntrance、_clearChapterEntrance）、章节门组件 #chapterFlip、章名和顶栏进场的样式，和它们的测试。不动点站、定位、题。

## 第 11 条：封面点「开始阅读」以后空屏
手机上：封面 → 只剩星空约 1 秒 → 全黑约半秒 → 字才淡进来。第一章和第二章都这样。
要的：封面走着的时候，故事页已经在底下铺好；从封面到字，每一帧屏上都有封面的字或者故事的字，不空不黑。
查到的：和 _orderCover、_orderLand、_orderEnter 有关；第一章以外的章走 _runChapterEntrance，先量再放。先逐层记清楚空在哪一层，再改。网页的样子在 origin/finale/web-final，章节门到第一段那一截，四套都看。

## 第 15 条：第一章的字先出在中间，过 2 秒整块往上跳
手机上：章名和第一段先出现在屏幕中间，约 2 秒后顶栏进来，整块往上跳一大截；第二章也跳。
要的：字第一次看得见时就站在最后的位置，一格不动；顶栏、后面的段落、按钮后到，只淡入。第一章和后面每一章都一样。
查到的：第一章本来有 _orderEnter 专门做这件事（_lead 为真才走），手机上没生效，像是 _chEnterPending 或 _lead 没立起来，落回了 _runChapterEntrance 那条先居中再上移的路。查清为什么没走到，并让开了掷骰的后面几章也用不移动的那种。上一章还留在上面的（连着往下读的那种），章名落在哪里也要一次到位。
测：四套外观，第一章、第二章、重进、减弱动态。每 50 毫秒记章名的位置，从第一次看得见到最后，最多差 1 像素；同时屏上有字的层不为空。
