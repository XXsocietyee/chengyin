# Mist (迷雾) and City Monopoly (城市大富翁) prototypes

Owner-approved HTML prototypes, 2026-12-05. They are the source of truth for behaviour, numbers, copy and feel when porting to the mini-program and the iOS app. Do not ship these files; port them.

- `mist/index.html`: Mist v2, the fog-of-war walking game. Single file, opens in any browser. Side panel buttons jump to every state. Readable sources in `mist/src/` (`mist.js` is the game, `mist.css` + `mist2.css` the styles). The map engine and street graph come from the shared base page that `build.py` reads.
- `city-monopoly/index.html`: City Monopoly v26 (app only). Built from a base page plus ordered layers `src/mono4` … `mono17` (.js/.css); later layers override earlier ones, so read the highest number that touches a feature first.
- `../game-docs/mist-gdd.md`: Mist game design document (section 13a is the v2 core).
- `../game-docs/city-monopoly-plan.md`: City Monopoly review and implementation plan (section 2 lists the fixed rules).

The two games are separate. Never mix them.
