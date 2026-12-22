# 城市定向可靠性评审 · cloud-7 (reliability) · 2026-12-21

Base: `origin/r16-z25` (next release). Each finding was checked against `origin/master` with `git show origin/master:<path>`. **[LIVE]** means the same code is on master today. This review is read-only: no code was changed and nothing touched production.

## Executive summary (10 lines)

1. **No P0.** The core write paths are solid:
   - basic arrive/checkin/answer keep local pending intents, and the server dedupes them with `uk_topic_route_action`;
   - advanced actions use version CAS plus a request fingerprint, and POSTs are never auto-retried;
   - resume is server-authoritative, so a player can switch devices.
2. **P1-1 [LIVE]** Team advanced sessions share a global idempotency key. When teammate B makes the same move, B gets the raw text "幂等键已被占用" and stays on a stale screen.
3. **P1-2 [LIVE]** A D20 check that never reached the server leaves a permanent pending entry on that phone. The player sees "原检定结果待确认…" forever and that station is blocked on that device.
4. **P1-3 [LIVE]** Activity runs are cut off at `end_date` with no grace period: "活动已结束", no way to finish, no reward. Self-play already has a "finish what you started" rule; activities do not.
5. **P1-4 [LIVE]** On advanced stations, losing entitlement or the activity ending shows only a small inline 400 message. Submit unlocks again for endless retries, with no exit and no buy button. Basic stations already show a full-screen state for this.
6. **P1-5 [LIVE]** Timed stations judge expiry by server receive time. A deploy (stop → start, ≥60 s) or a network gap turns into a timeout, and for r5 configs that timeout becomes a permanent branch FAIL.
7. **P2: messages.** The "result unknown" copy says "网络异常，请重试；…暂请勿重复提交", which contradicts itself. Both sanitizers are blocklists, so English infra text gets through ("Unable to connect to Redis" and similar). A Redis blip makes the rate limiter lock writes as "unknown".
8. **P2: location.** There is no `onLocationChangeError`, so a GPS loss is never detected. The client accuracy threshold is 80 m but the server's is 200 m. The start gate loops forever on iOS approximate location. A denied permission never routes the player to Settings.
9. **P2: storage.** When storage is full, `persist()` throws synchronously and leaves `_arrivalWriteInFlight` stuck at true, so 我已到达 does nothing. Play-flow keys are never evicted, which is what makes this reachable.
10. **P2: time and time zone.**
    - Countdowns use the phone clock.
    - A steps challenge loses its steps across midnight.
    - The MySQL session time zone is not enforced (SQL `now()` is compared with instants computed in Java).
    - The 继续游戏 list hides self-play runs that the server still lets continue.

---

## P0

None found.

---

## P1

### P1-1 Team advanced sessions: the idempotency key collides across teammates, B sees "幂等键已被占用" [LIVE]
- **Where:**
  - `chengyinhub-xcx/pages/play/utils/play-action-key.js:38`: the key is session + version + digest(action|payload), with no member in it.
  - `chengyinhub-system/.../impl/AdvancedGameRuntimeServiceImpl.java:478-482`: the key is scoped per member only for zero-challenge sessions or `themeScoped`.
  - `:2001-2004`: `themeScoped` requires `OWNER_PLAYER`.
  - `:2026-2028`: `replay()` throws `IllegalStateException("幂等键已被占用")` when the member differs.
  - `ApiAdvancedPlayController.java:107` returns that as a 400.
  - `pages/play/components/advanced-game/index.js:398-407` shows the text inline and does not hydrate.
- **What the player sees:** teammates share one team session (`owner_type=2`). A did FLIP_COIN / ROLL_DICE / DRAW / START_CHALLENGE, or picked the same option, at version N. B taps the same thing at version N and gets "幂等键已被占用". A re-tap builds the same key and fails the same way, so B is stuck until they leave and re-enter the page.
- **Progress:** not duplicated or lost, but B cannot act.
- **Why it matters:** team and club runs are a key scenario. The error text is internal jargon, and the client has no self-recovery.
- **Fix:**
  - Scope the key per member in team sessions too: `themeActionKey(sessionId, memberId + ":" + key)`, or put the memberId into the client `buildActionKey`.
  - Change a foreign-member replay to `versionConflict(session, memberId)`, so it returns 409 with a fresh view.
- **Effort:** S. **Confidence:** high (code path checked).

