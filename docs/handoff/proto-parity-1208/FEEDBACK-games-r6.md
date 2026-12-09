# Games round 6 — master 04c52734 (#133 + #134 merged), all 4 looks

Album photos now paint (−13 to −21 points in every look) and pricePair improved (−5 to −8). qaShot got worse in every look (+3 to +12) after #133.

| look | shots | median % (r5) | ≤10% |
|---|---|---|---|
| stardust | 35 | 13.4 (14.0) | 11 |
| paper | 35 | 22.1 (22.4) | 0 |
| survival | 34 | 39.1 (39.2) | 0 |
| cyber | 35 | 20.7 (21.1) | 2 |

Heat maps: `shots/games-r6/<look>-default-<game>-start.heat.png` (proto / mini-program / diff).

**Survival update:** I recaptured all 35 Survival prototype shots with a 6 s settle wait, and the Survival heat maps in `shots/games-r6/` now use them. The median only moved from 39.1% to 37.2%, so the gap is real. Almost all of it is the page backdrop (see `survival-default-sort-start.heat.png`): the prototype's Survival play page is near-black with slow white dust specks, while the mini-program shows a slate-blue gradient with rain streaks. The cards themselves are close. The mini-program card also sits about 24 px higher than the prototype's (proto card top ≈ y 218 of 844).

## theme
1. **Survival play backdrop**: match the prototype's near-black page with sparse drifting dust (as in mp.html's survival look), and drop the slate-blue gradient and rain on the play page. Check every Survival heat map afterwards; the median should fall well below 30%.

