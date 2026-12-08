# Games round 2 — pixel diff vs prototype (STARDUST / SURVIVAL / CYBER(城市))

Target ≤5% per shot. Heat maps: `shots/games-r2/<look>-default-<game>-start.heat.png`; sample pairs: `shots/games-r2/pair-sample.png` (proto left, mini-program right).

## Systematic causes seen in the pairs

1. **Presentation mode** — follow prototype `modeOf(key)`: inline games (e.g. bingo) render INSIDE the play page under the top bar / route header, not as a full-screen kit page.
2. **Demo content missing** — prototype `tryGame(key)` seeds demo data (album photos, bingo place names, labels like 上一张/下一张). Mini-program demo/try state renders empty grids. Seed the same demo fixtures in the kit's try/preview path (no network).
3. Prototype dice shot is empty (capture issue) — ignore dice.

## Per-shot diff (%)

| look | game | diff |
|---|---|---|
| cyber | check | 70.22 |
| survival | album | 63.92 |
| cyber | coin | 59.47 |
| survival | hidden | 59.45 |
| cyber | barter | 59.39 |
| cyber | album | 57.47 |
| survival | objectCard | 55.21 |
| cyber | objectCard | 55.19 |
| stardust | objectCard | 55.15 |
| cyber | qaPick | 54.38 |
| cyber | sort | 54.26 |
| survival | react | 53.07 |
| cyber | quiet | 52.61 |
| cyber | hidden | 52.24 |
| cyber | qaShot | 51.77 |
| survival | photoCheck | 51.03 |
| cyber | photoCheck | 50.97 |
| cyber | match | 50.75 |
| survival | qaShot | 50.66 |
| cyber | profile | 50.51 |
| stardust | album | 50.06 |
| cyber | pricePair | 47.89 |
| survival | pricePair | 45.88 |
| survival | sort | 45.47 |
| survival | scan | 43.96 |
| stardust | hidden | 43.78 |
| survival | bingo | 42.65 |
| stardust | music | 42.27 |
| cyber | bingo | 41.63 |
| survival | barter | 41.34 |
| cyber | mixer | 40.84 |
| cyber | music | 39.8 |
| cyber | note | 39.75 |
| cyber | steps | 39.54 |
| survival | check | 38.32 |
| cyber | react | 38.0 |
| stardust | react | 37.82 |
| stardust | sort | 37.41 |
| survival | note | 36.94 |
| survival | shake | 36.94 |
| cyber | classify | 36.18 |
| survival | mixer | 35.57 |
| cyber | hangman | 35.16 |
| stardust | pricePair | 34.67 |
| survival | estimate | 32.97 |
| survival | steps | 32.56 |
| survival | coin | 32.25 |
| stardust | barter | 32.14 |
| survival | music | 31.38 |
| survival | quiet | 31.1 |
| survival | match | 30.77 |
| cyber | branch | 30.17 |
| survival | typeIn | 29.91 |
| cyber | shake | 29.52 |
| survival | profile | 29.33 |
| survival | countdown | 28.74 |
| stardust | match | 28.4 |
| survival | hangman | 26.32 |
| survival | qaPick | 26.16 |
| cyber | predict | 26.14 |
| stardust | profile | 25.05 |
| survival | branch | 23.67 |
| stardust | note | 23.66 |
| stardust | mixer | 23.52 |
| stardust | bingo | 22.81 |
| survival | classify | 21.47 |
| survival | stopwatch | 21.37 |
| stardust | estimate | 20.76 |
| survival | compass | 20.43 |
| survival | random | 19.77 |
| survival | shout | 18.55 |
| cyber | typeIn | 18.35 |
| survival | predict | 18.3 |
| cyber | qaText | 17.95 |
| survival | qaText | 17.04 |
| stardust | classify | 16.82 |
| cyber | random | 16.74 |
| survival | dice | 16.69 |
| stardust | steps | 16.49 |
| stardust | hangman | 15.96 |
| cyber | countdown | 15.3 |
| cyber | dice | 14.95 |
| stardust | branch | 14.93 |
| cyber | estimate | 12.34 |
| stardust | random | 12.13 |
| stardust | predict | 11.64 |
| stardust | qaText | 11.55 |
| cyber | scan | 10.21 |
| cyber | stopwatch | 7.6 |
| stardust | qaPick | 6.81 |
| cyber | compass | 6.61 |
| cyber | shout | 5.22 |
