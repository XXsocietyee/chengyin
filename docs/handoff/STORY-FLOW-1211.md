# STORY-FLOW 1211：连续故事流（pages/play）

Branch `story/continuous-1211`. Owner request, 12-11: once a player is in chapter 3 they can swipe back up through chapters 2 and 1 and down again to where they stopped. Pop-ups appear only on the first playthrough of a spot. Animations such as the chapter 3 pyramid play only the first time the player reaches them.

## 1. How the flow worked before this change

| Topic | Before (origin/master `13c38eb0`) |
|---|---|
| Chapters on screen | **One chapter at a time.** `openChapterFull()` (index.js ~4317) builds `data.chapterParas` from `data.chapter.blocks` only. The flow stops at the first unfinished node; anything after it is never rendered, which avoids spoilers. |
| Changing chapter | `buildChapter` render (~5751): when the active chapter changes, `chapterDissolve.run` → `_withLookTransition` → `setData({chapter})` → `openChapterFull` → `showChapterGate` (pyramid / chapter-flip / fog / paper). The P-29 trail path in `continueChapterStory` runs the same sequence. |
| 切换章节 list | `onPickChapter` closes the flow, swaps `data.chapter`, and reopens it. A completed chapter opens as a read-only `_chapterReadCursor`. |
| Completed stops | In look themes, `flowWalk.doneStopCard` shows a `stopdone` card: 第 N 站 · 已完成, ✓, and `node.reveal`. Tapping it calls `onDoneStopTap`, which only shows a toast. Legacy themes show the node story only. `startStoryGame`, `openKitStart`, `_autoInline` and `continueChapterStory → openSheet` all already refuse `node.done`. |
| Per-line reveal | `_settleStory` reveals lines as they enter the viewport. It **reset lines that left the screen** so they replayed when scrolled back. Every page load replayed all of them. |
| Chapter entrance (`ch-cin`) | Played on every fresh open of the flow, including every reload and `onShow` reopen. |
| Saved position | `storyResume.pos {chapterId, i, nodeId}`. `_resumeStory` scrolls back to it once per page load, but only within the same chapter. |

### State: server vs client

| State | Where it lives |
|---|---|
| Node done / skipped / revealed answer (`done`, `completionMode`, `reveal` after completion) | **Server** (`/api/play/nodes` and the session view) |
| Chapter blocks for every unlocked chapter (`d.chapters[].blocks` → `chapterCards`) | **Server**. The server nulls blocks for `chapterLocked` chapters. |
| Read state per chapter (`chapterTrail.chapterReadState`) | Derived on the client from server nodes and history |
| Gates seen, intro seen, pack opened, stats seen, trails read, open node, reading position | **Client**: `storyResume`, stored in local storage under `cy_story_resume:` + member + activity/topic + `r<routeSessionId>` |
| Which animations have played | Nothing tracked before this change, except `gates`, `intro`, `packOpened` and `stats` in `storyResume` |
| The player's own submitted answer | **Not available.** The server returns only the earned `reveal` (the correct answer or result after completion). |

## 2. What changed

The code is in the new module `pages/play/utils/story-continuous.js` (pure functions plus a page mixin). `index.js` has only one-line hooks; its line count is unchanged.

