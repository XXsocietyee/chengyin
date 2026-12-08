# Games round 5 — master 42f49f75 (#130 + #131 merged), all 4 looks, verified non-blank

kitsB's scroll fix works: inline cards now land at the prototype's position (Paper 38% → 22%).

| look | shots | median % (r4) | ≤10% |
|---|---|---|---|
| stardust | 35 | 14.0 (17.3) | 11 |
| paper | 35 | 22.4 (37.7) | 0 |
| survival | 35 | 39.2 (40.3) | 0 |
| cyber | 35 | 21.1 (24.8) | 2 |

Pairs: `shots/games-r5/pair-r5.png` (paper album, paper hidden, survival qaPick, cyber qaShot; proto left, mini-program right).

## kitsA
1. **album** — counter 1/4 and 上一张/下一张 render, but the photo area stays an empty frame although the image URL loads (same file renders in hidden). Find why the album image does not paint (fade-in class never applied? image mode / height 0?). Proto: photo fills a rounded frame below the title, counter, two buttons.
2. **hidden** — the photo is letterboxed (contain) inside a tall frame; proto fills the frame (cover) at the frame's size.
3. Then objectCard, pricePair, qaText rows (table below).
4. **Harness** (you own `_shot_states.js` games mode): (a) before `guardNetwork`, wait until `typeof wx.request === 'function' && getApp()` — on a freshly launched DevTools it throws `wx.request not exists` and every look fails; (b) the album/hidden fixture photos `a.jpg…d.jpg`, `hidden.jpg` are not in the fixtures folder, so `img()` returns '' — point them at the route photos that exist (`9914611.jpg` cat, `9914612`, `9914613`, `9914601`), matching proto PIC(i) = route stop images.

## kitsB
1. **qaShot** — prototype shows the full-screen camera (title 拍一张“梧桐”, viewfinder, shutter, 从相册选 / 跳过拍照); mini-program shows an inline 拍照打卡 card. Match the prototype.
2. Still open from r4: **steps** and **dice** are inline in the prototype (`modeOf` = inline: only album, shake, react, countdown, predict, random, stopwatch, hidden are full; branch is pop).

## Per-shot diff (%), worst first

