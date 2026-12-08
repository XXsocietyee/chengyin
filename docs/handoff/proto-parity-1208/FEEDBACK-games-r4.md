# Games round 4 — master b857321e (#128 + #129 merged), fresh DevTools, all 4 looks

Content now renders (kitsA harness JSON fix confirmed: options, rows, place names, album photos). Note: an earlier r4 attempt shot blank pages from a stale DevTools instance; this table is from fresh instances.

Pairs: `shots/games-r4/pair-r4.png` (survival qaPick, survival steps, paper match, paper dice; proto left, mini-program right).

## kitsB
1. **Inline card scroll offset** — every inline card lands ~60px (≈115rpx) higher than proto; the card eyebrow + title sit under the top fade (qaPick, match, all inline). Proto: card top ≈ 110px from screen top, fully below the top bar and fade. The r2 `--chfull-kit-top: 385rpx` anchor offset is not producing that; verify against chfull scroll math (fade end, contentTop) and make the card top land below the fade.
2. **steps and dice presentation** — prototype modeOf shows them INLINE in the story card (steps: 600 步 ✓ 走够了 + 继续; dice: card 掷个几,就做第几件事 + 3D die + 掷骰子), mini-program opens them full-screen. Check story-kit-card.js present list against proto modeOf for every kitsB game.

## kitsA
- Worst rows below (album, objectCard, pricePair, hidden). Album: proto inline card vs mini-program — compare heat map.

| look | shots | median % (r3) | ≤10% |
|---|---|---|---|
| stardust | 35 | 17.3 (23.0) | 8 |
| paper | 35 | 37.7 (44.7) | 0 |
| survival | 35 | 40.3 (40.6) | 0 |
| cyber | 35 | 24.8 (27.6) | 2 |

## Per-shot diff (%), worst first