### P1-2 A D20 check that never reached the server locks that station on that device for good [LIVE]
- **Where:**
  - `chengyinhub-xcx/pages/play/utils/journey-check-recovery.js:36-39` writes the pending entry before sending.
  - `:43-48` and `:64-67`: every non-200 response goes to `unknown()`. That includes `intentNotExecuted`, "请先登录" and 5xx.
  - `recover` only reads `/api/play/check/receipt`, and the server answers 404 "尚未查到原检定回执" (`TopicRouteRuntimeServiceImpl.java:2754`). That also goes to `unknown()`.
  - `:35` refuses any new action while the entry exists, and nothing ever clears the key.
- **What the player sees:** "原检定结果待确认，请再次查询；未查到不代表未写入" forever. The station requires the check ("请先完成本站 D20 检定", `AdvancedGameRuntimeServiceImpl.java:1205`), so the route stalls on this phone. Switching devices works.
- **Progress:** stuck, not lost.
- **Fix:** the server is already idempotent on the deterministic `actionId` (`check:<node>:<check>:<action>`). When the server returns `intentNotExecuted` or the receipt is 404, re-POST the original action with the same actionId. Otherwise, after N tries, clear the pending entry and let the player redo it.
- **Effort:** S. **Confidence:** high.

### P1-3 Activity runs are cut off at `end_date` with no grace period [LIVE]
- **Where:**
  - `AdvancedGameRuntimeServiceImpl.java:492-496`, where the comment says "活动场次/探索票仍按活动结束等原规则".
  - `requireActivityWindow` `:4620-4633` throws "活动已结束" when `!now.before(endDate)`.
  - Explore passes: `CurrentPlayRegistration.java:247` → `ExploreTicketUsePolicy.java:13` "活动已结束，探索票不可继续使用".
- **What the player sees:** a player who starts at 17:40 for an 18:00 end gets "活动已结束" on every submit from 18:00. Basic stations go to the full-screen "本场已结束". There is no advance warning in the play screen.
- **Progress:** kept in the DB, but the run can never be completed, so no clear and no reward. Expect complaints and refund requests.
- **Fix:**
  - For runs that started before `end_date`, allow them to finish up to `end_date` plus a configurable cap (default 2h), reusing the existing `requireToContinue` semantics.
  - Show "距活动结束 X 分钟" in the play topbar.
  - This is a product decision: confirm with the owner first.
- **Effort:** S/M. **Confidence:** high.

### P1-4 On advanced stations, entitlement lost or activity ended shows only an inline error and submit unlocks again [LIVE]
- **Where:**
  - `ApiAdvancedPlayController.java:99-107` turns `CurrentPlayRegistration.Denied` and "活动已结束" into `AjaxResult.error(400, msg)`. `reasonCode` (QUALIFICATION_LOST / SEAT_SOURCE_REFUNDED / SESSION_ENDED) is dropped.
  - `advanced-game/index.js:398-407` shows it inline. Then `pages/play/index.js:9059-9080` bumps `failureSeq` and submit unlocks again.
  - The basic path already maps these codes to full-screen states (`PlayNodeAccessService.java:114-120` and `pages/play/utils/business-refusal.js`).
- **What the player sees:** inline "当前报名资格已失效" / "活动已结束". Tapping again gives the same result. There is no "去购买/报名" button and no exit.
- **Progress:** kept, but there is no way forward.
- **Fix:**
  - On the server, return the 400 with `errorCode`.
  - In advanced-game, call `business-refusal.refusalState`, then emit to the page to show the existing full-screen empty state.
- **Effort:** S. **Confidence:** high.

### P1-5 Timed stations: a deploy or network gap becomes a timeout, and r5 records a permanent FAIL [LIVE]
- **Where:**
  - The deadline is wall-clock and set when the station starts: `AdvancedGameRuntimeServiceImpl.java:1878-1881`. The minimum is 10 s (`AdvancedGameConfigValidator.java:724-726`).
  - Expiry is judged on server receive time: `:513` → `expireIfNeeded` `:1972-1996`.
  - For r5 configs, a timeout writes `gameplayDecision{outcome:FAIL, reason:TIMEOUT}` (`:1983-1995`).
  - The deploy script stops then starts the jar (`run-chengyinhub-admin.sh:33-51`), with up to 60 s drain plus startup time.
