# Harness fixture audit: fixtures vs backend projection vs component (2026-12-10)

Harness: `origin/proto/harness-fixtures-1210:chengyinhub-xcx/scripts/_shot_states.js` (H:line).
The only diff from origin/master is H:264. The compare fixture now uses `{label, items:[{id,time,text}]}`.
Method: I ran `kitFor(key)` for all 44 keys in node from a scratch copy, and the repo was not edited. Each kit was compared with:
- the player view: `AdvancedGameRuntimeServiceImpl.playKitRuntime` (ARS:line), plus `toView`, `mergeBingo` and `accusationView`;
- `pickPlayKit` in `pages/play/utils/playkit-view.js` (PKV:line) and `playkit-questo.js` (Q:line);
- the props that the dispatcher `pages/playkit/components/playkit/index.wxml` passes to each `playkit-<type>` component.

`AdvancedGamePublicProjection.safeConfigJson` feeds `view.config` and template listings only. The play kit is built from `view.playKit`, which is `playKitRuntime`.

## Mismatches: start-state fixtures

1. **album**: wrong image shape, and the harness shows images that production never renders.
   - Fixture: VIEW_SEG H:270 + H:293 sets `images` to an array of URL **strings**. H:320 then maps `authorImages` to `{url}` and moves them into `kit.images`.
   - Backend: ARS:2907 sends the author images from `config.album.images`, which are `[{url, line}]` objects (validator `AdvancedGameConfigValidator:2250-2256`). Only after `done` does it send the player's URL strings (ARS:2615).
   - Component: `albumKit` (`playkit-r5-segments.js:22-29`) puts author images in `authorImages`, and the dispatcher never binds `authorImages` (index.wxml:314). So production R5 album shows `images: []`, which is the upload state.
   - Correct fixture: `images: [{url, line: ''}, ...]`. Drop the H:320 swap, or mark it as prototype-only.
   - Separately, `albumKit` itself does `url => ({url})` on objects, so author images become `{url: {url, line}}`. This is a latent production bug.
2. **dailySign**: harness shows content that production does not.
   - The builder (`advanced-game-preview.js:385-386`) adds `lines: ['今日宜慢行', …]` and `serialLabel: 'NO. 0001'` before any claim.
   - Backend ARS:3011-3020 sends only `{signer, sealText, claimedDate, lines}`. `lines` holds only the claimed line, so it is `[]` before the claim. `serial`, `address`, `leftAt` and `photoUrl` are never sent.
   - Component: `playkit-dailysign/index.wxml:48` draws the 签号 cell only when `serialLabel` is set, and line 68 draws the poem from `lines`.
   - Correct start fixture: `lines: [], serialLabel: '', claimed: false`. Completed patch: `claimed: true, lines: ['…one line…']`.
   - Production consequence: the scratch layer can be revealed before the claim while `lines` is `[]`.
3. **profile**: harness shows placeholder text that production never gets.
   - Fixture H:241 gives each question `placeholder` (比如：夜行者 …).
   - Backend ARS:3480-3500 sends questions as `{key, label, kind, required:true, maxLength, options?}` and never sends `placeholder` or `hint`.
   - Component `playkit-profile/index.js:76` renders `q.placeholder || q.hint`.
   - Correct fixture: drop `placeholder`. If the empty input is wrong, add `placeholder` to the backend projection.
4. **scan**: harness shows a title that production never gets.
   - H:313 sets `kit.title = '扫一扫店门口的码…'`.
   - Backend ARS:3241-3266 sends no `title`, and `copyScan` in the public projection only sends `kind` and `xp`.
   - Component `playkit-scan/index.js:24,61-63` falls back to `TITLE = '扫描这一站的二维码'`.
   - Correct fixture: `title: ''`, or add `title` to the scan projection.
   - `scanReply` is harness-only, which is fine because only the patch uses it.
5. **d20**: harness shows a label and texts that production does not.
   - The builder (`advanced-game-preview.js:62-66`) sets `preview: true`, `kicker: 'D20 检定'`, `successText` and `failText`.
   - Backend ARS:3055-3066 sends d20 as `{kicker?, mode:'d20', dc, modifier, rollMode, xp, rolled, pips, action, awarded, kept/total/success when rolled}`. It never sends `successText` or `failText`, and it has no preview flag. PKV sets `preview: false`.
   - Component `playkit-diceroll/index.wxml:18` shows 「试玩，不计成绩」 when `preview` is set, so every d20 harness frame has a line production never shows.
   - Correct fixture: `preview: false`, plus `kicker: ''` unless the fixture config sets one.
6. **check (journeycheck)**: title and outcome texts are harness-only.
   - H:314 sets `title`. The builder adds `successText` and `failText`.
   - Backend `PlayEncounterServiceImpl.check():372-400` sends `{exhausted, checkId, present, skill, tier, mods[{when, value, label, held}], advantage, disadvantage}`. `AdvancedGamePublicProjection:583-592` states that successText and failText are not sent, and `pickJourneyCheck` (PKV:401) carries no title.
   - Production gets the settled text from the roll/settle receipt.
   - Correct fixture: drop `successText`/`failText` and `title` from the kit. Keep `receipt.text` in the patch.
   - The `mods` shape matches, apart from `when`, which the component does not read.