1. **One continuous story.** `openChapterFull` also sets `data.chapterPrior = _priorChapters()`. It holds every chapter card before the current one that the server reports as `completed`, in order. Each chapter is built by `chapterItems`, which follows the same rules as the current chapter:
   - the opening cap comes first and the end cap last;
   - each completed node gets a done card plus its story;
   - the flow is cut at the first unfinished node;
   - author-conditional blocks are skipped.

   The WXML renders these chapters **above** the current chapter, after `.chfull__pad`. Each has its own `.chprior__h` heading. They use `.chprior*` classes only, not `.chfull__para`, `.st-line` or `.chh`. That keeps them out of three things:
   - `measureChapter` and `story-lines.wxs`, which align by index;
   - `_settleStory` reveal and reading-position tracking;
   - the chapter entrance query, which takes the first `.chh`.

   Locked chapters and chapters after the current one are never rendered. Prior chapters are not shown in read-only review, preview, or the ending chapter.
   - **Landing:** `_resumeStory` falls back to `_landCurrent()`, which scrolls into view `#chapter-cur`, the current chapter's heading. Before this change it stayed at scroll top, which is now chapter 1. After a chapter change inside an open flow, `openChapterFull` also lands on the new chapter.
   - **切换章节:** `onPickChapter` first tries `_scrollToChapter(card)`. If the picked chapter is already in the flow (a prior chapter or the current one), it scrolls to `#chapter-prior-<id>` or `#chapter-cur` and does not reload. Other chapters, such as free-explore or out-of-order ones, keep the old path.
2. **Completed spots.** Prior chapters show the same `stopdone` card (第 N 站 · 已完成 + ✓ + `node.reveal`, or 已跳过). `onDoneStopTap` now also finds cards in `chapterPrior`, so tapping one shows a toast and never opens a sheet. Pop-ups for done nodes were already refused by server state (see above). That holds after reload and `onShow` because `nodes[].done` comes from the server.
3. **One-time animations.** `storyResume.fx` is a per-member, per-run set of seen keys. `_fxFirst(key, passedByServer)` records the key and returns whether to play.

   | Animation | Gate |
   |---|---|
   | Chapter gate (pyramid / flip / fog / paper) | Existing `storyResume.gates`. **Also** skipped when the server shows a done node in that chapter (`chapterStarted`), so it does not replay on a new device. Free-explore (`storyGate`) is excluded from that server inference. |
   | Chapter entrance `ch-cin` | `enter:<chapterId>`, or the chapter has already started on the server |
   | Chapter-end dissolve + following look transition | `dissolve:<chapterId>`, through the `page._dissolveSeen()` hook in `chapterDissolve.run`. When skipped, it swaps immediately with `_lookQuiet` set, so `_withLookTransition` doesn't cover the screen either. Preview always plays. |
   | Per-line reveal | `readMax[chapterId]` (furthest paragraph read). Paragraphs up to it open already settled. `_settleStory` no longer resets lines in the chapter flow, so scrolling back shows the static end state. Explore stories (`chapStory`) keep the replay. |
   | Opening boot / intro / pack / start stats | Already one-time through `storyResume` (`gates`, `intro`, `packOpened`, `stats`); unchanged |
   | Stop completion scroll (`_flowAfterDone`) | Already counts completions per chapter; unchanged |
4. **Performance.** Earlier chapters are static: no reveal, no `.st-line` measuring, and images load lazily. They are **always fully rendered**. An earlier version collapsed chapters far from the viewport into empty placeholders of the same height (`parkPlan`). It was removed after the lead's DevTools check on 12-11: when the view jumped back to chapter 1 (scroll to top, or 切换章节), the placeholders were never re-expanded, so the screen was blank. Two or three chapters of static text are cheap to render. During the chapter entrance, earlier chapters are hidden (`.chfull.ch-cin .chprior{opacity:0}`).
   - Where scrolling lands: resume and 切换章节 → an earlier chapter both use `_landAt`. It scrolls so the target sits below the top bar and compass, at `chrome.contentTop + 48px` and never less than 170px from the top. If the target can't be measured, it falls back to `scroll-into-view`.

Package size: `pages/play` est. went from 1910.0KB to about 1919KB, within the 1925KB limit (`play-chapter-flip-async-1209`).

## 3. Tests

- New: `tests/unit/story-flow-continuous-1211.test.js` (13 tests, run against the real page). It covers:
  - rendering of unlocked chapters only, with truncation;
  - done cards from server progress, where tapping one shows a toast and opens no sheet;
  - legacy themes;
  - preview, read-only and ending exclusions;
  - landing on the current chapter, or on the saved spot;
  - the picker scrolling instead of reloading;
  - seen-gating for reveal, gate (server inference), entrance, and dissolve + look;
  - seen-set isolation by run and by member;
  - earlier chapters always fully rendered (the placeholder collapsing was removed), and landing below the HUD;
  - the WXML class rules.