| lane | look | game | diff |
|---|---|---|---|
| kitsA | survival | album | 64.44 |
| kitsA | paper | album | 63.26 |
| kitsB | survival | photoCheck | 60.02 |
| kitsA | survival | pricePair | 59.85 |
| kitsA | survival | hidden | 58.84 |
| kitsA | cyber | album | 58.57 |
| kitsA | survival | objectCard | 55.24 |
| kitsA | cyber | objectCard | 55.2 |
| kitsA | stardust | objectCard | 55.16 |
| kitsA | paper | hidden | 55.02 |
| kitsA | paper | qaText | 54.96 |
| kitsA | paper | objectCard | 54.59 |
| kitsB | cyber | qaShot | 53.43 |
| kitsB | cyber | photoCheck | 53.21 |
| kitsB | stardust | photoCheck | 51.83 |
| kitsB | survival | qaShot | 50.9 |
| kitsB | paper | photoCheck | 49.54 |
| kitsB | survival | react | 49.54 |
| kitsB | stardust | qaShot | 48.15 |
| kitsA | cyber | hidden | 47.8 |
| kitsA | stardust | album | 47.11 |
| kitsA | survival | qaText | 46.17 |
| kitsA | paper | music | 45.67 |
| kitsA | survival | estimate | 44.91 |
| kitsB | paper | qaShot | 44.74 |
| kitsB | survival | steps | 44.46 |
| kitsB | paper | react | 43.34 |
| kitsB | paper | steps | 43.28 |
| kitsA | survival | qaPick | 43.19 |
| kitsA | survival | sort | 42.73 |
| kitsB | survival | scan | 42.31 |
| kitsA | survival | match | 42.17 |
| kitsA | stardust | hidden | 41.99 |
| kitsA | survival | music | 41.35 |
| kitsA | survival | hangman | 41.28 |
| kitsA | stardust | pricePair | 41.09 |
| kitsA | paper | pricePair | 40.93 |
| kitsA | survival | classify | 39.27 |
| kitsA | survival | note | 39.21 |
| kitsB | survival | dice | 38.71 |
| kitsA | cyber | pricePair | 38.58 |
| kitsB | survival | typeIn | 38.39 |
| kitsA | survival | profile | 37.9 |
| kitsB | survival | coin | 37.46 |
| kitsA | survival | mixer | 36.47 |
| kitsA | survival | bingo | 35.22 |
| kitsB | survival | check | 35.03 |
| kitsB | cyber | react | 34.45 |
| kitsB | stardust | react | 34.27 |
| kitsB | survival | compass | 33.77 |
| kitsA | paper | classify | 33.59 |
| kitsB | survival | quiet | 33.48 |
| kitsB | survival | shout | 33.27 |
| kitsA | cyber | qaPick | 33.11 |
| kitsA | survival | barter | 32.73 |
| kitsB | paper | typeIn | 31.22 |
| kitsA | paper | hangman | 30.83 |
| kitsB | survival | shake | 30.66 |
| kitsB | cyber | scan | 29.88 |
| kitsA | paper | estimate | 29.59 |
| kitsB | cyber | steps | 28.79 |
| kitsA | survival | predict | 28.67 |
| kitsB | cyber | typeIn | 27.76 |
| kitsA | paper | branch | 27.41 |
| kitsA | cyber | qaText | 25.73 |
| kitsA | cyber | classify | 25.15 |
| kitsA | cyber | music | 23.3 |
| kitsB | paper | coin | 22.89 |
| kitsB | paper | compass | 22.86 |
| kitsA | paper | match | 22.39 |
| kitsA | paper | random | 21.93 |
| kitsB | paper | check | 21.58 |
| kitsB | cyber | dice | 21.3 |
| kitsB | cyber | shake | 21.19 |
| kitsA | cyber | predict | 21.14 |
| kitsB | cyber | coin | 21.07 |
| kitsA | paper | profile | 21.06 |
| kitsB | paper | dice | 21.05 |
| kitsA | paper | predict | 20.82 |
| kitsA | cyber | hangman | 20.71 |
| kitsA | cyber | match | 20.7 |
| kitsB | paper | scan | 20.67 |
| kitsA | paper | sort | 20.2 |
| kitsA | paper | note | 19.97 |
| kitsB | stardust | check | 19.74 |
| kitsB | cyber | check | 19.69 |
| kitsA | survival | random | 19.58 |
| kitsA | cyber | sort | 19.54 |
| kitsB | survival | stopwatch | 19.45 |
| kitsB | paper | shake | 19.21 |
| kitsB | survival | countdown | 19.07 |
| kitsA | cyber | estimate | 19.02 |
| kitsA | paper | qaPick | 18.54 |
| kitsB | cyber | compass | 18.4 |
| kitsA | cyber | note | 18.04 |
| kitsA | paper | bingo | 17.41 |
| kitsB | stardust | typeIn | 17.19 |
| kitsB | paper | stopwatch | 17.15 |
| kitsB | stardust | steps | 16.67 |
| kitsA | cyber | profile | 16.4 |
| kitsA | stardust | estimate | 16.33 |
| kitsB | stardust | coin | 15.86 |
| kitsA | stardust | profile | 15.82 |
| kitsB | stardust | scan | 15.67 |
| kitsB | stardust | dice | 15.6 |
| kitsA | stardust | hangman | 15.47 |
| kitsA | survival | branch | 15.14 |
| kitsB | cyber | shout | 15.08 |
| kitsA | paper | barter | 15.05 |
| kitsA | paper | mixer | 14.97 |
| kitsA | cyber | bingo | 14.96 |
| kitsB | paper | countdown | 14.87 |
| kitsA | stardust | match | 14.79 |
| kitsA | stardust | sort | 14.0 |
| kitsB | paper | quiet | 13.48 |
| kitsA | cyber | barter | 13.45 |
| kitsA | stardust | classify | 13.42 |
| kitsA | cyber | mixer | 13.41 |
| kitsA | stardust | qaText | 13.39 |
| kitsA | stardust | note | 13.09 |
| kitsA | stardust | music | 12.71 |
| kitsA | cyber | branch | 12.65 |
| kitsA | cyber | random | 12.62 |
| kitsA | stardust | qaPick | 12.57 |
| kitsA | stardust | predict | 12.54 |
| kitsB | paper | shout | 11.21 |
| kitsB | cyber | quiet | 10.36 |
| kitsB | stardust | shake | 9.49 |
| kitsB | stardust | quiet | 9.29 |
| kitsB | stardust | compass | 9.23 |
| kitsA | stardust | barter | 9.2 |
| kitsA | stardust | bingo | 8.3 |
| kitsA | stardust | branch | 8.09 |
| kitsA | stardust | random | 7.77 |
| kitsA | stardust | mixer | 7.01 |
| kitsB | stardust | shout | 6.01 |
| kitsB | cyber | countdown | 5.87 |
| kitsB | stardust | countdown | 5.5 |
| kitsB | stardust | stopwatch | 5.16 |
| kitsB | cyber | stopwatch | 4.82 |
