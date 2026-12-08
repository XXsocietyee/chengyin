# Lead DevTools feedback — games round 1 (2026-12-08 ~15:30 UTC)

Preview = master (incl. gates #121, xmas #119) + proto/kitsA-1208 + proto/kitsB-1208. 星尘/默认配色, start state. Table + heat maps (prototype | mini-program | red diff): `shots/games-r1/TABLE.md`, `shots/games-r1/stardust-default-<key>-start.jpg`. Prototype references for all 4 looks: `shots/games-r1/proto-<fam>-default-<key>-start.jpg` (captured with `OVR={style:fam,pal:'default'}; startGame(GAMES[0],true); tryGame(key)`). None passes ≤5% yet (best qaPick 6.8%).

Cross-cutting (both lanes):
1. Presentation mode per game must follow the prototype's `modeOf(key)` (games.js: KIT_FULL → full-screen stage, KIT_POP → pop card, else INLINE card inside the reading page under the paragraph). Today e.g. sort and music open full-screen in the mini-program but are inline cards in the prototype. Read KIT_FULL / KIT_POP in games.js and make each game open the same way.
2. Content must render with the harness's demo payload: sort shows prompt but NO rows; music renders blank; album has one CTA where the prototype has 上一张 / 下一张 + 1/4 pager; react opens on 「点一下开始」 dark red where the prototype starts on the green 「点!」 state. Fix or, if the payload shape is wrong, fix the fixture in scripts/_shot_states.js (kitFixture).
3. Ignore objectCard camera viewfinder black and hidden/album grey photo — DevTools has no camera / the demo image is not served (fixture gap, lead will fix).

kitsA: qaPick 6.8, qaText 11.6, predict 11.6, random 12.1, branch 14.9, hangman 16.0, classify 16.8, estimate 20.8, bingo 22.8, mixer 23.5, note 23.7, profile 25.1, match 28.4, barter 32.1, pricePair 34.7, sort 37.4, music 42.3, hidden 43.8, album 50.1, objectCard 55.2.
kitsB: steps 16.5, react 37.8; the rest of the challenge/decide/marketing games did not capture yet (DevTools crash) — next round.
Other looks (纸本/末世/城市) next round; their prototype references are already in shots/games-r1/proto-*.