7. **bingo**: wrong `how` text, and `labels` is missing.
   - H:328 sets `cellSpecs` to `[{t, how: ''}]` and has no `labels`.
   - Backend `PlayBingoServiceImpl:133-139,165-174` always sends `labels: [names]`, and `cellSpecs[].how` is always the built-in condition label (`BingoCells:66-74`, e.g. 完成第 1 个点 or 两天各来一次).
   - Component `playkit-bingo/index.js:69-76` falls back to `how || '走到即亮'`, so the harness shows the wrong 「怎么点亮」 text.
   - Correct fixture: `how` per position from `BingoCells`, plus `labels: BINGO_DEMO.cells`.
   - `lineReward` and `fullReward` (第二杯半价 / 送一份甜点) are left over from the builder's demo board.
8. **branch**: options lack `id`, and the builder adds fields the backend never sends.
   - Fixture H:229 has options `{label, next}` with no `id`. The builder outputs `{t, fb, end}`.
   - Backend `publicBranch` ARS:4183-4200 sends `currentStep {id, title, body, terminal, options[{id, label}]}`, and PKV maps that to `{id, t}`, `stepId` and `writable`.
   - Component `playkit-branch/index.js:80` emits `optionId: opt.id || ''`.
   - Correct fixture: `options: [{id: 'o1', t: '跟它进弄堂'}, {id: 'o2', t: '目送它离开'}]`, `stepId: 'a'`, `writable: true`. Drop `fb` and `end`.
9. **pricePair**: wrong item field name.
   - Fixture H:237 has items `{label: 'A'}`, so the built kit gets `name: ''`.
   - Backend ARS:3125-3146 sends items `{id, name, imageUrl}`.
   - Component `playkit-pricepair/index.js:28` uses `name || '图 N'`. Only the aria-label is affected, not the pixels.
   - Correct fixture: `items: [{name: 'A'}, …]`.
10. **slowtask**: minor gaps.
    - VIEW_SEG H:267 has only `{title}`.
    - Backend ARS:2990-3009 always sends `waitDays` (default 1), `started`, `claimed` and `daysLeft` (= waitDays when not started), and sends `unlockText` once claimed.
    - The harness therefore gets `daysLeft: 0`.
    - Correct fixture: add `waitDays: 1, started: false, claimed: false, daysLeft: 1`.
11. **react / stopwatch**: the configs leave out fields the validator requires.
    - The configs at H:246 and H:252 have no `goalMs` or `toleranceMs`. The builder defaults them to 320 and 300.
    - For the same config, backend `putChallenge` (ARS:2847-2855, copyField only if present) sends nothing, and PKV would set 0. The validator requires both fields (Validator:2972, 3071).
    - The harness values equal a valid config's, so this is effectively a match. Add `goalMs: 320` and `toleranceMs: 300` to the configs for honesty.

## Mismatches: verdictPatch (H:350-376), the "after judging" frames

12. **accusation correct** (H:360): wrong outcome label.
    - The patch sets `outcomeLabel: '指认成立'`. Production `OUTCOME_LABEL.SOLVED` is **'正常结案'** (Q:168), and the component shows it as `ac__vt` (`playkit-accusation/index.wxml:22`).
    - Production also derives `terminal` and `screen` from `accusation.result` (Q:174-232).
    - Correct patch: `outcome: 'SOLVED', outcomeLabel: '正常结案', terminal: true, screen: []`.
    - On a wrong pick, production can send `outcome: 'WRONG'` with `retryNote` taken from `qa.lastFeedback`.
13. **hidden correct**: the patch never marks targets found.
    - The patch sets the generic `passed`/`solved`, but the hidden runtime view (ARS:3099-3121) sends no `passed`. It sends `foundIds`, `missCount` and `exhausted`.
    - PKV:939-955 maps these to `targets[].found` and `used`.
    - Correct patch: correct → `targets: [{id: 't0', label: '猫', found: true}]`; wrong → `used: 1`.
14. **hangman** (H:365): slots and wrong-feedback field are wrong.
    - Correct: the patch sets `solved` and `display` but keeps the BLANK slot. Backend `HangmanGameplay.projection:640-672` turns it into `{kind: 'FILLED', ch: '飞'}`. Fix: `slots[1] = {i: 1, kind: 'FILLED', ch: '飞'}`.
    - Wrong: the patch sets `feedback` and `lastFeedback`. The component reads `wrongFeedback` (Q:71, index.wxml:143). Fix: `wrongFeedback: '…'`.
15. **typeIn wrong**: wrong field name.
    - The patch sets `feedback` and `lastFeedback`. The kit field is `wrongFeedback` (PKV `buildTypeIn` maps it from `lastFeedback`), and the dispatcher binds only `wrong-feedback`.
    - So the harness wrong frame shows no line, while production does.
