'use strict';
/* 护照的时刻，毫秒，每段从自己的 0 算起。整段照抄 finale/book-flip（85bab4f3，业主看过的定稿）的 proto/run/src/fin/book-time.js，不在这里改数。
   那边定稿变了就重抄一次；只有合上那一段照业主的话收短了。别的文件都从这里读，不另写一份。 */
const HOME = .54, quick = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.map((n) => Math.round(n * HOME)) : Math.round(v * HOME)]));
const BOOK_T = {
  /* 护照出现：影子先到，从镜头边上飞进来，碰到桌面，停半拍让背景荡开；掀开封面，一页页翻到这一页，照片落上去，停住等「盖章」。
     cover 掀封面，flip 每一张什么时候起、翻多久，rest 照片和光 */
  pass: {ms: 5600, shade: 0, land: 1060, open: [1560, 5500], cover: [1560, 2420], flip: [[2260, 640], [2470, 520], [2640, 480], [2790, 470], [2950, 520], [3150, 720]], rest: [3820, 5500]},
  /* 盖章：章碰到纸，章抬走 */
  press: {ms: 1700, hit: 560, gone: 860, look: {stardust: {hit: 620, gone: 1000}}},   // look：那一套的章自己的两拍，业主过过的，不动
  /* 往后再翻几页，停在第二页，东西一样样落上去，停住等玩家翻、点，等「回到票夹」 */
  tally: {ms: 3420, turn: [120, 1500], flip: [[120, 660], [390, 600], [720, 780]], items: [1500, 3200]},
  /* 停住的时候手翻一页：松手以后收完要多久；停在第一页就按「回到票夹」，先用这么久翻回第二页，再走 home */
  hand: {settle: 620},
  /* 合上：封面盖到底，压出一口气，停半拍，书退走，票升上来，看不见书，两边的票进来。side 票夹的标题和按钮：票还在往上走就跟着出来，一起到位；都到位了不多停，沉的那一下收住就换过去。wait 票夹还没下好就停在这一刻的封面上等，书退走以前。
     业主定：整段比定稿快，一拍不少，按 HOME 一起收 */
  home: quick({ms: 3500, shut: 820, breath: [820, 1500], wait: 1700, go: [1860, 2380], rise: [1940, 2660], gone: 2680, hit: 3080, side: [2300, 2660]}),
};

// 减弱动态的短版：不飞、不翻、不砸，每段直接是演完的样子，数是淡进淡出要的毫秒。星尘照网页 core.js 的 plan；另外三套直接出，只有合上那一下暗下去、票亮出来
BOOK_T.still = { stardust: { pass: 500, press: 0, tally: 700, home: 500 }, paper: { pass: 0, press: 0, tally: 0, home: 320 }, cyber: { pass: 0, press: 0, tally: 0, home: 320 }, survival: { pass: 0, press: 0, tally: 0, home: 320 } };
// 整条连着走的钟：每一段从第几毫秒起
BOOK_T.from = { pass: 0, press: BOOK_T.pass.ms, tally: BOOK_T.pass.ms + BOOK_T.press.ms, home: BOOK_T.pass.ms + BOOK_T.press.ms + BOOK_T.tally.ms };
// 这一本每段多长
BOOK_T.long = (look, still) => (still ? { ...BOOK_T.still[look] } : { pass: BOOK_T.pass.ms, press: BOOK_T.press.ms, tally: BOOK_T.tally.ms, home: BOOK_T.home.ms });

module.exports = BOOK_T;
