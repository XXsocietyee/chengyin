# Release steps — package release-closeout-20261222

For the person who releases. This page decides nothing for you. Every switch stays off. Every data change that needs a person says so.

## On one page

**What goes live**

- The new server code (master at the commit named in `release-migration-pack.json` → `generatedFor`), with 52 database scripts. 51 run in the order below. One (`content_i18n_20261209`) is never run.
- After that, and only after that, the iPhone app 1.0.

**Order of the whole release**

1. Write down what runs now (step 0).
2. Backup, then run the check file (steps 1–2).
3. Database scripts, rounds A, B and C (step 3).
4. New server code (step 4).
5. Round D, the one script that needs the new code (step 5).
6. Check file again (step 6).
7. Only then the iPhone app 1.0 (section 7). **Reason:** older servers do not know requests that the new app sends.
8. Later, one at a time: privacy text v2.2, timed jobs, switches. Each is its own owner step (sections 8 to 11).

**Open decisions (owner decides)**

| # | Decision | Section |
|---|---|---|
| 1 | OK for the Christmas, theme and price data (round C) | Rule 7 |
| 2 | Clean-up for accounts deleted earlier, and switching on `dataRetentionCleanupTask` | Rule 5 |
| 3 | What happens to the rows in the media ownership count (b13: plays, templates, clubs, posts, profiles, comments, shops) | Section 9 |
| 4 | Covers under old paths (b14), and refund cases staff must finish first (b15) | Step 2 |
| 5 | What happens to old club announcements that are overdue (b16), before `clubEventOpsTask` goes on | Section 10 |
| 6 | Switching on each of `clubEventOpsTask`, `clubPostMediaReviewTask`, `merchantCrmDeliveryRecoveryTask` | Section 10 |
| 7 | Publishing privacy text v2.2 for the app, and whether chat messages of deleted accounts are emptied (if v2.2 names it) | Section 8 |
| 8 | Each switch in section 11, one by one: account linking, contactless self-play and usage records are wanted for 1.0 | Section 11 |
| 9 | Publishing the agreement texts | Section 12 |

This release does not touch any `ai.*` setting.

Files in this folder:

- `release-migration-precheck.sql`: the read-only check file. It contains only SELECTs inside one `START TRANSACTION READ ONLY … ROLLBACK`, with time limits.
- `release-migration-pack.md`: the full ordered list, generated. It gives each script's checksum, its change, whether it can run twice, its lock risk, old and new code, and its undo.
- `release-migration-pack.json`: the same list as data. The rehearsal reads it.

## Step 0 — write down what runs now (first of all)

The recorded production baseline is master `fa8a9d00`. What really runs may be newer, and nobody recorded which scripts ran after it. So every step below first checks whether it was already done.

1. Write down which build runs on the app host now: its commit id and start time, as the running app reports it. Do not restart or change anything to find out.
2. If the running build is not `fa8a9d00`, write that down. The steps still work: the check file finds what is already there.
3. Run the check file (step 2) and keep its part [a]. Each script line says `APPLIED` if it is already there. Those are the scripts already applied.
4. Keep part [b] b1: it shows which timed jobs the database has, and whether the running build knows them.
5. Every later step starts with "check first". If the check says it is already done, skip that step and write down that it was skipped.

## Rules to read first

1. **Run only what the check file marks `NEEDED` or `PARTIAL`.** Never run a script marked `APPLIED`, `CONFLICT`, `BLOCKED_PREREQ` or `DO_NOT_RUN`. `CONFLICT` and `BLOCKED_PREREQ` go to a person.
2. **`*_job_post_deploy.sql` runs only after the new code is up and healthy.**
   - The scheduler checks every `sys_job` row when the app starts, and every 2 seconds on the leader.
   - A row whose bean is missing in the running build stops **all** timed jobs, or stops the old app from starting at all.
   - Check **b1** lists every job row with `in_new_build` and `in_old_build`.
     - Before the new code is live, every row must show `in_old_build = 1`.
     - After it is live, every row must show `in_new_build = 1`.