- **What the player sees:** "网络断了，答案还没送到". When they resend after the service comes back, they get "高级玩法已结束" or the timeout ending.
- **Progress:** that station's attempt is lost, and the r5 branch outcome is already settled.
- **Fix:**
  - Accept a submit received within deadline + 5 s of grace. Better: record a downtime window at startup and push deadlines of RUNNING sessions forward by it.
  - Add a deploy preflight that counts RUNNING timed sessions and asks for confirmation before deploying.
- **Effort:** M. **Confidence:** medium-high.

---

## P2

### P2-1 The "result unknown" copy contradicts itself [LIVE]
- **Where:**
  - `chengyinhub-xcx/pages/play/utils/play-net-fail.js:18` sets `msg:'网络异常，请重试'`.
  - `pages/play/index.js:342-345` keeps that msg when it converts the failure to "unknown".
  - `:7095` (arrive) and `:7113` (game) prepend it.
- **What the player sees:** "网络异常，请重试；打卡结果待确认，请重新进入后查看，暂请勿重复提交". The arrive may have committed. The copy points to re-entering the page instead of the in-page "核对一次" at `:7068`.
- **Progress:** safe.
- **Fix:** in the unknown branch, replace the copy with "网络不稳，结果确认中" and make the toast action "核对一次" (`verifyArrivalWrite`).
- **Effort:** S. **Confidence:** high.

### P2-2 English infra errors leak, and a Redis outage locks writes as "unknown" [LIVE]
- **Where:**
  - `chengyinhub-common/.../UserSafeMessage.java` and client `chengyinhub-xcx/utils/transport/safe-user-message.js` are both blocklists.
  - Node test: "Unable to connect to Redis", "Redis command timed out", "No value present", "Cannot parse null string: null" and "Required request body is missing" all pass through unchanged.
  - Entry points: `GlobalExceptionHandler.java:227-245` and `ApiAdvancedPlayController.java:110,117`.
  - `RateLimiterAspect.java:81`: Redis down → "服务器限流异常，请稍候再试". `:69`: "访问过于频繁" uses a 500-coded `ServiceException`. Every basic play write has `@RateLimiter`, and the client treats non-terminal responses as unknown (`index.js:342`).
- **What the player sees:**
  - An English error.
  - Or, during a Redis blip: "服务器限流异常，请稍候再试；打卡结果待确认…" with the screen locked, even though the method body never ran.
- **Fix:**
  - Switch both sanitizers to an allowlist (CJK-dominant text, or `ServiceException` only). Anything else gets the generic text.
  - Make rate-limit and Redis-down responses 429/503 with `intentNotExecuted=true`.
- **Effort:** M. **Confidence:** high for the leak, medium for how often the lock happens.

### P2-3 Location loss mid-route is never detected, and mixed routes can be forced to scan only [LIVE]
- **Where:**
  - `pages/play/index.js:6064-6135` registers only `wx.onLocationChange`. There is no `wx.onLocationChangeError` anywhere in the repo.
  - `play-location-once.js:201`: `nearNodeId` is only ever set, never cleared.
  - `index.wxml:1190`: on routes with merchant codes, the main button becomes 扫码到达 when `gpsOk:false`. It does not check whether the run has started. After the start, the server does not need location (`PlayBasicCommandApplication.java:746-765`).
- **What the player sees:**
  - Location turned off: the screen still shows "定位已开启", and "下一站 · Xm" freezes.
  - After a revoke while backgrounded: "定位未开启，可扫码到达", with no Settings guide.
  - A street station without a code opens only the camera.
- **Progress:** not lost.
- **Fix:**
  - Add `onLocationChangeError` plus a 60 s staleness watchdog that sets `gpsOk:false`, clears `_loc` and `nearNodeId`, and calls `locStart.guide`.
  - Gate the 扫码到达 swap on `_startLocationNeeded()`.
- **Effort:** S–M. **Confidence:** medium. Raise to P1 if mixed street/merchant routes exist.
- **Official docs:** `wx.onLocationChangeError` for listening to failures; `wx.startLocationUpdate` for foreground continuous location.

### P2-4 Accuracy threshold: client 80 m vs. server 200 m, and the copy promises a scan that may not exist [LIVE]
- **Where:**
  - `pages/play/utils/play-accuracy.js:6-8` uses 80 m.
  - The server uses 200 m: `arrival-radius.js:15`, `arrival-policy.v2.json:8`. The comment at `PlayBasicCommandApplication.java:779` is stale.
  - `index.js:5938-5942` shows the constant "定位精度不足 · 可扫码完成".
  - `play-location-once.js:189` returns early above 80 m.