## kitsB
1. **qaShot**: the round 4 viewfinder (#133) is not the prototype. Match the prototype's full-screen camera:
   - the live photo fills a rounded viewfinder (about 92% wide, 72% of the height, radius about 32rpx) with corner brackets and a 取景中 pill;
   - 拍一张“梧桐” is at the top left inside the photo, with a round ✕ at the top right;
   - the hint 拍到梧桐树或梧桐叶 sits below the viewfinder;
   - the bottom row has 从相册选 on the left, a large white ring shutter in the middle, and 跳过拍照 on the right;
   - the page background is the look's background, not a black box, and the shutter is outside the viewfinder.

   Compare with `shots/games-r6/paper-default-qaShot-start.heat.png`.
2. **photoCheck** is still around 50%: same camera treatment.
3. **steps** and **dice** are still open; they should be inline (only album, shake, react, countdown, predict, random, stopwatch and hidden are full screen).

## kitsA
1. **hidden**: still about 48%. Make the photo fill the frame (cover) at the prototype's frame size.
2. **objectCard** (about 55% in every look) and **qaText**: next, rows below.
3. **music** and **estimate** (Paper and Survival): card layout.

## Per-shot diff (%), worst first

| lane | look | game | r6 | r5 |
|---|---|---|---|---|
| kitsB | survival | qaShot | 62.98 | 50.9 |
| kitsB | survival | photoCheck | 59.95 | 60.02 |
| kitsA | survival | hidden | 58.84 | 58.84 |
| kitsB | cyber | qaShot | 56.64 | 53.43 |
| kitsA | survival | objectCard | 54.93 | 55.24 |
| kitsA | cyber | objectCard | 54.89 | 55.2 |
| kitsA | paper | qaText | 54.86 | 54.96 |
| kitsA | stardust | objectCard | 54.86 | 55.16 |
| kitsA | paper | hidden | 54.79 | 55.02 |
| kitsB | stardust | qaShot | 54.67 | 48.15 |
| kitsA | paper | objectCard | 54.3 | 54.59 |
| kitsB | cyber | photoCheck | 53.31 | 53.21 |
| kitsA | survival | pricePair | 53.01 | 59.85 |
| kitsB | paper | qaShot | 52.87 | 44.74 |
| kitsB | stardust | photoCheck | 51.67 | 51.83 |
| kitsA | survival | album | 50.29 | 64.44 |
| kitsB | survival | react | 49.54 | 49.54 |
| kitsB | paper | photoCheck | 49.53 | 49.54 |
| kitsA | cyber | hidden | 47.8 | 47.8 |
| kitsA | survival | qaText | 46.2 | 46.17 |
| kitsA | paper | music | 45.7 | 45.67 |
| kitsA | survival | estimate | 45.05 | 44.91 |
| kitsB | survival | steps | 44.45 | 44.46 |
| kitsB | paper | react | 43.32 | 43.34 |
| kitsA | paper | album | 43.31 | 63.26 |
| kitsB | paper | steps | 43.3 | 43.28 |
| kitsA | survival | qaPick | 43.18 | 43.19 |
| kitsA | survival | sort | 42.71 | 42.73 |
| kitsA | survival | match | 42.15 | 42.17 |
| kitsA | stardust | hidden | 41.99 | 41.99 |
| kitsA | survival | music | 41.39 | 41.35 |
| kitsA | survival | hangman | 41.27 | 41.28 |
| kitsA | survival | note | 39.28 | 39.21 |
| kitsA | survival | classify | 39.27 | 39.27 |
| kitsB | survival | dice | 38.91 | 38.71 |
| kitsB | survival | typeIn | 38.39 | 38.39 |
| kitsA | survival | profile | 38.12 | 37.9 |
| kitsB | survival | coin | 37.48 | 37.46 |
| kitsA | cyber | album | 37.18 | 58.57 |
| kitsA | survival | mixer | 36.45 | 36.47 |
| kitsA | stardust | pricePair | 36.43 | 41.09 |
| kitsA | survival | bingo | 35.49 | 35.22 |
| kitsB | survival | check | 35.03 | 35.03 |
| kitsB | cyber | react | 34.44 | 34.45 |
| kitsB | stardust | react | 34.26 | 34.27 |
| kitsB | survival | quiet | 33.78 | 33.48 |
| kitsA | stardust | album | 33.76 | 47.11 |
| kitsA | paper | classify | 33.59 | 33.59 |
| kitsB | survival | compass | 33.55 | 33.77 |
| kitsB | survival | shout | 32.97 | 33.27 |
| kitsA | cyber | qaPick | 32.73 | 33.11 |
| kitsA | survival | barter | 32.58 | 32.73 |
| kitsA | paper | pricePair | 32.56 | 40.93 |
| kitsB | paper | typeIn | 31.61 | 31.22 |
| kitsA | cyber | pricePair | 31.2 | 38.58 |
| kitsA | paper | hangman | 30.71 | 30.83 |
| kitsB | survival | shake | 30.65 | 30.66 |
| kitsB | cyber | scan | 29.86 | 29.88 |
| kitsA | paper | estimate | 29.74 | 29.59 |
| kitsB | cyber | steps | 28.79 | 28.79 |
| kitsA | survival | predict | 28.68 | 28.67 |
| kitsB | cyber | typeIn | 27.86 | 27.76 |
| kitsA | paper | branch | 27.41 | 27.41 |
| kitsA | cyber | qaText | 25.74 | 25.73 |
| kitsA | cyber | classify | 25.15 | 25.15 |
| kitsA | cyber | music | 23.61 | 23.3 |
| kitsA | paper | match | 22.67 | 22.39 |
| kitsB | paper | compass | 22.28 | 22.86 |
| kitsB | paper | coin | 22.13 | 22.89 |
| kitsA | paper | random | 21.73 | 21.93 |
| kitsA | paper | profile | 21.31 | 21.06 |
| kitsB | cyber | dice | 21.29 | 21.3 |
| kitsB | cyber | shake | 21.19 | 21.19 |
| kitsA | cyber | predict | 21.15 | 21.14 |
| kitsB | paper | check | 20.85 | 21.58 |
| kitsA | cyber | hangman | 20.71 | 20.71 |
| kitsA | cyber | match | 20.51 | 20.7 |
| kitsA | paper | predict | 20.4 | 20.82 |
| kitsB | paper | scan | 20.38 | 20.67 |
| kitsB | cyber | coin | 20.33 | 21.07 |
| kitsB | paper | dice | 20.1 | 21.05 |
| kitsA | survival | random | 19.59 | 19.58 |
| kitsA | paper | sort | 19.46 | 20.2 |
| kitsB | survival | stopwatch | 19.44 | 19.45 |
| kitsB | stardust | check | 19.4 | 19.74 |
| kitsA | paper | note | 19.29 | 19.97 |
| kitsB | paper | shake | 19.2 | 19.21 |
| kitsB | survival | countdown | 19.07 | 19.07 |
| kitsA | cyber | sort | 18.95 | 19.54 |
| kitsA | cyber | estimate | 18.92 | 19.02 |
| kitsB | cyber | compass | 18.25 | 18.4 |
| kitsB | cyber | check | 18.07 | 19.69 |
| kitsA | cyber | note | 17.7 | 18.04 |
| kitsA | paper | qaPick | 17.52 | 18.54 |
| kitsB | paper | stopwatch | 17.15 | 17.15 |
| kitsA | paper | bingo | 16.95 | 17.41 |
| kitsB | stardust | typeIn | 16.8 | 17.19 |
| kitsB | stardust | steps | 16.66 | 16.67 |
| kitsA | stardust | estimate | 16.36 | 16.33 |
| kitsA | cyber | profile | 16.05 | 16.4 |
| kitsA | stardust | profile | 15.8 | 15.82 |
| kitsB | stardust | scan | 15.34 | 15.67 |
| kitsA | stardust | hangman | 15.29 | 15.47 |
| kitsB | stardust | coin | 15.16 | 15.86 |
| kitsA | survival | branch | 15.12 | 15.14 |
| kitsB | cyber | shout | 15.02 | 15.08 |
| kitsA | cyber | bingo | 14.97 | 14.96 |
| kitsB | paper | countdown | 14.87 | 14.87 |
| kitsB | stardust | dice | 14.8 | 15.6 |
| kitsA | paper | barter | 14.77 | 15.05 |
| kitsA | paper | mixer | 14.52 | 14.97 |
| kitsA | stardust | match | 14.21 | 14.79 |
| kitsB | paper | quiet | 14.14 | 13.48 |
| kitsA | cyber | barter | 13.54 | 13.45 |
| kitsA | cyber | mixer | 13.49 | 13.41 |
| kitsA | stardust | classify | 13.44 | 13.42 |
| kitsA | stardust | sort | 13.42 | 14.0 |
| kitsA | stardust | qaText | 13.38 | 13.39 |
| kitsA | cyber | branch | 12.65 | 12.65 |
| kitsA | cyber | random | 12.63 | 12.62 |
| kitsA | stardust | qaPick | 12.59 | 12.57 |
| kitsA | stardust | predict | 12.54 | 12.54 |
| kitsA | stardust | note | 12.5 | 13.09 |
| kitsA | stardust | music | 12.17 | 12.71 |
| kitsB | paper | shout | 11.13 | 11.21 |
| kitsB | cyber | quiet | 10.59 | 10.36 |
| kitsB | stardust | shake | 9.49 | 9.49 |
| kitsB | stardust | quiet | 9.31 | 9.29 |
| kitsA | stardust | barter | 9.24 | 9.2 |
| kitsB | stardust | compass | 9.11 | 9.23 |
| kitsA | stardust | bingo | 8.15 | 8.3 |
| kitsA | stardust | branch | 8.09 | 8.09 |
| kitsA | stardust | random | 7.77 | 7.77 |
| kitsA | stardust | mixer | 7.05 | 7.01 |
| kitsB | stardust | shout | 6.01 | 6.01 |
| kitsB | cyber | countdown | 5.87 | 5.87 |
| kitsB | stardust | countdown | 5.5 | 5.5 |
| kitsB | stardust | stopwatch | 5.16 | 5.16 |
| kitsB | cyber | stopwatch | 4.82 | 4.82 |
