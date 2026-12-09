# FINALE r7: the 通关 page (REVIEW-r7-states item 7)

Branch `proto/finale-r7-1208`, based on master `71b68d47`. Prototype: `design/prototype-web` `prototype/web/mp.html`, rendered with `OVR={style:null,pal:null}; startGame(GAMES[i]); finale()` for i = 0..4. Reference shots are in `shots/finale-r7/proto-<route>-finale.jpg`.

## Why it was blank

This is a real bug, not only a harness problem. The harness reaches the finale correctly (`openFinale` → `_openFinale` → `<cy-chapter-flip mode="finale">`), and the souvenir-card markup was already ported.

WeChat DevTools passes an empty array in a component property as `{}`. The gate code already guards against this (see the parity-20261207 note in `chapter-flip/index.js`). `_showSouvenir` did not guard:

- `(c.photos || []).slice(...)` threw;
- so did `(info.stats || []).slice(...)` when the topic had no elapsed time or score;
- the throw stopped `ready()` after the canvas query. `souvenir` was never set, `cta` stayed false and the canvas loop never started, so the page showed only the look's background.

`photos` is empty whenever no finished stop has an image. That is every preview route, and any real run without stop photos. A Node reproduction that loads the real component with `[]` turned into `{}` got `(c.photos || []).slice is not a function`. The new test `tests/unit/finale-souvenir-r7.test.js` fails on master and passes on this branch.

## Table

| state | prototype shot | difference | fix | still open |
|---|---|---|---|---|
| finale, all 5 routes | `shots/finale-r7/proto-*-finale.jpg` | Empty page | `_showSouvenir` now accepts only real arrays. The card, hint and 3 buttons mount. | Lead to confirm in DevTools; there is no DevTools on the cloud runner. |
| title | same | MP showed `收下《name》的纪念`. The prototype uses a per-topic line (`收下这封终于送到的信` …). | New optional look_json `story.keep` (20 chars), validated the same way on client (`theme-look.js storyOf`) and server (`ThemeLook.story`). It falls back to the generic line. It is never keyed by topic id. | Real topics need `story.keep` / `story.mark` set by the author or a data SQL. |
| kicker | same | MP showed only the date. The prototype shows `city · date`. | `buildFinale({city})` gets the city from `_topicMeta.city` / `topicCity`. | — |
| ending line | same | MP always showed `完成`. The prototype shows the reached ending's name without `结局 · `. | The ending row comes from `previewEnding.list[idx]`; in preview mode it falls back to the first ending. | — |
| serial | same | MP showed `No. ` + a hash of the name. The prototype shows the mark + `1000 + id % 8999`. | Same algorithm, including the prototype's `1224` fallback when there is no id. `邮戳 6402` matches the prototype. The mark comes from `story.mark` and falls back to `No.`. | — |
| stats | same | MP showed 站 / 用时 / 探索值. The prototype shows 站 / 公里 / 分钟 / 一次答对. | `card.stats`: total stops, `totalMileage`, minutes (at least 1), and the number of stops answered right on the first try (`_right`, counted on a server-accepted answer with `wrongCount === 0`). | 一次答对 counts only answers made in this app session. A resumed run under-counts. The prototype counts the same way (`S.right`). |
| back face | same | The prototype shows a `“…”` quote when there are no photos. MP shows nothing. | Not ported. `pages/play` was 0.5KB under its 1950KB guard and this lane used it up. | Port when the lead raises the `pages/play` limit. |
| harness | — | The preview data had no reward line or mark. | `_shot_parity.js` THEMES gets `keep` / `mark` from the prototype's `THEME_REWARD`. | — |
| paper skin | `proto-chidao-finale.jpg` | The prototype paints the card's kicker, title and ending white on the cream face. | Kept as ink, because white on cream fails the legibility rule. | Lead's call. |

Layout values (top 104 / card 190, 300×420 / hint 626 / 3 buttons), the per-look face skins and `card.wxs` spin and flip were already ported from v4.css / finale.js. They are unchanged here and match the prototype values I measured.

## Package size

`pages/play` est: master 1949.5KB, this branch 1949.9KB, guard 1950KB (`play-package-split-guard`). To fit, this lane removed dead code in its own component:
- the unused `.cf__foot*` styles (a test already asserts they are gone from the markup);
- the unused `engine.easeInOutBack`;
- two unreachable `_souvenirOn()` branches in `_finale` and `_skipFinale`.

## Files

- `pages/play/components/chapter-flip/{index.js,index.wxml,index.wxss}`: gates lane files, only the finale part.
- `pages/play/utils/chapter-flip-data.js` (`buildFinale`) and `pages/play/index.js` (`_openFinale`, plus one line in the answer-success branch).
- `pages/play/utils/theme-look.js`, `chengyinhub-system/.../ThemeLook.java` and `ThemeLookTest.java`: the `story.keep` / `story.mark` whitelist, in a small change outside this lane.
- `scripts/_shot_parity.js`: harness data.

## Tests

See the PR body.

## r7b follow-ups (lead's DevTools check `shots/check/pr145-*.jpg`)

| item | difference | fix | still open |
|---|---|---|---|
| card tilt | The prototype card stands tilted in 3D. The mini-program card settles flat at `rotateX(0) rotateY(0)`. | `card.wxs` adds a resting pose of `REST_X = 4°` and `REST_Y = -16°` (measured from the 旧物罢工 reference shot) to every frame. The spring still settles on 0 / 180, so drag-to-rotate, inertia and tap-to-flip are unchanged, and the back face is tilted too. With reduced motion the card is static but still tilted. | The prototype's angle depends on pointer / gyro and the spring's phase at capture time; −16° / 4° is the pose in the reference shot. |
| hint missing | `.cfs__acts` used `bottom: calc(34px + safe-area)`. On a phone with a home bar the 3 buttons moved up 34px and covered the hint at 626px. | `bottom: max(65rpx, env(safe-area-inset-bottom))`. The prototype's 34px already is the safe area, so the buttons start at 640px and the hint at 626px is clear, as in the prototype. | — |
| world backdrop | The prototype finale (`fin2`) draws the route's World under the card (Cyber: the 3D street). The mini-program showed the plain look colour. | `_openFinale` passes the reading page's own backdrop: `worldBg`, the baked World frame for every look, and `lookCity`, the Cyber street frame with its CC BY credit. The card draws them full-screen under the card. The street frame is at .66 opacity over the dark ground, which reads like the reading page's veil. The credit sits on the bottom edge under the buttons. | If the reading page never baked `worldBg`, for example when a run finishes without opening a chapter, the plain look colour shows. |

Size: `pages/play` est is 7 bytes under 1950KB. To pay for the new code:
- the play page's unreferenced `openBadge3d` and `setSceneDirty` are removed; neither has a binding or a caller anywhere in the package;
- the four `.cf--finale .cf__copy` rules that overrode each other are merged into the one effective rule;
- `x-fix6-play-finish.test.js` and `chapter-flip-looks-xfer-20261207.test.js` are updated to match, each with a one-line reason.