- **What the player sees:** indoors at 80–200 m accuracy, 我已到达 never lights up even though the server would accept. Street routes, which have no codes, still say "可扫码", and so do runs that have already started.
- **Fix:**
  - Take the threshold from `START.maxAccuracyMeters`.
  - Show the hint only while `_startLocationNeeded()`.
  - Drop "可扫码" when the route has no codes.
- **Effort:** S. **Confidence:** high.
- **Official doc:** `wx.getLocation` returns `accuracy` in meters.

### P2-5 The start gate loops "定位不准，再试一次", and a denied permission is never routed to Settings [LIVE]
- **Where:** `pages/play/index.js:8214-8232` `_startRefusal`.
- **What the player sees:**
  - With iOS "Precise Location" off for WeChat, accuracy is 1–3 km, so retrying can never succeed.
  - With `auth deny`, the same modal opens again: "没有取到定位，请开启定位后重试". It never calls `wx.openSetting`.
- **Fix:**
  - Route the fail to `_locationGuide(err)` / `wx.openSetting`.
  - For ACCURACY_LOW, add a line: "到室外开阔处，或在系统设置中为微信打开「精确位置」".
  - After N failures, offer the start-mode sheet.
- **Effort:** S. **Confidence:** medium-high.

### P2-6 Backgrounding while the location primer is open leaves 开启定位 dead [LIVE]
- **Where:** `pages/play/index.js:5892,5901` and `play-location-once.js:47-63`.
- **Why it breaks:** `onHide` → `_stopTracking` bumps `_playLocationEpoch`. The modal's tap callback is then discarded, `gpsHint` stays "正在请求定位…", and `_locAsked=true` blocks any second request.
- **What the player sees:** the button does nothing, and the system location prompt never appears. On street routes the only way out is 换个方式.
- **Fix:** close the primer and reset `_locAsked` / `gpsHint` on `onHide`, or re-check in the modal callback with a fresh epoch.
- **Effort:** S. **Confidence:** medium-high.

### P2-7 When storage is full, 我已到达 jams with no message [LIVE]
- **Where:**
  - `pages/play/utils/play-route-state.js:214`: `persist()` throws when `setStorageSync` fails.
  - `index.js:936-950` `_routeWritePayload` → `index.js:6941` inside `arrive()`.
  - The fast path in `_withThoughtSync` (`index.js:955`) calls `write()` synchronously. The exception escapes `arrive()` before `.then/.finally` are attached, so `_finishRouteWriteContext` never runs and `_arrivalWriteInFlight` stays true (`index.js:7085-7088`).
  - On the step-sync path the exception goes into `.catch`, which returns silently because `notSent` is false (`index.js:6986-6988`).
- **What the player sees:** tapping 我已到达 does nothing. Scanning shows "上一次打卡还在确认，请稍等". The friendly "请释放存储空间" message is never shown.
- **Progress:** not lost, but the player must reload the page.
- **Fix:** wrap payload building in try/catch in arrive, checkin and the other write paths. On error, call `_finishRouteWriteContext` and show the message.
- **Effort:** S. **Confidence:** high on the code path, medium on frequency.
- **Official doc:** local storage is limited to 10MB in total and 1MB per key (`wx.setStorageSync`).

### P2-8 The 继续游戏 list and the NPC gate disagree with the server's continue rules [LIVE]
- **Where:**
  - `chengyinhub-system/src/main/resources/mapper/business/PlayerRunSessionMapper.xml:59`: `g.expires_at > now()`. The server allows continuing: `CurrentPlayRegistration.java:246`, `TopicRouteRuntimeServiceImpl.java:1899-1904`.
  - `:51`: `a.end_date >= curdate()` compares a DATE with a DATETIME.
  - `ApiAiNpcController.java:300-302` → `PlayTeamMapper.xml:296`: `expires_at > now()`, matching only `member_id`.
- **What the player sees:**
  - After the pass expires, the unfinished self-play run disappears from the home page and looks lost.
  - An activity that ended at 18:00 still shows a card until midnight, and tapping it gives "活动已结束".
  - The NPC says "先拿到这个主题的通行证再来问我". Gift, seat and code-grant players are probably refused too.
- **Fix:**
  - Self-play: list the run if a route session exists and it started before `expires_at`.
  - Activities: change to `a.end_date > now()`.
  - NPC: reuse `requireToContinue`.