3. **Never run `migration_content_i18n_20261209.sql`.** Run `migration_content_i18n_preset_tables_20261222.sql` instead (#482).
   - Three of the old file's table names are wrong: `cms_preset_route`, `cms_preset_route_node` and `cms_preset_theme_style` do not exist. The real tables are `preset_route`, `preset_route_node` and `preset_theme_style`.
   - On a first run, the old file adds the `i18n` column to 5 tables and then stops with error 1146.
   - On a second run, it stops at its first statement with error 1060 and changes nothing.
   - **If it was already run** (the check shows "i18n on the 5 tables it can reach = 5/5"), there is nothing to undo. The replacement file adds only the 3 missing columns, and it is safe from every starting state.
   - Do not create `cms_preset_*` tables by hand to make the old file pass. The check counts them, and the count must be 0.
   - The English text drafts (`sql/draft_20261209_content_en_*.sql`) are not part of this package. They only write to the first five tables.
4. **`migration_20261222_apple_pass_notification_shape.sql` runs directly after `migration_20261222_apple_pass.sql`**, with nothing in between.
5. **Two things are NOT in the normal order. Each needs the new code live, a fresh backup, a count first and its own written OK:**
   - **`_deploy_deregister_footprint_cleanup_20261222.sql`** (clean-up for accounts deleted earlier):
     1. Run it once as it is (`@owner_approved = 0`). It only counts. Keep the counts.
     2. After the OK, set `@owner_approved = 1` and run it in one `mysql` session at a quiet time.
     3. Run it again with `0`: every `leftover_rows` must be 0. It cannot be undone except from the backup.
     4. It refuses to clean if `20261222_account_media_erasure` has not run, because the photo file addresses would be lost.
   - **Switching on `dataRetentionCleanupTask`** (its `sys_job` status `'0'`):
     - Its first run deletes for good: AI chats (`npc_chat_log`) older than 90 days, AI logs (`ai_generation_log`) older than 180 days, and browse records, events, diagnostics, roam locations and club guest details by their own ages.
     - Check **b5** shows whether it is on and how many rows it would delete.
     - Production status: unknown, check. Two older scripts register it differently: one with status `'0'`, one with `'1'`.
6. **`_precheck_ums_member_phone_duplicates_20261222.sql` is a read-only look before `20261222_read_path_indexes` and `20261222_account_link`.**
   - It prints counts of duplicated phone numbers only.
   - Both scripts add a plain, non-unique index on `ums_member.phone`, so duplicates do not block them.
   - Keep the numbers: they matter before account linking can ever be switched on.
7. **Christmas, theme and price data (round C) need a person's OK.**
   - Each script's line in `release-migration-pack.md` §2.3 says what to confirm and what happens if it runs after Christmas.
   - In short: they only change what new players see. The lottery line promises a draw on 3 Jan.
   - Some headers say the Christmas files were run by hand on production on 12-17/12-18: unknown, check.
   - The Christmas chain is **run once, in order**. Nine of its files must not run twice:
     - Four of them put old live text back if run again: `20261216_xmas_shanghai_route`, `20261218_xmas_sh_area`, `20261218_xmas_areas` and `20261218_xmas_city_ticket`.
     - Five stop at their own first check if run again: `20261217_xmas_sh_ch1_nocoord`, `20261218_xmas_sh_yuyuan`, `20261218_xmas_short_subtitle`, `20261218_xmas_draw_xhs` and `20261222_k1_club_directory_roster_indexes`.
   - The check marks a chain step `APPLIED` as soon as this step **or a later one** is in place.

8. **The "usage data" switch (#469, `20261222_analytics_opt_out`) must be live before the app version that shows the new privacy text.**
   - Order: this release, with its script and the new code, comes first. Only then may the iPhone app version whose privacy text names the "usage data" choice go out.
   - The mini-program setting stays as it is: `privacy.analytics.default-enabled-mini` (`CHENGYIN_ANALYTICS_DEFAULT_ENABLED_MINI`) stays `true`, as today. Do not change it in this release.
   - The iPhone app default `privacy.analytics.default-enabled-app` stays `false`, as #469 ships it.
   - Run the script before the code. If `recommendationScoreDailyTask` is on and the table is missing, its runs fail.

9. **Privacy text order.** The per-client version change (#512) must be live before a privacy text v2.2 is published for the app. Never raise the shared version number alone. See section 8.
10. **#994, #1000 and #1007 go live together**, in the same build, never one alone. See section 9.
11. **Every step checks first whether it was already done** (step 0). A script marked `APPLIED` is skipped.


## Steps

### 1 Backup

Take a fresh, restorable backup of the database and note its time. Without it, several undo paths below do not exist.

### 2 Check file, before

Run the check file with your own read-only access, for example `mysql --force … < release-migration-precheck.sql`, and save the output.

- `--force` lets one timeout (error 3024) not hide the other answers. The `mysql` client keeps the `/*+ MAX_EXECUTION_TIME */` hints.
- Do not run it while a script is running: the read-only transaction holds read metadata locks until its final ROLLBACK.

Read the output in this order:

- **[a]** One row per script with its status. Anything other than `NEEDED`, `PARTIAL`, `APPLIED` or `DO_NOT_RUN` stops the release for that script.
- **[b]** The before/after questions. Write the answers down; you compare them in step 6.
  - **b1** Job beans against the new and old builds.
  - **b2** Is `communityPostMaintenanceTask` on, and does it succeed in the last 7 days?
  - **b3** Rows waiting in `community_post_outbox` and `community_erasure_job`, by state, with the oldest date.
  - **b4** Penalties still `ACTIVE` after their `ends_at`.
  - **b5** The retention job and the oldest AI chat and AI log rows.
  - **b6** Active agreement versions.
  - **b7** How many login and operation locations are something other than empty, `XX XX` or `内网IP` (counts only).
  - **b8** Whether `platform_pass_apple_notification` exists, and its columns.
  - **b9** Every `feature.flag.*` and release switch, and whether it is on.
  - **b10** Public plays with a stop nobody can complete (an App sensor challenge). One summary line, then one line per stop.
  - **b11** The two message tables of `20261219_im_dm_gate_group_extras`, and whether one with an older structure is already there.
  - **b12** How many event types (活动类型) the event form can offer.
  - **b13** Media ownership count (plays and templates; clubs, club badges, club posts, profiles, comments and shops).
  - **b14** Covers stored under old package paths.
  - **b15** Manual refund cases already recorded whose order has another approved refund.
  - **b16** Club announcements that are due but not sent.
  - **b17** The three paused timed jobs.
  - **b18** Privacy consents by version.
- **[c]** Table sizes for the tables that get columns or indexes.

What b10, b11 and b12 mean, and what to do:

- **b10, stops nobody can complete.**
  - A stop whose template is an App sensor challenge (validation method 7: `still`, `steps` or `audio_clip`) can never be completed. The server refuses every new sensor result on purpose.
  - The check reads what players really get. For a play published with a frozen copy, it reads that copy. For any other play, it reads the stop's template. It also counts running games whose own frozen copy has such a stop.
  - Photo-filter stops (validation method 2 with a filter) are not counted.
  - The summary line gives:
    - the number of public plays affected and of such stops;
    - the running personal and team games with one;
    - the number of sensor templates in the member and library template tables;
    - the same play and stop counts for in-store plays;
    - `team_task_stops`: sensor stops that a task of a team task play points to.
  - The list gives play id, stop id, sensor type and where the stop was read. It shows at most 200 lines per kind. A last line `MORE_NOT_LISTED=<n>` says how many more there are.
  - Plays are sorted the same way as the publishing rule of #852:
    - `completes = NEVER`: nobody can finish this stop. This includes **free-explore plays without a shop** (pure content: no completion rule, no chapter with recruiting, `PERK` terms or an offer, no approved stop with a merchant, and every required chapter has a game stop). There every game stop must be finished, and nothing redeems a ticket.
    - `completes = IN_STORE_TICKET`: a free-explore play with a shop, where the chapter redemption completes the stop and the game is only an extra after scanning in.
    - `completes = TEAM_TASK`: a stop that a task of a team task play (`gameplayRuntime.runtimeScope = TEAM`) points to. Staff or the redemption confirm the arrival, and the task finishes the stop. A stop in the same play that no task points to is still `NEVER`.
    - `IN_STORE_TICKET` and `TEAM_TASK` lines are listed apart and do not block players. The `running_*` counts include pure-content plays and leave out stops a team task points to.
  - **What to do:** if `public_plays_affected` or `running_*` is above 0, show the `NEVER` lines to the owner before the release. Nothing is changed automatically, and this release does not change those plays.
- **b11, message tables of a later script.**
  - The script `migration_20261219_im_dm_gate_group_extras.sql` is in round A of this package. Its line in part [a] says `CONFLICT` in the same case.
  - It creates `im_message_revision` and `im_message_pin` only if they do not exist. If a table of the same name with another structure is already there, the script skips it without an error. Editing, recalling and pinning messages then fail later.
  - `ABSENT`: there is no such table yet, and the script will create it.
  - `NEW_STRUCTURE`: the table is already in the new structure.
  - `OTHER_STRUCTURE`: one of these is true:
    - a column the script needs is missing (`missing_columns`);
    - the table has another NOT NULL column without a default (`extra_required_columns`, for example `sort_no` in the older `im_message_pin`), so a new row cannot be written.
  - `table_rows_estimate` is the database's estimate, not an exact count.
  - **What to do on `OTHER_STRUCTURE`:** stop. Do not run that script, and ask the backend lead. The known way is to take a backup and then rename the old table aside, so the script can create the new one. On production, the rename needs the owner's yes.
- **b12, event types.**
  - The event form in the App and in the mini-program needs at least one event type (`sys_category` type 2, top level, status 1). No script in this repository adds one, so they exist only where an administrator added them.
  - `event_types_listed` is what the form can offer. `event_type_rows` also counts rows that are switched off or not at the top level.
  - `OK`: at least one event type is listed.
  - `NONE_CANNOT_PUBLISH`: the list is empty, and nobody can publish an event from the App or the mini-program.
  - **What to do on `NONE_CANNOT_PUBLISH`:** tell the owner before the release. The owner chooses the names, and an administrator adds them on the category page of the admin site (类型 活动, 状态 显示, top level). This release adds none.

- **b13 to b18: the new counts for this refresh.** Counts and dates only. Keep them; you compare them in step 6 and after the release.
  - **b13, media ownership count.** Rows that hold a registered App picture whose registered owner is another account: plays (with their chapters and stops) and templates (#1000), and clubs, club badges, club posts, member profiles, comments and shops (#1007). It is an upper bound: pictures that the new checks accept anyway (club admins and role holders, shop staff, library albums, source templates, and a picture already stored in the same row) are still counted. The new profile background (`hero_bg`) is not read, because that column only exists after this release.
    - Owner decides what happens to the counted rows. This release changes none of them.
  - **b14, covers under old paths.** Plays and templates whose cover is under `/prod-api/profile/covers/topic-templates/` or `/covers/merchant-games/`. The new app answers show these covers as empty. If a number is above 0, tell the owner before the release.
  - **b15, refund cases.** Manual refund cases in state `MANUAL_REFUND_RECORDED` whose order also has another approved refund. If `recorded_with_other_approved_refund` is above 0, staff finish these cases first.
  - **b16, club announcements due but not sent.** `due_not_sent` and `oldest_due`. Needed before `clubEventOpsTask` goes on (section 10).
  - **b17, the three paused jobs.** Their state. This release does not switch them on (section 10).
  - **b18, privacy consents by version.** Counts per version. Used in section 8.
- Duplicate phone numbers: run `_precheck_ums_member_phone_duplicates_20261222.sql` as today (rule 6) and keep the counts.

### 3 Database scripts, before the new code

Run the scripts with `chengyin-db-migrate` (read-only pre-check plus your OK), one file at a time, in the order of `release-migration-pack.md` §1:

| Round | What | Scripts |
|---|---|---|
| A | Must exist before the new code starts: the new code uses them even with every switch off | `20261202_promo_code`, `20261203_support_ticket`, `20261213_newcomer_promo_code`, `20261217_member_hero_bg`, `20261222_apple_pass`, then directly `20261222_apple_pass_notification_shape`, `20261222_club_event_timezone`, `20261222_member_age_band`, `20261222_play_crew`, `20261226_registration_timezone`, `20261126_club_post_hide_lane`, `20261219_im_dm_gate_group_extras`, `content_i18n_preset_tables_20261222`, `20261210_external_game` |
| B | Before the new code; the new code tolerates them missing or keeps them behind an off switch | `20261219_apple_token`, `20261219_club_loop_calendar`, `20261219_club_loop_rsvp`, `20261219_platform_diagnostics`, `20261219_support_tickets`, `20261222_account_media_erasure`, `20261222_analytics_opt_out`, `20261222_member_login_password`, `20261222_play_open_team`, `20261222_play_presence_choice`, `20261222_play_invite`, *(phone look, rule 6)*, `20261222_read_path_indexes`, `20261226_club_badge_request_receipt`, `20261219_usage_records`, `20261222_k1_club_directory_roster_indexes`, `20261219_club_loop_checkin`, `20261222_account_link`, `xmas_tree_line_20261214` |
| C | Data a person confirms (Christmas, theme, prices) | the 16 Christmas files in the listed order, `20261127_prefab_life_worldclass`, `20261201_whole_yuan_prices` |

Check first, for each script: its line in part [a] must say `NEEDED` or `PARTIAL`. If it says `APPLIED`, skip it and write that down.

`20261226_registration_timezone` (round A) and `20261226_club_badge_request_receipt` (round B) both run before the new code. The new iPhone app reads the order time zone and sends the badge request number.

Why "database first, then code" is safe: for every script in rounds A to C, the old code (`fa8a9d00`) keeps working after the script ran. Old statements name their columns, the new columns are nullable, and the rewritten `platform_pass_order` checks still accept old orders. Each script's line in §2.2 says why.

The one exception is the job row in round D. It is therefore run after the new code.

For scripts with a lock or size risk (`release-migration-pack.md` §2.1):

- These are `ums_member` columns and index, the 11 read-path indexes, `cms_activity` indexes and its new `timezone` column, the `cms_registration` `timezone` column, the new index on `im_message`, and the `platform_pass_order` check rewrite, which copies the table and blocks writes to it.
- Run them at a quiet time.
- Make sure no long transaction is open on those tables.
- Use a short `lock_wait_timeout` (for example 10 seconds) in your session, so a waiting ALTER gives up instead of queueing all queries behind it.

### 4 Code

Check first: write down the build that runs now (step 0). If it is already the new build, skip to step 5.

Deploy the new code. Wait until it is healthy (the readiness probe checks the database, Redis and storage).

### 5 Database script, after the new code (round D)

Run `20261222_account_media_erasure_job_post_deploy` only if check b1, run again now, shows `in_new_build = 1` for every row.

It registers `accountMediaErasureTask` hourly. The task only counts while `account.media.erasure.enabled` is false.

### 6 Check file, after

Run the check file again and save the output.

- **[a]**: every script you ran is `APPLIED`, and `content_i18n_20261209` is still `DO_NOT_RUN`.
- **[b]**: compare with step 2.
  - b1: every row has `in_new_build = 1`.
  - b3 and b4: the counts should not grow because of the release.
  - b9: every switch is still off.
  - b13 to b17: compare with step 2 (section 13).

### 7 iPhone app 1.0, after the server

Server first, then the iPhone app 1.0. Older servers do not know requests that the new app sends (for example the badge request number, the order time zone and the play-together team status).

1. Check first: step 6 is done and b1 shows `in_new_build = 1` for every job row.
2. Check the app host log for one quiet hour: no SQL errors (section 13).
3. Owner decides: release the iPhone app 1.0.
4. The privacy text of 1.0 stays v2.1 unless section 8 is done first.
5. The iPhone app 1.0 sends privacy version v2.1. So with app 1.0 as it is, `chengyin.team-area.enabled` stays off. It can go on only after an app version that shows and sends v2.2 is out (section 8).

### 8 Privacy text v2.2 for the app (owner decides)

Today the app and the mini-program read one version number: `compliance.doc-versions.privacy_policy` (now `v2.1`). The published mini-program has `v2.1` built in. If the server's number is not `v2.1`, the mini-program does not count the saved consent and stops at its consent step again.

**Never raise `compliance.doc-versions.privacy_policy` alone.**

What #512 added (it is in this release):

- A list of extra valid versions, `compliance.accepted-versions.privacy_policy`. It is a start setting of the app host. It ships empty, which changes nothing.
- Each client says which text it showed, in `docVersion` of `POST /api/compliance/consents` and `POST /api/compliance/consents/latest`. A client that sends no `docVersion` gets the default version (`v2.1`). An unknown version is refused (`DOC_VERSION_UNKNOWN`) and nothing is stored.
- There is no separate setting per client. The mini-program keeps `v2.1` because it sends no version and has `v2.1` built in.

Order:

1. Check first: step 6 shows the new code is live (b1 all `in_new_build = 1`).
2. Read the app host's start configuration without changing it. Write down `compliance.doc-versions.privacy_policy` (must be `v2.1`) and `compliance.accepted-versions` (empty today).
3. Owner decides: OK for v2.2.
4. If the v2.2 text names the emptying of chat messages of deleted accounts, the owner decides that first (see the note below).
5. Set `compliance.accepted-versions.privacy_policy` to `[v2.2]` on the app host. Leave `compliance.doc-versions.privacy_policy` at `v2.1`. Restart the app (start setting).
6. Publish the v2.2 privacy text for the app (section 12). Only then release the app version that shows v2.2 and sends `docVersion = v2.2`.

Read-only checks:

- **App:** after the app version with v2.2 is out, b18 shows rows with `doc_version = v2.2`. There are no `DOC_VERSION_UNKNOWN` answers in the app host log.
- **Mini-program:** b18 keeps showing new `v2.1` rows. `compliance.doc-versions.privacy_policy` is still `v2.1`. Open the published mini-program once with a test account: it does not ask for consent again.

Going back: remove `v2.2` from `compliance.accepted-versions.privacy_policy` and restart. Do this only while no app version that sends v2.2 is out.

**Note: emptying chat messages of deleted accounts.** This is not in master today. It exists only on an unmerged branch, with a start setting `chengyin.deregistration.erase-chat-messages.enabled` (default off). It is not in this release. If the v2.2 text names it, the owner decides before v2.2 is public: wait for that change in a later release, or take it out of the text.

### 9 Picture source and media ownership (#994, #1000 and #1007)

- #994: a missing picture source only gives the server a warning. It no longer blocks publishing.
- #1000: plays may only use registered pictures of their own account (or of accepted colleagues).
- #1007: the same ownership check for what members write themselves: clubs (logo, cover, case pictures, badge icon), club posts, profile pictures, comments and shop pictures. A member may use their own uploads or pictures already stored in the same row; for clubs and shops also those of the current owner and active admins or staff. Otherwise the save is refused with 403. No migration, no switch.
- All three are in this release's code. They go live together, in the same build, and never one alone. A code rollback takes all three back together.
- Before the release: keep b13 (media ownership count). Owner decides what happens to the counted rows. This release changes none of them.
- b13 now also counts the #1007 rows. A counted club, post, profile, comment or shop keeps working; only a new picture from another account is refused when it is saved.

### 10 Timed jobs that stay paused (owner decides, one job at a time)

`migration_merchant_z_quartz_jobs_pause_repair_20260826.sql` set these three jobs to paused (status `'1'`). Waiting-list offers, club notices, the photo review of club posts and repeated deliveries need them. This release does not switch them on.

Check first: b17 shows each job's state. b1 must show `in_new_build = 1` for all three.

What each job does on its first run (from the code):

| Job | Runs | First run |
|---|---|---|
| `clubEventOpsTask.run()` | every minute | 1. Waiting list: ends offers whose time has passed and gives the place back; marks paid claims as done; ends claims of ended orders; offers each free place to the next person waiting and sends a "waiting list place" notice. Up to 500 rows per kind per run. 2. Club notices: sends every announcement that is due (b16), **however old**, up to 10 campaigns × 50 people per run. Failed sends are tried again, up to 5 times. |
| `clubPostMediaReviewTask.run()` | every minute | Only when the content check is configured. Closes review tasks that can no longer finish, then sends up to 50 waiting club post pictures to the picture check. No age limit. |
| `merchantCrmDeliveryRecoveryTask.run()` | every minute | Picks up to 20 shop campaigns whose sending stopped half-way, and delivers up to 200 waiting recipients each: a message or a coupon, only with the person's latest marketing yes and within the daily cap. Sent rows are never sent again. No age limit. |

Steps, for each job on its own:

1. Owner decides: yes for this job.
2. **Before `clubEventOpsTask` only:** read b16. If `due_not_sent` is above 0, a person decides first what happens to old announcements. Its first run sends all of them.
3. Switch the job on in the admin job page, not by SQL. The page also tells the running scheduler.
4. Check: b17 shows status `'0'`. In the job log the next runs succeed.
5. Going back: pause the job again in the admin job page.

### 11 Switches that stay off

None of these is switched on by this release. Each is its own owner step.

How to read a value without changing it:

- **sys_config**: check b9 lists every `feature.flag.*` row and its value. **No row means off.** Change it only in the admin parameter page; the page also refreshes the cache. A plain SQL `UPDATE` is not seen until the cache is refreshed.
- **Start setting (app property)**: read the app host's start configuration or environment file. Do not edit it to look. A change needs a restart of the app.

Going back is the same for every switch: set it back to `false` (or delete the row you added), then restart if it is a start setting.

| Switch | Where | Before switching it on |
|---|---|---|
| `chengyin.account-link.enabled` | start setting, default `false` | Wanted for 1.0 (linking a phone to an Apple sign-in). Needs `migration_20261222_account_link.sql` `APPLIED`, the phone-duplicate counts (rule 6) understood, and its own release yes. It also changes WeChat sign-in and phone binding. **Joining two accounts cannot be undone**: switching off again stops new joins only. |
| `self-play.contactless.enabled` (`SELF_PLAY_CONTACTLESS_ENABLED`) | start setting, default `false` | Wanted for 1.0, its own yes: starting self-play without name and phone. |
| `feature.flag.usageRecords` | sys_config, row `false` | Wanted for 1.0, its own yes. The iPhone "consent records" screen is released. |
| `chengyin.team-area.enabled` | start setting, default `false`, needs a restart | Shares a rough place with own teammates for 30 minutes. Only after privacy text v2.2 is public (section 8). |
| `feature.flag.clubEventTimezone` | sys_config, no row = off | Stays off until the app version that sends `placeTimezone` is released. |
| `feature.flag.imMessageRequests` | sys_config, no row = off | Only when #475 is live for mini-program users too. Add the row through the admin page. |
| `feature.flag.imGroupExtras` | sys_config, no row = off | Order: 1. the privacy text names the 90 days; 2. the clean-up job for edited and recalled messages is on; 3. this switch. **That clean-up job is not in master yet** (unmerged branch). So this switch stays off in this release. |
| `feature.flag.playTogether` (the real name of "playTogether") | sys_config, row `false` | Stays off until the age rules (#453) are live. |
| `chengyin.age-policy.teen-access-enabled` | start setting, default `false` | The owner decides teen access per market. Phase 1 is 18+ only. |
| `feature.flag.clubCalendarFeed` | sys_config, no row = off | The calendar and club event tables exist, and the owner wants calendar links. |
| `feature.flag.clubMeetupCheckin` | sys_config, no row = off; only `true` counts | Its seven medal rows (`CLUB_INPERSON_BRONZE`, `_SILVER`, `_GOLD`, `_PLATINUM`, `CLUB_LEADER_BRONZE`, `_SILVER`, `_GOLD` in `growth_badge`) are set to status `'0'` at the same time. |
| `feature.flag.clubRsvp` | sys_config, no row = off | The three `club_event_*` tables exist, and the reply screens are released. |
| `feature.flag.clubGuestReply` | sys_config, no row = off | `feature.flag.clubRsvp` is on, and `chengyin.pii.key` is configured. |
| `feature.flag.appDiagnostics` | sys_config, row `false`; only `true` counts | The privacy text that names crash reports is public (b6). |
| `feature.flag.supportTickets` | sys_config, row `false` | The iPhone "my tickets" screen is released. |
| `platform-pass.apple.enabled` (`PLATFORM_PASS_APPLE_ENABLED`) | start setting, default `false` | Both Apple pass scripts are `APPLIED`, and these are filled in on the app host (names only): `platform-pass.apple.bundle-id`, `platform-pass.apple.app-apple-id`, `platform-pass.apple.root-certificate-paths`, `platform-pass.apple.storefronts` (default USA), `platform-pass.apple.products.MONTH` and `.YEAR` (have defaults). |
| `platform-pass.apple.open` (`PLATFORM_PASS_APPLE_OPEN`) | start setting, default `false` | `self-play.contactless.enabled` and `platform-pass.apple.enabled` are on, and b8 shows the new 6-column notification table. While off, only `platform-pass.apple.sandbox-member-ids` can buy. |
| Sign in with Apple settings | sys_config and start settings | Names only: `apple.clientId` (sys_config, already used today). For revoking the Apple token when an account is deleted: `chengyin.apple.signin.team-id`, `chengyin.apple.signin.key-id`, `chengyin.apple.signin.private-key`. If these are empty, that step is skipped. |
| `chengyin.password-sign-in.enabled` (`PASSWORD_SIGN_IN_ENABLED`) | start setting, default `false` | `20261222_member_login_password` is `APPLIED`, and the iPhone app with password sign-in is released. |
| `privacy.analytics.default-enabled-mini` / `-app` | start setting | Not changed in this release: the mini-program stays `true`, the iPhone app stays `false` (rule 8). |
| `account.media.erasure.enabled` | sys_config, row `false` | The erasure task has run in count-only mode and a person has read its counts. Deleting files cannot be undone. |
| `apple.login.nonce.mode` = `enforce` | sys_config, stays `shadow` | Nearly all users have the iPhone version that sends the nonce. |
| `chengyin.content-check.fallback.enabled` / `.images-enabled` | start setting, default `false` | A second content check channel. The owner decides, and its provider settings are filled in. |
| `chengyin.trusted-publishers.member-ids` | start setting, empty = off | The owner names the accounts whose paid self-play topics skip review. |
| `compliance.accepted-versions` | start setting, empty | Only as in section 8. |
| `dataRetentionCleanupTask` (sys_job status) | sys_job | Its own OK after a fresh backup and the b5 counts (rule 5). |
| Share address `QUESTIFY_SHARE_BASE_URL` | iPhone app build setting, not a server setting | In 1.0 it is `https://www.chengyinhub.com`. Before the app goes out, the share pages and the app-link file must be on the website. |

**Test after `chengyin.team-area.enabled` is switched on** (only then, with two own test accounts, never with real players):

1. Use a free event that is running, made for this test. No payment, no refund. If the server does not allow a free event, stop and ask; do not use a paid one.
2. Both test accounts sign up and join the same team. With only one yes, neither sees a place. After both said yes on their own phone, each sees the other's rough place (about 500 m).
3. An account outside the team sees nothing.
4. After 30 minutes without a new yes, the place is gone for both.
5. Remove the test event as the host. If one of these points fails, set the switch back to `false` and restart.

Start settings that are new and have no value by default, set only when that feature is used: `xmas-card.redeem-merchant-ids`, `external-game.signing.private-key` / `public-key`.

### 12 Agreement texts (owner decides)

Publishing a text is an owner step in the admin site. No legal text is in this repository.

Read-only check, before and after: b6 lists the active versions (`agreement_doc`, status 1).

- The active `privacy` version must be the one the app shows: `v2.1` today, `v2.2` only after section 8, step 5.
- The active `user_agreement` version must be `v2.2`, the value of `compliance.doc-versions.user_service_agreement`.
- If they differ, tell the owner. Do not change the version settings to make them match.

### 13 After the release: is the new code healthy?

All read-only. Run them after step 6, and again the next day.

1. b1: every job row has `in_new_build = 1`. No job row is unknown to the build.
2. The job log shows the always-on jobs succeeding (b2), and no "bean not found" message.
3. The app host log has no SQL errors ("Unknown column", "doesn't exist") on the always-on paths: my orders and order detail, club month calendar, IM messages, play-together team status, member info, pass orders.
4. b13 to b16 again: the counts do not grow because of the release.
5. b17: the three jobs are still paused, unless the owner switched one on.
6. b9: every switch still has its value from before.

If one of these fails, see "Going back".

## If a script stops half-way

1. Stop. Do not run the next script, and do not deploy the code if you are still in rounds A to C.
2. Run the check file again. It tells you where the script stopped:
   - `PARTIAL` means the file completes the missing part. Fix the cause (lock timeout, disk, connection), then run the **same** file again.
   - `CONFLICT` or `BLOCKED_PREREQ` means a person decides. Do not edit the script, and do not run it again.
3. Known half-way cases:
   - `20261127_prefab_life_worldclass` is not one transaction. If its target topic does not have exactly 5 stops and 4 chapters, it stops at its last check after earlier updates are committed. The check marks this `BLOCKED_PREREQ` beforehand, so do not run it then.
   - `20261222_k1_club_directory_roster_indexes`: if only one of its two indexes exists, the file can never finish, because it requires both to be absent. The check says `CONFLICT` and shows which index exists and with which columns. Do not run the file again, and do not write a new migration. Instead, a person:
     1. Checks that the existing index has exactly the expected columns: `idx_club_directory` = `del_flag,status,create_time`, or `idx_club_member_roster` = `club_id,status,del_flag,join_time`. If its columns differ, stop: a person decides whether to drop it, and nothing else is done here.
     2. Adds only the missing one, with the statement from the file, through `chengyin-db-migrate` with an OK, at a quiet time, with a short `lock_wait_timeout`:
        - `ALTER TABLE club ADD KEY idx_club_directory (del_flag, status, create_time);`, or
        - `ALTER TABLE club_member ADD KEY idx_club_member_roster (club_id, status, del_flag, join_time);`
     3. Runs the check file again: the line must now say `APPLIED`. The file itself is never run again.
   - `20261218_xmas_sh_yuyuan` creates session `TEMPORARY` tables. Run it in a fresh session, and never twice in one session.
   - `content_i18n_20261209` was never meant to run. If someone ran it, see rule 3.
4. If the new code is already live and a round A script is missing, the new code throws SQL errors on the paths named in §2.2. Run the missing script (it is safe after the code too), or roll the code back.

## Going back

Roll the code back first, then decide about the database.

The old code works with every new table and column of this release. #994, #1000 and #1007 go back together with the code. The iPhone app 1.0 needs the new server: once 1.0 is out, roll the server back only with the owner's yes.

1. **Before you roll the code back**, delete the job row: `DELETE FROM sys_job WHERE invoke_target = 'accountMediaErasureTask.run()';`. Otherwise the old code does not start, or all timed jobs stop. This is the only database step a code rollback needs. The old code works with every other new table, column and index.
2. **Can be undone without losing data:**
   - Drop the indexes (`20261222_read_path_indexes`, `20261222_k1_club_directory_roster_indexes`, the index parts of `20261219_club_loop_checkin` and `20261222_account_link`).
   - Delete the switch rows that are still `false` (including `feature.flag.playTogether`).
   - Delete the job row.
   - Remove `replayEnabled` (`20261218_xmas_carol_replay`).
   - Reverse the exact-text Christmas line changes (`final_stop_feedback`, `next_tree_text`, `station_photo_text`, `draw_xhs`). The old texts are in the files.
   - None of these is needed for a code rollback.
3. **Cannot be undone without losing data, or only from the backup:**
   - Dropping any new column or table loses what was written into it: member background pictures and age groups, promo codes, support tickets, Apple tokens, club replies and photos, diagnostics, translations, and the photo erasure queue (its files can then never be found).
   - Never drop the Apple pass columns or tables once an `APPLE` order exists: those are payment records.
   - The account link audit table is never dropped.
   - Joined accounts (account linking) cannot be split again.
   - Dropping `club_badge_request_receipt`, the play-together tables or the IM tables loses what was written into them. Drop the new columns `cms_activity.timezone` and `cms_registration.timezone` only after the code is rolled back.
   - The Christmas route and area overwrites (`20261216`, `sh_area`, `areas`, `city_ticket`), the Christmas photo-check changes, `20261127_prefab_life_worldclass` and `20261201_whole_yuan_prices` (prices and revisions) can only be restored from the backup.
   - `20261218_xmas_sh_yuyuan`: delete the copied rows only if nobody bought or played that topic; otherwise take it off sale.
   - `_deploy_deregister_footprint_cleanup_20261222.sql` can only be restored from the backup.

Each script's own undo is in `release-migration-pack.md` §2.4.

## Refreshing this package (maintainers)

When more approved scripts land on master:

```
git fetch origin master && git merge origin/master
python3 -B ci/release_migration_rehearsal.py --refresh-pack --scaffold-new   # adds UNREVIEWED placeholders for new scripts
# fill in each placeholder in release-migration-pack.json (phase, changes, guards, risk, old/new code, undo, checks)
# and its classifier in release-migration-precheck.sql, add a synthetic row / negative control if needed, then:
python3 -B ci/release_migration_rehearsal.py --refresh-pack                  # orders, checksums, job beans, generated tables
python3 -B ci/test_release_migration_rehearsal.py && python3 -B ci/test_release_manifest.py
CHENGYIN_REHEARSAL_MYSQL_PASSWORD=… python3 -B ci/release_migration_rehearsal.py --schema cy_e2e_release_rehearsal --port <loopback port>
```

The static test stays red while any placeholder is `UNREVIEWED`. Refreshing never invents phases or risks.