- Updated, because the owner's 12-11 rule reverses them: `play-chapter-scroll-fade-contract` ("out-of-view lines replay") and `play-free-explore-detail-contract` (same rule). Both now assert that the chapter flow does **not** replay and that explore stories still do.
- Run: all 635 unit test files that reference `pages/play` pass, except `action-ledger.test.js` #7 ("R30 切换章节…"), which **fails on origin/master too**.

## 4. Lead answers (12-11) and what changed

1. **Done cards in every theme.** `openChapterFull` now pushes `flowWalk.doneStopCard` for every theme except read-only review. Earlier chapters do the same. Updated contracts:
   - `flow-done-stop-card-1210`
   - `play-chapter-story-blocks-contract` (6 tests)
   - `playkit-present-inline-contract` (2 tests)
   - `playkit-story-vars-dream-path-contract`
   - `r29-v3-08-story-history`
2. **The player's own answer.** It is recorded locally when the player submits, in `storyResume.mine[nodeId]`. That is keyed by account, topic or activity, run and node; there is no API change. Preview and mock runs never record. The four submit hooks (one line each):

   | Path | Hook | What is recorded |
   |---|---|---|
   | Legacy question card (`submitGame`) | `_legacyMine` | Option text, or the typed text |
   | Legacy photo (`submitPhoto`) | — | The picture |
   | Play-kit actions (`_submitPlayKitAction`, through `kitMine`) | — | Option label(s) for option, predict, branch and accusation; typed input; hangman slots; estimate guess |
   | Play-kit photo upload (`_submitKitPhoto`) | — | The uploaded image URL |

   The card (`<template name="nxdBody">`, shared by the current and earlier chapters) shows `第 N 站 · 已完成`, then one of:
   - `你的答案 …` / `答案 …` when the two differ;
   - `答案 …` alone when they are equal;
   - only the revealed answer when there is no local record (for example on another device).

   Skipped stops show `已跳过` and no answers. A thumbnail is shown only for https, wxfile or absolute-path images. Tapping the card shows the same lines as a toast and never opens a sheet.
3. **Seen state stays local.** No server field was added.

## 5. DevTools harness (lead)

`scripts/_shot_states.js` has a new `MODE=resume`. `STATES=resume3,…` alone also selects it. It uses the 4-chapter route 迟到情书 (11 stops), opened as a **returning player**, not with `preview=1`:

- `getApp().sendRequest` is replaced by a stub. It answers `/api/play/nodes` with the fixture and returns 404 for everything else. `guardNetwork` still blocks non-loopback traffic.
- `getUserID` is fixed to `9001`.
- The run's `storyResume` save is seeded with:
  - intro seen;
  - gates seen for chapters 1–3;
  - entrance and dissolve seen;
  - reading position: chapter 3, paragraph 2;
  - two local answers: one wrong and one equal to the revealed answer.
- Before every shot, the harness checks that the page is on the stub; if not, it aborts.

| State | What it shows |
|---|---|
| `resume3` | Where the page lands on open (chapter 3, saved paragraph). No gate or entrance replay. **Fails** if the resumed paragraph's top is above `chrome.contentTop`. |
| `resume3top` | Same page scrolled to the top: chapter 1 with its done cards. **Fails** if no earlier-chapter heading, text or done card is in view. |
| `resume3pick` | 切换章节 → 第一章: scrolls within the flow to chapter 1's heading. Same blank check. |

Output is `OUT/resume/chidao-<state>.png`. The manifest records chapter, prior chapters, anchor, scrollTop, whether the gate is showing, and the first done cards.

```
WX_AUTO_PORT=9451 OUT=/tmp/mp MODE=resume node scripts/_shot_states.js
```
