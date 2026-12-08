# Games round 3 — master b333d3c5 (kitsA #126 + kitsB #124 merged), harness from master, all 4 looks

| look | shots | median % | ≤10% |
|---|---|---|---|
| stardust | 35 | 23.0 | 2 |
| paper | 35 | 44.7 | 0 |
| survival | 35 | 40.6 | 0 |
| cyber | 35 | 27.6 | 1 |

Presentation mode now matches (inline games sit in the play page). Pairs: `shots/games-r3/pair-r3.png` (survival album, survival bingo, paper qaPick, paper sort; proto left, mini-program right). Heat maps per shot in `shots/games-r3/`.

## kitsA — inline games render EMPTY (biggest remaining gap)
- qaPick shows question + 确认 but **no options**; sort shows title + 确认顺序 but **no rows**; bingo shows the grid with **no place names**; album shows an empty frame with **no photos / 上一张·下一张**.
- First decide: harness fixture (scripts/_shot_states.js games fixture lacks the prototype tryGame(key) demo content) or a real bug (inline kit does not receive options/items). If real, it is P0 — players would see an empty question. Fix the root cause, then make the fixture carry the prototype demo content for all 21 games.
- After content: per-look card material (paper qaPick option rows are inset beige boxes with left square checkbox in proto).

## kitsB — play-page chrome around inline games
- Top-left: mini-program shows a large round mini-map bubble (长乐路637弄小区) overlapping the game card title; prototype shows only the small N compass chip. Match the prototype in game state (collapse to the chip while a game card is open).
- Bottom: mini-program shows a 「边走边听」 pill the prototype does not show during a game. Hide it while a game is open (or match proto placement if proto has it elsewhere).
- Survival inline card: proto has the warning-stripe top edge and orange selected cells; check the stripe renders on the inline card.

## Per-shot diff (%), worst first