| lane | look | game | diff |
|---|---|---|---|
| kitsA | survival | album | 66.35 |
| kitsA | survival | pricePair | 62.44 |
| kitsA | paper | album | 62.13 |
| kitsB | survival | photoCheck | 60.79 |
| kitsA | survival | objectCard | 60.77 |
| kitsA | paper | hidden | 60.2 |
| kitsA | survival | hidden | 59.45 |
| kitsA | cyber | album | 58.26 |
| kitsA | paper | music | 55.71 |
| kitsB | cyber | photoCheck | 55.66 |
| kitsA | cyber | objectCard | 55.53 |
| kitsB | survival | qaShot | 53.67 |
| kitsA | paper | qaText | 53.31 |
| kitsB | cyber | qaShot | 52.74 |
| kitsA | cyber | hidden | 52.26 |
| kitsA | stardust | objectCard | 51.97 |
| kitsB | stardust | photoCheck | 51.82 |
| kitsA | survival | bingo | 50.45 |
| kitsA | paper | objectCard | 50.21 |
| kitsB | paper | photoCheck | 49.94 |
| kitsA | paper | pricePair | 49.87 |
| kitsB | survival | react | 49.54 |
| kitsA | survival | qaPick | 49.48 |
| kitsA | paper | bingo | 48.94 |
| kitsA | survival | music | 48.84 |
| kitsA | survival | sort | 48.31 |
| kitsA | cyber | pricePair | 47.95 |
| kitsB | paper | steps | 47.68 |
| kitsA | stardust | album | 47.37 |
| kitsA | stardust | pricePair | 47.33 |
| kitsB | stardust | qaShot | 45.79 |
| kitsB | paper | qaShot | 45.26 |
| kitsB | survival | scan | 45.1 |
| kitsA | survival | qaText | 45.09 |
| kitsB | paper | dice | 44.92 |
| kitsA | survival | estimate | 44.63 |
| kitsB | paper | coin | 43.92 |
| kitsA | survival | note | 43.87 |
| kitsA | stardust | hidden | 43.77 |
| kitsB | paper | compass | 43.48 |
| kitsB | paper | react | 43.34 |
| kitsA | survival | match | 43.14 |
| kitsA | survival | profile | 42.61 |
| kitsB | paper | check | 42.34 |
| kitsB | survival | quiet | 40.31 |
| kitsA | paper | sort | 39.63 |
| kitsA | survival | barter | 39.53 |
| kitsA | survival | hangman | 39.26 |
| kitsA | paper | profile | 39.16 |
| kitsA | survival | classify | 38.92 |
| kitsB | survival | check | 38.88 |
| kitsA | cyber | bingo | 38.72 |
| kitsB | survival | typeIn | 38.4 |
| kitsB | survival | steps | 37.8 |
| kitsA | paper | note | 37.74 |
| kitsB | paper | quiet | 37.21 |
| kitsA | paper | match | 37.19 |
| kitsA | survival | mixer | 37.1 |
| kitsA | paper | barter | 36.92 |
| kitsB | paper | typeIn | 36.64 |
| kitsA | cyber | qaPick | 36.33 |
| kitsB | survival | dice | 35.41 |
| kitsB | cyber | react | 34.45 |
| kitsA | paper | qaPick | 34.27 |
| kitsB | stardust | react | 34.26 |
| kitsB | survival | coin | 33.66 |
| kitsA | paper | classify | 33.46 |
| kitsB | paper | scan | 31.58 |
| kitsB | survival | compass | 31.58 |
| kitsA | paper | estimate | 31.35 |
| kitsA | cyber | sort | 30.96 |
| kitsB | survival | shake | 30.82 |
| kitsB | cyber | check | 30.81 |
| kitsB | cyber | coin | 30.7 |
| kitsB | survival | shout | 30.21 |
| kitsA | survival | predict | 28.82 |
| kitsA | cyber | profile | 28.74 |
| kitsA | paper | hangman | 28.74 |
| kitsA | stardust | bingo | 28.58 |
| kitsB | paper | shout | 28.43 |
| kitsA | cyber | match | 27.66 |
| kitsA | paper | branch | 27.39 |
| kitsA | cyber | barter | 26.15 |
| kitsB | cyber | typeIn | 25.29 |
| kitsB | cyber | steps | 24.86 |
| kitsA | cyber | note | 24.78 |
| kitsA | cyber | classify | 24.71 |
| kitsA | cyber | qaText | 24.6 |
| kitsB | cyber | quiet | 24.47 |
| kitsA | cyber | hangman | 23.44 |
| kitsB | stardust | dice | 22.42 |
| kitsA | paper | mixer | 22.23 |
| kitsB | stardust | coin | 22.07 |
| kitsA | paper | random | 21.96 |
| kitsB | cyber | shake | 21.19 |
| kitsA | cyber | predict | 21.16 |
| kitsB | stardust | check | 21.16 |
| kitsA | paper | predict | 20.84 |
| kitsA | stardust | sort | 20.49 |
| kitsA | survival | random | 19.59 |
| kitsB | survival | stopwatch | 19.46 |
| kitsB | stardust | scan | 19.36 |
| kitsB | stardust | typeIn | 19.35 |
| kitsB | survival | countdown | 19.29 |
| kitsB | paper | shake | 19.21 |
| kitsA | stardust | music | 19.14 |
| kitsA | cyber | estimate | 18.96 |
| kitsA | cyber | music | 18.9 |
| kitsB | stardust | quiet | 17.94 |
| kitsB | cyber | dice | 17.77 |
| kitsA | stardust | note | 17.66 |
| kitsA | stardust | match | 17.34 |
| kitsB | paper | stopwatch | 17.15 |
| kitsA | stardust | profile | 17.11 |
| kitsB | cyber | compass | 17.0 |
| kitsA | stardust | estimate | 16.32 |
| kitsA | cyber | mixer | 16.04 |
| kitsB | cyber | scan | 15.61 |
| kitsA | survival | branch | 15.18 |
| kitsB | paper | countdown | 14.87 |
| kitsA | stardust | hangman | 14.79 |
| kitsA | stardust | barter | 14.49 |
| kitsA | stardust | qaText | 13.81 |
| kitsB | cyber | shout | 13.56 |
| kitsB | stardust | steps | 13.41 |
| kitsA | stardust | classify | 13.23 |
| kitsA | cyber | branch | 12.65 |
| kitsA | cyber | random | 12.63 |
| kitsA | stardust | predict | 12.52 |
| kitsA | stardust | qaPick | 12.05 |
| kitsB | stardust | compass | 9.78 |
| kitsB | stardust | shake | 9.48 |
| kitsA | stardust | branch | 8.05 |
| kitsA | stardust | random | 7.74 |
| kitsA | stardust | mixer | 7.51 |
| kitsB | stardust | shout | 6.28 |
| kitsB | cyber | countdown | 5.87 |
| kitsB | stardust | countdown | 5.5 |
| kitsB | stardust | stopwatch | 5.16 |
| kitsB | cyber | stopwatch | 4.82 |