16. **mixer correct/wrong**: `lastTrackId` is missing.
    - Backend ARS:3415 always sends `lastTrackId`. The component (`playkit-mixer/index.js:117-127`) needs it to mark the row and to build '听出 <label>'.
    - Correct patch: `lastTrackId: 'track0'` (correct) or `'track1'` (wrong).
17. **compare / sort correct/wrong**: marks and order are missing.
    - The patch has no `lastMarked` or `lastOrder`. The backend always sends them (ARS:3383-3385 and the sort block), and the components repaint from them (`compare/index.js:62`, `sort/index.js:82`).
    - Add `lastMarked: ['r2']` and `lastOrder: [item ids]`.
18. **estimate wrong** (H:364): unknown tier value and missing guess.
    - The patch uses `tier: 'FAR'`. The backend tiers are `HIT`, `CLOSE` and `MISS` (`AdvancedActionJudgement:599`).
    - When `attempts > 0` the backend also sends `guess`. `locked` is not a kit field.
    - Correct patch: `{attempts: 1, submitted: false, tier: 'MISS', guess: 60}`.
19. **random done** (NO_VERDICT H:374): the completed frame stays face-down.
    - The patch sets `done`/`claimed`, but production completion means `drawn: [{id, label, content}]` (ARS:3436-3451). The component flips cards only from `drawn` (`playkit-random/index.js:89-100`).
    - Correct patch: `drawn: [{id: 'c1', label: '找一扇蓝色的门，拍下来', content: ''}]`, `remaining: 3`.
20. **Other NO_VERDICT completions** (H:374) leave content empty.
    - diyname: `named: true` with `value: ''`. Production has `value = name`.
    - slowtask: `claimed: true` without `unlockText`.
    - note: `done: true` with `mine: ''`.
    - dailySign: `claimed` but `lines` unchanged. See item 2.
    - Each completed frame shows a blank where production shows content.
21. **compass / quiet / shout** (H:369): `p.success` is not a backend field.
    - The backend sends `passed`/`submitted`, plus `done` for compass. It is harmless, because the dispatcher does not bind `success`, and the visible ✓ comes from `verdict-receipt` reading `passed`.

## Backend gap the harness hides (no fixture fix)
- **hidden `hint`**: PKV:953 reads `seg.hint`, and the component shows it after the third miss. The runtime view (ARS:3099-3121) never sends `hint`; only the template projection `copyHiddenObject` does. In production the hint can never appear.

## Fixtures that match the backend shape
- qaPick / qaText / qaShot / music: qa `{mode, title, shotNote, audioUrl, options[{id, label}]}` becomes `{id, t}` via `Q.qaOptions` (ARS:3149-3238).
- blindTaste: `{title, steps, hint, options[{key, label}]}` (ARS:2919). `hint` is not bound, which is fine.
- sort / match / classify: items, left/right and bins as `{id, label}`. The builder makes ids, and the backend uses the config ids.
- barter: `{items[{id, name}], start, goals[{id, label, need}], offers[{id, key, give, get}]}` (`BarterGameplay:156-201`).
- compare (fixed in this branch): `{label, items[{id, time, text}]}` (ARS:3367, `copyCompareSide:530`).
- estimate (start): `question` becomes `title`; `unit`, `min` and `max` match.
- predict: `question`, options `{key, label}` (the builder's extra `meta` is ignored); the `myOptionKey` patch matches.
- note (start): `{title, maxLength, presets}`.
- mixer (start): tracks `{id, label, muted}`.
- objectCard: photoCheck with `mode: 'CARD'` and `cardTitle` (ARS:3537-3539).
- photoCheck: `{title, shotNote}`. The builder's `preview: true` is not bound for photocheck.
- musiccorner / diyname / silentorder: same fields as ARS:2944-2965 / 2950 / 2943.
- steps: kit `steps` corresponds to backend `todaySteps`, and `goal` matches. Starting at `steps = goal` is a deliberate prototype choice.
- shake / quiet / compass / shout / countdown: `putChallenge` and compass fields match.
- coin: `heads`/`tails {label, action}`; the patch `face: 'HEADS'` equals backend `side`.
- dice: `faces` as strings; the patch `values` equals `pips`.
- typeIn (start): `{title, target, seconds}`.
- hangman (start): `slots[{i, kind, ch}]`, `inputMode: 'pool'` and `pool` match `HangmanGameplay.projection`.
- random (start): `cards: []` + `drawCount: 4` gives the same face-down deck as backend `drawn: []` + `drawCount`.
- accusation (start): suspects `{id, name, identity, avatar, testimony[{key, text}]}` match `AccusationTemplateSupport.publicView:184-208`. `clues` is absent, which is legitimate when no clues are held.

## Untraced
- None of the 44 keys. `labels` for bingo is traced; `PlayBingoServiceImpl.cellNames` adds the frozen-cell override.