- **Effort:** S. **Confidence:** high.

### P2-9 Retrying a hint unlock after a timeout says "积分不足" even though it was paid [LIVE]
- **Where:**
  - `PuzzlePlayServiceImpl.java:313-316` checks the balance before the duplicate-key replay at `:330-333`.
  - Client `pages/play/index.js:7880-7883` asks for confirmation again.
- **What the player sees:** after a timeout the points are already deducted. If the remaining balance is below the cost, the retry shows "积分不足". There is no double charge (`uk_member_event_once`). Reloading the page fixes it.
- **Fix:**
  - On the server, check for an existing ledger row for (member, node) before the balance check.
  - On the client, treat a timeout as unknown and refetch `/nodes`.
- **Effort:** S. **Confidence:** high.

### P2-10 Team creation has no idempotency, so a timeout plus retry creates duplicate public teams [LIVE]
- **Where:**
  - `PlayTeamServiceImpl.java:77-137` has no request id and no "already leading a recruiting team" check.
  - `sql/migration_20260820_play_team_core.sql` has only owner/expire indexes.
  - `chengyinhub-xcx/subpackageMember/utils/team-up.js:35-36` shows "网络异常，请稍后重试".
- **What the player sees:** a ghost public team plus an IM group. Others can join it, which splits the group.
- **Fix:** add a `requestId` with a unique (leader, request_id), or return the leader's existing recruiting team for the same activity.
- **Effort:** S–M. **Confidence:** high.

### P2-11 When two teammates act at once, the loser gets a 400 and a stale screen [LIVE]
- **Where:**
  - `AdvancedGameRuntimeServiceImpl.java:723` (also `:488`, `:1283`, `:2679`): a CAS miss throws `IllegalStateException` "状态已更新，请刷新后重试".
  - The controller returns 400 with no view. The explicit version-check path (`:336`) already returns 409 with a fresh view.
- **What the player sees:** an error message, the old state still on screen, and no refresh button.
- **Fix:** throw `versionConflict(requireAccessible(...), memberId)` on a CAS miss.
- **Effort:** S. **Confidence:** high.

### P2-12 The station countdown uses the phone clock [LIVE]
- **Where:** `pages/play/components/advanced-game/index.js:741` (master `:720`) computes `deadlineAt - Date.now()`. The server view (`AdvancedGameRuntimeServiceImpl.java:4024`) sends no `serverNow`. The project already does this correctly in `utils/order-status.js:54-58` and `theme-backpack.js:135-154`.
- **What the player sees:**
  - Phone clock slow: the screen shows time left, but the submit gets "高级玩法已结束".
  - Phone clock fast: it reaches 0 early.
- **Fix:**
  - Add `serverNow` to the view and compute an offset.
  - Also use the same offset for `arrival-reading.js:18` `capturedAt`. That one is latent: today `maxAgeSeconds` is null.
- **Effort:** S. **Confidence:** high.

### P2-13 A steps challenge that crosses midnight loses its progress [LIVE]
- **Where:**
  - `AdvancedGameRuntimeServiceImpl.java:2247,2260` (master `:2243/2260`) checks `todaySteps >= goal`.
  - `WeRunDecryptor.java:115`: just after midnight, "微信运动缺少今天读数，请重新同步".
- **What the player sees:** 4000/5000 at 23:50 becomes 30/5000 at 00:05.
- **Fix:** record the start day and a step baseline, and judge on the sum of the start day and today. WeRun returns 31 days.
- **Effort:** S/M. **Confidence:** high.

### P2-14 The MySQL session time zone is not enforced [LIVE, latent]
- **Where:**
  - `chengyinhub-admin/src/main/resources/application-druid.yml:9` sets only `serverTimezone`. It has neither `forceConnectionTimeZoneToSession` nor `SET time_zone`.
  - About 547 SQL `now()`/`curdate()` calls are compared with instants computed in Java, for example `expires_at` = Shanghai 00:00 (`PlayerRunSessionMapper.xml:51,59`, `PlayTeamMapper.xml:296-299`, `CmsActivityMapper.xml:203,481`).
  - CI pins `+08:00`, but `ci/upgrade-startup-smoke.sh:381` uses `+00:00`.
  - `production-preflight.sh:43-51` checks only the JVM time zone.
