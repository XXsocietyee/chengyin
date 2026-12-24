# Release steps — package release-closeout-20261222

For the person who releases. The production baseline is master `fa8a9d00`. Nobody recorded which database scripts
ran after it, so **the state of every script is unknown until the check file says otherwise**. This page does not
decide anything for you: every switch stays off, and every data change that needs a person says so.

Files in this folder:

- `release-migration-precheck.sql`: the read-only check file. It contains only SELECTs inside one `START TRANSACTION READ ONLY … ROLLBACK`, with time limits.
- `release-migration-pack.md`: the full ordered list, generated. It gives each script's checksum, its change, whether it can run twice, its lock risk, old and new code, and its undo.
- `release-migration-pack.json`: the same list as data. The rehearsal reads it.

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
  - **b11** The two message tables of a later script, and whether one with an older structure is already there.
  - **b12** How many event types (活动类型) the event form can offer.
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
  - The script `migration_20261219_im_dm_gate_group_extras.sql` is **not in this package yet**. It comes with the next refresh, and this check is there so its answer is known in advance.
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

### 3 Database scripts, before the new code

Run the scripts with `chengyin-db-migrate` (read-only pre-check plus your OK), one file at a time, in the order of `release-migration-pack.md` §1:

| Round | What | Scripts |
|---|---|---|
| A | Must exist before the new code starts: the new code uses them even with every switch off | `20261202_promo_code`, `20261203_support_ticket`, `20261213_newcomer_promo_code`, `20261217_member_hero_bg`, `20261222_apple_pass`, then directly `20261222_apple_pass_notification_shape`, `20261222_member_age_band`, `20261126_club_post_hide_lane`, `content_i18n_preset_tables_20261222`, `20261210_external_game` |
| B | Before the new code; the new code tolerates them missing or keeps them behind an off switch | `20261219_apple_token`, `20261219_club_loop_calendar`, `20261219_club_loop_rsvp`, `20261219_platform_diagnostics`, `20261219_support_tickets`, `20261222_account_media_erasure`, `20261222_analytics_opt_out`, `20261222_member_login_password`, *(phone look, rule 6)*, `20261222_read_path_indexes`, `20261219_usage_records`, `20261222_k1_club_directory_roster_indexes`, `20261219_club_loop_checkin`, `20261222_account_link`, `xmas_tree_line_20261214` |
| C | Data a person confirms (Christmas, theme, prices) | the 16 Christmas files in the listed order, `20261127_prefab_life_worldclass`, `20261201_whole_yuan_prices` |

Why "database first, then code" is safe: for every script in rounds A to C, the old code (`fa8a9d00`) keeps working after the script ran. Old statements name their columns, the new columns are nullable, and the rewritten `platform_pass_order` checks still accept old orders. Each script's line in §2.2 says why.

The one exception is the job row in round D. It is therefore run after the new code.

For scripts with a lock or size risk (`release-migration-pack.md` §2.1):

- These are `ums_member` columns and index, the 11 read-path indexes, `cms_activity` indexes, and the `platform_pass_order` check rewrite, which copies the table and blocks writes to it.
- Run them at a quiet time.
- Make sure no long transaction is open on those tables.
- Use a short `lock_wait_timeout` (for example 10 seconds) in your session, so a waiting ALTER gives up instead of queueing all queries behind it.

### 4 Code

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

### 7 Switches that stay off

None of these is switched on by this release. Each needs its own decision. The table says what must be true before it is switched on.

| Switch | Where | Before switching it on |
|---|---|---|
| `chengyin.account-link.enabled` | app property | Stays off in this release. Needs its own decision, and the phone-duplicate counts (rule 6) must be understood first. |
| `feature.flag.appDiagnostics` | sys_config | The privacy text that names crash reports is public (b6 shows the active agreement versions). |
| `feature.flag.clubMeetupCheckin` | sys_config | Its seven medal rows (`CLUB_INPERSON_*` ×4, `CLUB_LEADER_*` ×3 in `growth_badge`) are set to status `'0'` at the same time. |
| `platform-pass.apple.open` (`PLATFORM_PASS_APPLE_OPEN`) | app property | `SELF_PLAY_CONTACTLESS_ENABLED` is on, `platform-pass.apple.enabled` is on, and b8 shows the new 6-column notification table. |
| `platform-pass.apple.enabled` (`PLATFORM_PASS_APPLE_ENABLED`) | app property | Both Apple pass scripts are `APPLIED`, and the Apple settings (bundle id, root certificates, products) are filled in on the app host. |
| `self-play.contactless.enabled` (`SELF_PLAY_CONTACTLESS_ENABLED`) | app property | The product owner approved starting self-play without name and phone. |
| `chengyin.password-sign-in.enabled` | app property | `20261222_member_login_password` is `APPLIED`, and the iPhone app with password sign-in is released. |
| `feature.flag.supportTickets` | sys_config | The iOS "my tickets" screen is released. |
| `feature.flag.usageRecords` | sys_config | The iOS "consent records" screen is released. |
| `privacy.analytics.default-enabled-mini` / `-app` | app property | Not changed in this release: the mini-program stays `true`, the iPhone app stays `false` (rule 8). |
| `feature.flag.clubCalendarFeed` | sys_config (no row = off) | The calendar and club event tables exist, and the owner wants calendar links. |
| `feature.flag.clubRsvp` | sys_config (no row = off) | The three `club_event_*` tables exist, and the reply screens are released. |
| `feature.flag.clubGuestReply` | sys_config (no row = off) | `feature.flag.clubRsvp` is on, and `chengyin.pii.key` is configured (guest contacts are stored encrypted). |
| `account.media.erasure.enabled` | sys_config | The erasure task has run in count-only mode and a person has read its counts. Deleting files cannot be undone. |
| `apple.login.nonce.mode` = `enforce` | sys_config (stays `shadow`) | Nearly all users have the iOS version that sends the nonce. |
| `chengyin.age-policy.teen-access-enabled` | app property | The owner decides teen access per market. Phase 1 is 18+ only. |
| `dataRetentionCleanupTask` (sys_job status) | sys_job | Its own OK after a fresh backup and the b5 counts (rule 5). |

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

1. **Before you roll the code back**, delete the job row: `DELETE FROM sys_job WHERE invoke_target = 'accountMediaErasureTask.run()';`. Otherwise the old code does not start, or all timed jobs stop. This is the only database step a code rollback needs. The old code works with every other new table, column and index.
2. **Can be undone without losing data:**
   - Drop the indexes (`20261222_read_path_indexes`, `20261222_k1_club_directory_roster_indexes`, the index parts of `20261219_club_loop_checkin` and `20261222_account_link`).
   - Delete the switch rows that are still `false`.
   - Delete the job row.
   - Remove `replayEnabled` (`20261218_xmas_carol_replay`).
   - Reverse the exact-text Christmas line changes (`final_stop_feedback`, `next_tree_text`, `station_photo_text`, `draw_xhs`). The old texts are in the files.
   - None of these is needed for a code rollback.
3. **Cannot be undone without losing data, or only from the backup:**
   - Dropping any new column or table loses what was written into it: member background pictures and age groups, promo codes, support tickets, Apple tokens, club replies and photos, diagnostics, translations, and the photo erasure queue (its files can then never be found).
   - Never drop the Apple pass columns or tables once an `APPLE` order exists: those are payment records.
   - The account link audit table is never dropped.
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