| lane | look | game | diff |
|---|---|---|---|
| kitsA | paper | music | 72.42 |
| kitsA | paper | album | 65.38 |
| kitsA | survival | album | 63.92 |
| kitsB | survival | photoCheck | 61.08 |
| kitsA | survival | objectCard | 60.57 |
| kitsA | paper | hidden | 60.18 |
| kitsA | survival | hidden | 59.45 |
| kitsA | survival | pricePair | 58.25 |
| kitsA | cyber | album | 57.49 |
| kitsA | paper | barter | 57.06 |
| kitsB | cyber | photoCheck | 55.9 |
| kitsA | cyber | objectCard | 55.44 |
| kitsB | paper | coin | 54.83 |
| kitsA | paper | qaText | 54.69 |
| kitsB | survival | qaShot | 54.14 |
| kitsB | survival | react | 53.02 |
| kitsB | cyber | qaShot | 52.92 |
| kitsB | stardust | photoCheck | 52.57 |
| kitsA | cyber | hidden | 52.26 |
| kitsB | paper | steps | 51.92 |
| kitsA | stardust | objectCard | 51.83 |
| kitsA | paper | bingo | 51.37 |
| kitsB | paper | photoCheck | 51.24 |
| kitsA | survival | qaPick | 50.84 |
| kitsA | paper | objectCard | 50.63 |
| kitsA | survival | bingo | 50.62 |
| kitsA | stardust | album | 50.06 |
| kitsB | paper | qaShot | 49.21 |
| kitsB | paper | check | 48.83 |
| kitsB | stardust | qaShot | 47.93 |
| kitsA | paper | pricePair | 47.86 |
| kitsA | survival | sort | 47.78 |
| kitsB | paper | dice | 47.77 |
| kitsB | paper | compass | 47.7 |
| kitsB | paper | react | 46.83 |
| kitsB | paper | scan | 46.45 |
| kitsA | survival | qaText | 46.34 |
| kitsB | survival | scan | 46.24 |
| kitsA | survival | estimate | 45.88 |
| kitsA | survival | music | 45.46 |
| kitsA | survival | match | 45.19 |
| kitsA | paper | profile | 44.66 |
| kitsA | survival | profile | 44.42 |
| kitsA | paper | sort | 44.35 |
| kitsA | survival | note | 44.24 |
| kitsA | stardust | hidden | 43.78 |
| kitsA | paper | match | 43.5 |
| kitsA | cyber | pricePair | 43.32 |
| kitsB | paper | typeIn | 43.17 |
| kitsA | paper | note | 41.81 |
| kitsA | paper | qaPick | 40.99 |
| kitsB | paper | quiet | 40.58 |
| kitsA | survival | hangman | 40.56 |
| kitsB | survival | quiet | 39.79 |
| kitsA | paper | branch | 39.63 |
| kitsA | cyber | qaPick | 39.41 |
| kitsA | paper | hangman | 39.26 |
| kitsA | survival | mixer | 39.02 |
| kitsB | survival | typeIn | 38.97 |
| kitsA | paper | estimate | 38.92 |
| kitsA | survival | classify | 38.69 |
| kitsA | stardust | pricePair | 38.51 |
| kitsA | cyber | barter | 38.24 |
| kitsA | cyber | bingo | 38.16 |
| kitsB | cyber | react | 37.95 |
| kitsB | survival | steps | 37.84 |
| kitsB | stardust | react | 37.76 |
| kitsA | survival | barter | 37.64 |
| kitsB | survival | coin | 37.58 |
| kitsB | survival | check | 37.33 |
| kitsB | survival | shake | 36.83 |
| kitsB | paper | shout | 36.8 |
| kitsA | survival | predict | 35.99 |
| kitsB | survival | dice | 35.75 |
| kitsA | cyber | sort | 34.52 |
| kitsA | paper | classify | 34.13 |
| kitsA | cyber | profile | 33.49 |
| kitsA | cyber | match | 32.27 |
| kitsB | cyber | check | 31.63 |
| kitsB | survival | compass | 31.45 |
| kitsB | cyber | coin | 31.38 |
| kitsB | survival | shout | 30.46 |
| kitsB | cyber | shake | 29.45 |
| kitsA | paper | mixer | 29.25 |
| kitsA | cyber | music | 28.78 |
| kitsB | survival | countdown | 28.71 |
| kitsA | stardust | bingo | 28.14 |
| kitsA | paper | random | 27.65 |
| kitsA | cyber | predict | 27.61 |
| kitsB | stardust | scan | 27.29 |
| kitsB | stardust | dice | 27.15 |
| kitsB | cyber | typeIn | 26.93 |
| kitsA | cyber | classify | 26.75 |
| kitsB | cyber | steps | 26.58 |
| kitsB | cyber | quiet | 26.35 |
| kitsA | cyber | qaText | 26.32 |
| kitsA | stardust | sort | 25.67 |
| kitsB | stardust | coin | 25.54 |
| kitsA | stardust | music | 25.2 |
| kitsA | stardust | barter | 24.34 |
| kitsB | paper | countdown | 23.86 |
| kitsB | stardust | check | 23.75 |
| kitsA | cyber | note | 23.47 |
| kitsA | cyber | hangman | 23.2 |
| kitsB | stardust | typeIn | 23.14 |
| kitsB | stardust | quiet | 23.1 |
| kitsA | stardust | note | 23.01 |
| kitsA | stardust | profile | 22.88 |
| kitsA | cyber | mixer | 22.24 |
| kitsA | stardust | match | 21.86 |
| kitsA | cyber | branch | 21.82 |
| kitsA | stardust | estimate | 21.74 |
| kitsB | survival | stopwatch | 21.37 |
| kitsA | cyber | estimate | 20.64 |
| kitsB | paper | shake | 20.37 |
| kitsA | paper | predict | 20.35 |
| kitsA | survival | random | 19.77 |
| kitsB | cyber | dice | 19.51 |
| kitsB | paper | stopwatch | 18.9 |
| kitsA | stardust | qaText | 18.88 |
| kitsA | stardust | qaPick | 18.1 |
| kitsB | stardust | steps | 17.82 |
| kitsA | stardust | hangman | 17.32 |
| kitsB | cyber | scan | 17.25 |
| kitsB | cyber | compass | 16.85 |
| kitsA | cyber | random | 16.75 |
| kitsA | stardust | branch | 16.53 |
| kitsA | stardust | classify | 16.02 |
| kitsB | cyber | countdown | 15.33 |
| kitsB | cyber | shout | 15.23 |
| kitsB | stardust | countdown | 15.16 |
| kitsB | stardust | compass | 14.92 |
| kitsA | survival | branch | 14.54 |
| kitsA | stardust | mixer | 14.44 |
| kitsA | stardust | random | 12.14 |
| kitsA | stardust | predict | 11.97 |
| kitsB | stardust | shout | 11.6 |
| kitsB | stardust | shake | 9.33 |
| kitsB | cyber | stopwatch | 7.33 |
| kitsB | stardust | stopwatch | 6.46 |