- **Impact:** if the production DB session is UTC, SQL gates are off by 8h compared with Java gates. Unverified: no production access.
- **Fix:** add `connectionTimeZone=Asia/Shanghai&forceConnectionTimeZoneToSession=true` to the JDBC URL, or an init SQL `SET time_zone='+08:00'`. Add `SELECT @@session.time_zone` to preflight.
- **Effort:** S. **Confidence:** medium.

---

## IMPROVE

- **I-1 Play-flow storage has no budget or eviction** [LIVE]
  - **Where:**
    - `pages/play/utils/fe-story-cache.js:12,64`: one `cy_fe_story:*` key per run, never evicted. A key over 1MB fails silently.
    - `story-resume.js:67`: prune skips `:n` drafts.
    - `circle_session_m*_t*` (`index.js:757`) and role-seen keys (`index.js:2912`) are never cleaned.
  - **Why it matters:** this is what makes P2-7 reachable.
  - **Fix:** in app `onLaunch`, run an LRU on `getStorageInfoSync`: when over 6MB, delete `cy_fe_story:*` and `cy_story_resume:*` for other runs. **Effort:** M.
- **I-2 A background kill loses the time between hide and kill** [LIVE]
  - **Where:** `pages/play/index.js:1272-1290,1425-1440`. Tracking and timers are released correctly on `onHide`.
  - **Gap:** a background kill usually does not trigger `onUnload`, so the restored elapsed time stops at the hide.
  - **Fix:** store `savedAt` and add the wall-clock gap on restore, or say in the finish screen that the time covers foreground play only. **Effort:** S. **Confidence:** low-medium; needs a real-device check.
- **I-3 The team controller returns raw exception text** [LIVE]
  - **Where:** `ApiPlayTeamController.java:329-335`: `error(e.getMessage())`. A `DuplicateKeyException` puts SQL and table names in the response body. The mini program masks it, but the raw body still goes over the network.
  - **Fix:** use `UserSafeMessage.of(...)`. **Effort:** S.
- **I-4 Weekly scene rotation changes at Monday 08:00 Shanghai** [LIVE]
  - **Where:** `ThemeRuntimeConfig.java:219-222` computes the week in UTC. The scene is frozen per run, so runs in progress are not affected.
  - **Fix:** use `atZone(Asia/Shanghai)`. **Effort:** S.
- **I-5 Deploys during play**
  - The stop → start deploy causes ≥60 s of 502 / connection refused. Basic writes survive it through unknown → receipt → replay, but every in-flight player sees the "待确认" copy (see P2-1).
  - Suggest a deploy preflight that counts players in progress or in a RUNNING timed session (ties to P1-5), and deploying during the 02:00–06:00 low window.

## Checked and fine (not findings)

- **Self-play pass expiry:** a run that has started can be finished after the pass expires (`requireToContinue`). The pass expires at next-day 00:00 Shanghai (`CmsRegistrationServiceImpl.java:1136-1145`).
- **Auto-verify:** `RegistrationAutoVerifyTask` writes only `verification_status` and does not end runs. No midnight job closes in-progress runs.
- **Restarts:** JWT and Redis sessions survive a restart. Play state is in the DB. `wx.getUpdateManager` restarts only after the user confirms.
- **Retries and dedupe:** POSTs are not auto-retried. Basic writes dedupe with `uk_topic_route_action(session_id,member_id,action_id)` and `uk_topic_route_receipt`. Hint charging takes the ledger row before deducting points.
- **Resume on another device:** server-authoritative. Nodes and route state come from the server, and only the paused timer is mirrored locally. There is no single-device enforcement; concurrent devices are handled by CAS.
- **iOS date parsing:** server time strings go through `toTimestamp` (+08:00) or `parseServerTime`. No bare `new Date('yyyy-MM-dd HH:mm:ss')` risk was found.

## Official WeChat docs referenced

- Location: `wx.getLocation` (the `accuracy` field), `wx.startLocationUpdate` / `wx.onLocationChange` / `wx.onLocationChangeError`, `wx.openSetting` and `wx.getSetting` (`scope.userLocation`).
- Privacy: `wx.requirePrivacyAuthorize` / `wx.onNeedPrivacyAuthorization`.
- Lifecycle: `Page.onHide` / `onUnload`, and the rule that a background kill does not guarantee `onUnload` (operating mechanism docs).
- Storage: `wx.setStorageSync` (10MB in total, 1MB per key).
- Network: `wx.request` timeout and failure callbacks.
- Updates: `wx.getUpdateManager`.
