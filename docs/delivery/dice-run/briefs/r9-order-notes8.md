# r9-order：web-gun 已经合进 web-bing，合一次就齐

- `r9-order-notes7.md` 里的两次合并改成一次：直接合 `dice/web-bing` 3b1b6510，掷出 20、末世滚动、返回只有一只阿蓬都在里面。
- `dice.js` 冲突时，返回那段用 web-bing 的 `hand()`；开局按返回去哪里照你的先后（回票夹）。
- 查一处：web-gun 看到开局按返回约 0.65 秒时整屏黑一下再亮，是 `stage.js` 摘掉 `st-back` 时新一页的淡入又从头放了一遍。你那边开局返回是去票夹，看还会不会黑；路上掷骰返回故事页也看一遍。会黑就修，写进 `order.mjs` 的检查。
- 用 `proto/run/check/one-pet.js` 跑一遍，四套都只能有一只阿蓬。
