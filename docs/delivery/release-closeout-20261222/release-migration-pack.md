# 发布迁移包（release-closeout-20261222）

生产基线 fa8a9d00；发布集 = fa8a9d00 之后新增 / 修改的全部迁移（含 12-01 包的 3 项）。每一项在生产的状态都是 **UNKNOWN**，以只读预检为准。
给发布人的步骤见 `RELEASE-STEPS.md`；基线构成与取代关系见 `migration-ledger.md`；负控与探针见 `release-migration-pack.json`。
下面的表由 `python3 -B ci/release_migration_rehearsal.py --refresh-pack` 从 pack 生成，不要手改。

<!-- BEGIN GENERATED RELEASE INVENTORY -->
## 0 来源与覆盖范围

| 项 | 值 |
|---|---|
| 仓库参考基线 | `fa8a9d00021969371333cc3142fc1b59eb93f6fb`；不声明生产已执行 |
| 源提交 | `f9229724d47d2b93e87a3b18694624a7448a0dde` |
| 源 tree | `ccad411d8f0b1174e1106cd3d4f1cb395a076884` |
| SQL 子树 | `093b82aca5a5efdef8b131ca5b6f27891218f4f4` |
| 依赖台账 SHA-256 | `2b182992bee83ceb51235669d52a943fe75a66760762ba12cdc12e7db71e3933` |
| 发布集 | 52 项；新增 52、修改 0、删除 0 |
| 生产执行状态 | **UNKNOWN**（每一项均未知；以只读预检为准） |

## 1 执行顺序（run = 实际执行序；新代码上线在 C 轮与 D 轮之间）

| run | 轮次 | migrationId | phase |
|---|---|---|---|
| 1 | A_PRE_DEPLOY_REQUIRED | `20261202_promo_code` | PRE_DEPLOY_REQUIRED |
| 2 | A_PRE_DEPLOY_REQUIRED | `20261203_support_ticket` | PRE_DEPLOY_REQUIRED |
| 3 | A_PRE_DEPLOY_REQUIRED | `20261213_newcomer_promo_code` | PRE_DEPLOY_REQUIRED |
| 4 | A_PRE_DEPLOY_REQUIRED | `20261217_member_hero_bg` | PRE_DEPLOY_REQUIRED |
| 5 | A_PRE_DEPLOY_REQUIRED | `20261222_apple_pass` | PRE_DEPLOY_REQUIRED |
| 6 | A_PRE_DEPLOY_REQUIRED | `20261222_apple_pass_notification_shape` | PRE_DEPLOY_REQUIRED |
| 7 | A_PRE_DEPLOY_REQUIRED | `20261222_club_event_timezone` | PRE_DEPLOY_REQUIRED |
| 8 | A_PRE_DEPLOY_REQUIRED | `20261222_member_age_band` | PRE_DEPLOY_REQUIRED |
| 9 | A_PRE_DEPLOY_REQUIRED | `20261222_play_crew` | PRE_DEPLOY_REQUIRED |
| 10 | A_PRE_DEPLOY_REQUIRED | `20261226_registration_timezone` | PRE_DEPLOY_REQUIRED |
| 11 | A_PRE_DEPLOY_REQUIRED | `20261126_club_post_hide_lane` | PRE_DEPLOY_REQUIRED |
| 12 | A_PRE_DEPLOY_REQUIRED | `20261219_im_dm_gate_group_extras` | PRE_DEPLOY_REQUIRED |
| 13 | A_PRE_DEPLOY_REQUIRED | `content_i18n_preset_tables_20261222` | PRE_DEPLOY_REQUIRED |
| 14 | A_PRE_DEPLOY_REQUIRED | `20261210_external_game` | PRE_DEPLOY_REQUIRED |
| 15 | B_PRE_DEPLOY | `20261219_apple_token` | PRE_DEPLOY |
| 16 | B_PRE_DEPLOY | `20261219_club_loop_calendar` | PRE_DEPLOY |
| 17 | B_PRE_DEPLOY | `20261219_club_loop_rsvp` | PRE_DEPLOY |
| 18 | B_PRE_DEPLOY | `20261219_platform_diagnostics` | PRE_DEPLOY |
| 19 | B_PRE_DEPLOY | `20261219_support_tickets` | PRE_DEPLOY |
| 20 | B_PRE_DEPLOY | `20261222_account_media_erasure` | PRE_DEPLOY |
| 21 | B_PRE_DEPLOY | `20261222_analytics_opt_out` | PRE_DEPLOY |
| 22 | B_PRE_DEPLOY | `20261222_member_login_password` | PRE_DEPLOY |
| 23 | B_PRE_DEPLOY | `20261222_play_open_team` | PRE_DEPLOY |
| 24 | B_PRE_DEPLOY | `20261222_play_presence_choice` | PRE_DEPLOY |
| 25 | B_PRE_DEPLOY | `20261222_play_invite` | PRE_DEPLOY |
| 26 | B_PRE_DEPLOY | `20261222_read_path_indexes` | PRE_DEPLOY |
| 27 | B_PRE_DEPLOY | `20261226_club_badge_request_receipt` | PRE_DEPLOY |
| 28 | B_PRE_DEPLOY | `20261219_usage_records` | PRE_DEPLOY |
| 29 | B_PRE_DEPLOY | `20261222_k1_club_directory_roster_indexes` | PRE_DEPLOY |
| 30 | B_PRE_DEPLOY | `20261219_club_loop_checkin` | PRE_DEPLOY |
| 31 | B_PRE_DEPLOY | `20261222_account_link` | PRE_DEPLOY |
| 32 | B_PRE_DEPLOY | `xmas_tree_line_20261214` | PRE_DEPLOY |
| 33 | C_OWNER_GATED_DATA | `20261216_xmas_shanghai_route` | OWNER_GATED_DATA |
| 34 | C_OWNER_GATED_DATA | `20261217_xmas_sh_ch1_nocoord` | OWNER_GATED_DATA |
| 35 | C_OWNER_GATED_DATA | `20261218_xmas_carol_replay` | OWNER_GATED_DATA |
| 36 | C_OWNER_GATED_DATA | `20261218_xmas_final_stop_feedback` | OWNER_GATED_DATA |
| 37 | C_OWNER_GATED_DATA | `20261218_xmas_next_tree_text` | OWNER_GATED_DATA |
| 38 | C_OWNER_GATED_DATA | `20261218_xmas_sh_area` | OWNER_GATED_DATA |
| 39 | C_OWNER_GATED_DATA | `20261218_xmas_areas` | OWNER_GATED_DATA |
| 40 | C_OWNER_GATED_DATA | `20261218_xmas_station_photo_ai` | OWNER_GATED_DATA |
| 41 | C_OWNER_GATED_DATA | `20261218_xmas_photo_requirement_short` | OWNER_GATED_DATA |
| 42 | C_OWNER_GATED_DATA | `20261218_xmas_photo_plain_ai` | OWNER_GATED_DATA |
| 43 | C_OWNER_GATED_DATA | `20261218_xmas_photo_fallback_pass` | OWNER_GATED_DATA |
| 44 | C_OWNER_GATED_DATA | `20261218_xmas_sh_yuyuan` | OWNER_GATED_DATA |
| 45 | C_OWNER_GATED_DATA | `20261218_xmas_city_ticket` | OWNER_GATED_DATA |
| 46 | C_OWNER_GATED_DATA | `20261218_xmas_short_subtitle` | OWNER_GATED_DATA |
| 47 | C_OWNER_GATED_DATA | `20261218_xmas_draw_xhs` | OWNER_GATED_DATA |
| 48 | C_OWNER_GATED_DATA | `20261218_xmas_station_photo_text` | OWNER_GATED_DATA |
| 49 | C_OWNER_GATED_DATA | `20261127_prefab_life_worldclass` | OWNER_GATED_DATA |
| 50 | C_OWNER_GATED_DATA | `20261201_whole_yuan_prices` | OWNER_GATED_DATA |
| — | **部署新代码** | — | — |
| 51 | D_POST_DEPLOY | `20261222_account_media_erasure_job_post_deploy` | POST_DEPLOY |
| ✗ | 永不执行 | `content_i18n_20261209` | DO_NOT_RUN（取代者 `content_i18n_preset_tables_20261222`） |

## 2 有序迁移清单（step = 台账拓扑序；order = 源提交全量迁移中的位置）

| step | order | 文件 | 变更 | SHA-256 | dependsOn | phase |
|---|---|---|---|---|---|---|
| 1 | 113 | `chengyinhub-admin/sql/migration_20261202_promo_code.sql` | ADDED | `f2f0545d5c77596d57e9729f351f6d39776b47e0b28cbf4c6a3e12a90daab577` | — | PRE_DEPLOY_REQUIRED |
| 2 | 114 | `chengyinhub-admin/sql/migration_20261203_support_ticket.sql` | ADDED | `a26a442b7431493f54ec9b9d3d05c8a4dffa9a2679e686fa0a3672f63680634a` | — | PRE_DEPLOY_REQUIRED |
| 3 | 115 | `chengyinhub-admin/sql/migration_20261213_newcomer_promo_code.sql` | ADDED | `7a46e83a9722073c2fe18038f6a51244051a744bbb6331e795437f75cfa58dbc` | 20261202_promo_code | PRE_DEPLOY_REQUIRED |
| 4 | 116 | `chengyinhub-admin/sql/migration_20261216_xmas_shanghai_route.sql` | ADDED | `1bf9521565078a73a45f319d19817b8294c5eb53c4c70f9c6609eec416e45fb7` | — | OWNER_GATED_DATA |
| 5 | 117 | `chengyinhub-admin/sql/migration_20261217_member_hero_bg.sql` | ADDED | `c089cfc478beabd4251f2e01c124fd5d3a1023f4be68da62ab0b4f7ec87b547c` | — | PRE_DEPLOY_REQUIRED |
| 6 | 118 | `chengyinhub-admin/sql/migration_20261217_xmas_sh_ch1_nocoord.sql` | ADDED | `322e8a96320c003deeadd536233fa9d907ba90d2341c406f9f0d61dc65b03ec8` | 20261216_xmas_shanghai_route | OWNER_GATED_DATA |
| 7 | 119 | `chengyinhub-admin/sql/migration_20261218_xmas_carol_replay.sql` | ADDED | `8b45f633b63d79a1809c7b27378632e5cdb3c8f1fd9398923207cf882ef7e18b` | — | OWNER_GATED_DATA |
| 8 | 120 | `chengyinhub-admin/sql/migration_20261218_xmas_final_stop_feedback.sql` | ADDED | `b1d67bd278bebad36d2c3385e90b4bbeb449417ea0c8d97684b56c1a115f8862` | — | OWNER_GATED_DATA |
| 9 | 121 | `chengyinhub-admin/sql/migration_20261218_xmas_next_tree_text.sql` | ADDED | `553b20b57d6d7af4857572a68e9ed9827ef263a93c85204f50bd0b5312e93a73` | 20261218_xmas_final_stop_feedback | OWNER_GATED_DATA |
| 10 | 122 | `chengyinhub-admin/sql/migration_20261218_xmas_sh_area.sql` | ADDED | `dabd465b7d8d49ef00e38f7fc4216b22422ffd8f65829ca681e8da67481c150f` | 20261216_xmas_shanghai_route, 20261217_xmas_sh_ch1_nocoord | OWNER_GATED_DATA |
| 11 | 123 | `chengyinhub-admin/sql/migration_20261218_xmas_areas.sql` | ADDED | `1e7b3663867d88e8f08dd00fbc5fb72c6eac090e698cf4d842f74fad73c40224` | 20261218_xmas_sh_area | OWNER_GATED_DATA |
| 12 | 124 | `chengyinhub-admin/sql/migration_20261218_xmas_station_photo_ai.sql` | ADDED | `42c810e410dc636a4aa949ba37fa15966b1df779d4f0e49557deef69f1d0f304` | — | OWNER_GATED_DATA |
| 13 | 125 | `chengyinhub-admin/sql/migration_20261218_xmas_photo_requirement_short.sql` | ADDED | `51035093d212dece9600fdc930dde51441378074b53377ba0a97340f6aa14350` | 20261218_xmas_station_photo_ai | OWNER_GATED_DATA |
| 14 | 126 | `chengyinhub-admin/sql/migration_20261218_xmas_photo_plain_ai.sql` | ADDED | `de6233a8b5346dfac9b5db64efb19daf55f0d0f1df0bc2bd8f0540a3ec8072eb` | 20261218_xmas_photo_requirement_short | OWNER_GATED_DATA |
| 15 | 127 | `chengyinhub-admin/sql/migration_20261218_xmas_photo_fallback_pass.sql` | ADDED | `fa809afc6319e8f157699733c0c1f1e7d7aa2e5b646cf305fd31343afca1d1f1` | 20261218_xmas_photo_plain_ai | OWNER_GATED_DATA |
| 16 | 128 | `chengyinhub-admin/sql/migration_20261218_xmas_sh_yuyuan.sql` | ADDED | `6730162e3acb3eb519615494d56de89c9791b58e05a0066c363c0873c9973a7b` | 20261218_xmas_carol_replay, 20261218_xmas_next_tree_text, 20261218_xmas_photo_fallback_pass, 20261218_xmas_sh_area | OWNER_GATED_DATA |
| 17 | 129 | `chengyinhub-admin/sql/migration_20261218_xmas_city_ticket.sql` | ADDED | `83f2972f5e670d2a1f92d89fb978dbd7338bf6087b5a3e115fe0717ad1b9e313` | 20261218_xmas_areas, 20261218_xmas_sh_yuyuan | OWNER_GATED_DATA |
| 18 | 130 | `chengyinhub-admin/sql/migration_20261218_xmas_short_subtitle.sql` | ADDED | `10fe5d00a45973242c685d79e023d0672f252aad09e93cd2eef53768e88ace1d` | 20261218_xmas_city_ticket | OWNER_GATED_DATA |
| 19 | 131 | `chengyinhub-admin/sql/migration_20261218_xmas_draw_xhs.sql` | ADDED | `f7e28325485bb3d594a2d891d271bd2fed0a63d19d939dc4cf9e67c0ac2fb32d` | 20261218_xmas_short_subtitle | OWNER_GATED_DATA |
| 20 | 132 | `chengyinhub-admin/sql/migration_20261218_xmas_station_photo_text.sql` | ADDED | `17bb4d609dc1487f31d559b4ca7d15a5a242afe7a63ba297756453bb001c243e` | — | OWNER_GATED_DATA |
| 21 | 133 | `chengyinhub-admin/sql/migration_20261219_apple_token.sql` | ADDED | `d94073a0fdfcd4b3759d3ad7ac99b416196c6665adf216d73fc89e8013373262` | — | PRE_DEPLOY |
| 22 | 134 | `chengyinhub-admin/sql/migration_20261219_club_loop_calendar.sql` | ADDED | `28161c540bb937a4cd0fa7015d9384d689698016ac5df32c6a9f60759a2eb7a1` | — | PRE_DEPLOY |
| 23 | 135 | `chengyinhub-admin/sql/migration_20261219_club_loop_rsvp.sql` | ADDED | `6fca9fa9b092744ea14fa6a7bcc6775513ee16fde34f78f14bed39d900baede4` | 20261012_app_media_asset, 20261012_app_media_asset_namespaces | PRE_DEPLOY |
| 24 | 136 | `chengyinhub-admin/sql/migration_20261219_platform_diagnostics.sql` | ADDED | `ca558fb8c1369c830dd585fa676481abd12860e7ee509d2f99c8ad972f846536` | — | PRE_DEPLOY |
| 25 | 137 | `chengyinhub-admin/sql/migration_20261219_support_tickets.sql` | ADDED | `51680730003a128bae5d06192aaf9322814793af9104f3156917b43f1f3aa1a3` | 20261203_support_ticket | PRE_DEPLOY |
| 26 | 138 | `chengyinhub-admin/sql/migration_20261222_account_media_erasure.sql` | ADDED | `00004430afd2376227010c6e3bc79d214490a7212c880229dc8d68b20c078644` | 20261012_app_media_asset, 20261012_app_media_asset_namespaces | PRE_DEPLOY |
| 27 | 139 | `chengyinhub-admin/sql/migration_20261222_account_media_erasure_job_post_deploy.sql` | ADDED | `f297f71e9ef996e9eac08ce0608b3a330675ec8d0d0205dfd091c92d3b37b627` | 20261222_account_media_erasure | POST_DEPLOY |
| 28 | 140 | `chengyinhub-admin/sql/migration_20261222_analytics_opt_out.sql` | ADDED | `4a57c59e85d2976e43b84a78d3a547fd54967b15fb17c62f0a884d80d714ab8d` | — | PRE_DEPLOY |
| 29 | 141 | `chengyinhub-admin/sql/migration_20261222_apple_pass.sql` | ADDED | `0a59265cb69e7842ba92f9ca91336b08fbb55401705a9449a8af9a8c07786268` | 20261110_platform_pass, 20261113_platform_pass_hardening | PRE_DEPLOY_REQUIRED |
| 30 | 142 | `chengyinhub-admin/sql/migration_20261222_apple_pass_notification_shape.sql` | ADDED | `28079df984da819ee045e178d53b7d11512a380f8ec5b0b516fb539aeda3c0c0` | 20261222_apple_pass | PRE_DEPLOY_REQUIRED |
| 31 | 143 | `chengyinhub-admin/sql/migration_20261222_club_event_timezone.sql` | ADDED | `5f8aa2a4b7168b3d738c2b310453e25c4a4f89f4bb5de8b46df5a3fa9b2f1303` | — | PRE_DEPLOY_REQUIRED |
| 32 | 144 | `chengyinhub-admin/sql/migration_20261222_member_age_band.sql` | ADDED | `4da229c3827bcafbc9ead3d298a259dfa47375ac10cc46ac0bc11aa0eef08db6` | 20261217_member_hero_bg | PRE_DEPLOY_REQUIRED |
| 33 | 145 | `chengyinhub-admin/sql/migration_20261222_member_login_password.sql` | ADDED | `f5b3f0808ff0b3b7f678a2fbda05f1dad47a9f1c708fe2f3100a69bcbb0c189f` | — | PRE_DEPLOY |
| 34 | 146 | `chengyinhub-admin/sql/migration_20261222_play_crew.sql` | ADDED | `0e966c72bfa962dba334c03bb09b8f4a7df3de1e229d85033ee6516e46d8f72a` | 20260820_play_team_core | PRE_DEPLOY_REQUIRED |
| 35 | 147 | `chengyinhub-admin/sql/migration_20261222_play_open_team.sql` | ADDED | `dd7e73a77a95f6c4d5e7fbf9bb9931b1e9f7971c86fe1acbcf086ac11e366b7a` | 20261222_play_crew | PRE_DEPLOY |
| 36 | 148 | `chengyinhub-admin/sql/migration_20261222_play_presence_choice.sql` | ADDED | `343e2d0e01b7fde31c5f0c3260f633f39116d8a189ed17099e7622cabb7d2d43` | — | PRE_DEPLOY |
| 37 | 149 | `chengyinhub-admin/sql/migration_20261222_play_invite.sql` | ADDED | `195729d13345fda1dd5dd05718e940e542e15ae34e332497b39a06fd642dbaef` | 20261222_play_crew, 20261222_play_presence_choice | PRE_DEPLOY |
| 38 | 150 | `chengyinhub-admin/sql/migration_20261222_read_path_indexes.sql` | ADDED | `06e1b941893aacd2aa0fd9f5ae9356eb0ab039f81c8a90f4558add921850071c` | — | PRE_DEPLOY |
| 39 | 151 | `chengyinhub-admin/sql/migration_20261226_club_badge_request_receipt.sql` | ADDED | `1b99e71d561329115eee39ce188e45d07b270f27a06d91d95b7e5ac1bf57a208` | — | PRE_DEPLOY |
| 40 | 152 | `chengyinhub-admin/sql/migration_20261226_registration_timezone.sql` | ADDED | `5a911657f6a0ce0d4aaa9b6ffc04f7dfcb8f3b293dbaa83dfb929100058eaeeb` | — | PRE_DEPLOY_REQUIRED |
| 41 | 204 | `chengyinhub-admin/sql/migration_20261126_club_post_hide_lane.sql` | ADDED | `d793f957b52977ec6581f9c791ad153217c5165223538aadf71285a7c119b53a` | club_post | PRE_DEPLOY_REQUIRED |
| 42 | 221 | `chengyinhub-admin/sql/migration_20261219_usage_records.sql` | ADDED | `08ebb7eef590bf3cb0e0b7ebd49d0bfe58aa51ff6bbc1cf82de8236f51f73759` | compliance_agreement_docs_20260711, compliance_consent_deregister_20260711 | PRE_DEPLOY |
| 43 | 270 | `chengyinhub-admin/sql/migration_20261219_im_dm_gate_group_extras.sql` | ADDED | `30d7a4c593c93b41c5c70b4a70bb12e196588de5c5b78ecf5fc5fbd08d68e2d3` | im | PRE_DEPLOY_REQUIRED |
| 44 | 394 | `chengyinhub-admin/sql/migration_content_i18n_20261209.sql` | ADDED | `ece76fd0ce3e40e17691b074e6affde49bc641b9227800e51a782a2ba3667ffe` | p3_phase_b_player_world_creator | DO_NOT_RUN |
| 45 | 452 | `chengyinhub-admin/sql/migration_content_i18n_preset_tables_20261222.sql` | ADDED | `4f08d34a67423ec113e59a397b36092b5c3c2d1a7f0c9c954a8ceda3215537cc` | p3_phase_b_player_world_creator, preset_route | PRE_DEPLOY_REQUIRED |
| 46 | 486 | `chengyinhub-admin/sql/migration_20261222_k1_club_directory_roster_indexes.sql` | ADDED | `73e5f41fc9fb0056dc8db7cefd6091cce91ffec123eada343de805a78f954b88` | club | PRE_DEPLOY |
| 47 | 492 | `chengyinhub-admin/sql/migration_20261219_club_loop_checkin.sql` | ADDED | `37ffd94bd460f82c55e62bfa01fe6bad2382cc56d0a1a7fd9c72a2c286f84b26` | club_lead, club_role_assignment_20260823, p4_badge_def_engine, p5_identity_card_seed | PRE_DEPLOY |
| 48 | 605 | `chengyinhub-admin/sql/migration_20261210_external_game.sql` | ADDED | `593da9d6ce852ca5eba45e431e2a543265e843952ec55f2eaad6c7f4eb663ad6` | 20261101_author_write_receipt, topic_source_menu_20260722 | PRE_DEPLOY_REQUIRED |
| 49 | 680 | `chengyinhub-admin/sql/migration_20261222_account_link.sql` | ADDED | `e1ba2a8f151f502e1684db77daa983f84d24f583e1ec6378644cc34c6b5db621` | account_deregister_20260711, app_open_id, login_identity, wechat_identity_unique_20261013 | PRE_DEPLOY |
| 50 | 705 | `chengyinhub-admin/sql/migration_20261127_prefab_life_worldclass.sql` | ADDED | `7b179c57b699ed4e72056600df88f636ec857323b45a15dcb332472b9bf3a9b6` | 20261101_prefab_life_template_copy, 20261101_prefab_life_template_state_keys, seed_prefab_life_20260918, theme_state_key_20260916, topic_journey_rules_20260916, topic_journey_story_20260916, x10_chapter_audio_20260905 | OWNER_GATED_DATA |
| 51 | 708 | `chengyinhub-admin/sql/migration_xmas_tree_line_20261214.sql` | ADDED | `8c42aa9a824ea8a38462bb50f8689839ab783cd66f2ec9939655f51d117cfb3c` | — | PRE_DEPLOY |
| 52 | 721 | `chengyinhub-admin/sql/migration_20261201_whole_yuan_prices.sql` | ADDED | `c3a67f124ce4357d22a78f24afe90889f7c58d0493c561ad7c3bd7aee08ac006` | 20261124b_seat_products_open_ended | OWNER_GATED_DATA |

### 2.1 变更、可否重跑、锁与体量

| step | migrationId | 变更 | 可否重跑 | 锁与体量风险 |
|---|---|---|---|---|
| 1 | `20261202_promo_code` | New table cms_promo_code (one-time fixed-price codes) and the admin menu 'business:promoCode:*' (1 page + 3 buttons). | Yes. CREATE TABLE IF NOT EXISTS; menu rows only when the page row is missing (if the page exists but buttons are missing, the file cannot add them: the check says CONFLICT). | None: new table and 4 small sys_menu inserts. |
| 2 | `20261203_support_ticket` | New table cms_support_ticket (website help / complaint tickets). | Yes. CREATE TABLE IF NOT EXISTS. | None: new table. |
| 3 | `20261213_newcomer_promo_code` | cms_promo_code gets column assigned_member_id (code reserved for one member) and a unique key on it. | Yes. information_schema guards before each ALTER; read-back asserts column and unique key. | None: the table is new in this release and small. |
| 4 | `20261216_xmas_shanghai_route` | Shanghai Christmas Carol (9920001): new walking route text, start address, 1.1 km and new coordinates on its 4 stops. | NO. Absolute overwrite of live text; after the later Shanghai steps ran, running it again puts the old route text and coordinates back. Run once, in order, only when the check says NEEDED/PARTIAL.  | None: 1 topic row and 4 stop rows by primary key. |
| 5 | `20261217_member_hero_bg` | ums_member gets nullable column hero_bg (profile background picture address). | Yes. information_schema guard; skipped when the column exists. | Low if INSTANT applies (nullable ADD COLUMN ... AFTER case_pics on 8.0.29+). No ALGORITHM is named: if INSTANT is not possible MySQL rebuilds ums_member online instead (time grows with table size, see check [c]). Needs a short exclusive metadata lock: no long transaction may hold ums_member. |
| 6 | `20261217_xmas_sh_ch1_nocoord` | Shanghai Christmas Carol first stop (9920021): remove the start coordinates so the game starts without a location check. | NO. Asserts the 12-16 coordinates are there and that it changed at least one row; a second run stops at its first check (no change). Header says it was run on production on 12-17: unknown, check. Run once, in order, only when the check says NEEDED/PARTIAL.  | None: 1 row. |
| 7 | `20261218_xmas_carol_replay` | 16 Christmas Carol topics: set replayEnabled = true in the published and draft runtime config, so 'play again' starts a new run. | Yes: JSON_SET of the same value; a rerun only refreshes cms_topic.update_time. | None: 16 rows by primary key. |
| 8 | `20261218_xmas_final_stop_feedback` | 16 final-stop photo templates: the line after the last photo no longer says 'go to the next stop'. | Yes: exact match on the three old lines; a rerun changes nothing. | None: 16 rows by primary key. |
| 9 | `20261218_xmas_next_tree_text` | Other Christmas photo stops: 'next stop' becomes 'next tree' in the line shown after a photo. | Yes: exact match on the two old lines; a rerun changes nothing. Must run after 20261218_xmas_final_stop_feedback (declared). | None: UPDATE … JOIN over the Christmas stops (tens of rows). |
| 10 | `20261218_xmas_sh_area` | Shanghai Christmas Carol becomes an area ('Nanjing West Road · Jing'an Temple'): stops lose coordinates and get tree names; topic text and 0 km. | NO for a live database: absolute overwrite; after 20261218_xmas_city_ticket ran, a rerun puts the old Shanghai subtitle and description back. Run once, in order, only when the check says NEEDED/PARTIAL.  | None: 1 topic and 4 stops by primary key. |
| 11 | `20261218_xmas_areas` | The other 15 Christmas Carol routes become areas: 67 stops lose coordinates and get tree names; topic subtitle/description/meeting place and 0 km. | NO for a live database: absolute overwrite; after 20261218_xmas_city_ticket / _draw_xhs ran, a rerun removes the lottery line from 15 topics. Run once, in order, only when the check says NEEDED/PARTIAL.  | None: 15 topics and 67 stops by primary key; asserts exactly 67 stops first. |
| 12 | `20261218_xmas_station_photo_ai` | 55 Christmas photo templates: photo check switches from 'record any photo' to an AI check that must see a Christmas tree (5 tries). | Yes: only rows still in mode RECORD; a rerun changes nothing. | None: 55 rows via UPDATE … JOIN. |
| 13 | `20261218_xmas_photo_requirement_short` | The same 55 templates: shorten the photo requirement to 47 characters (the 67-character one broke new runs: limit is 60). | Yes: exact match on the long text; a rerun changes nothing. | Low: the WHERE has no topic filter, so it reads every cms_member_template row (JSON extract per row); size in check [c]. |
| 14 | `20261218_xmas_photo_plain_ai` | The same 55 templates: remove photoCheck.mode = CARD so they use the plain AI photo check (the card mode opened the wrong camera on Android). | Yes: only CARD rows with the 47-character text; a rerun changes nothing. | Low: reads every cms_member_template row (no topic filter). |
| 15 | `20261218_xmas_photo_fallback_pass` | The same 55 templates: after 5 failed AI tries the player may go on (fallback pass) instead of being stuck. | Yes: only rows with fallback retake and the 47-character text; a rerun changes nothing. | Low: reads every cms_member_template row (no topic filter). |
| 16 | `20261218_xmas_sh_yuyuan` | Copies Shanghai 9920001 (topic, 6 chapters, 4 stops, 4 templates, content-owner row) into a second Shanghai area 9921601 'Yuyuan Road'. | NO: asserts 9921601 does not exist; a second run stops at its first check (no change). It copies 9920001 as it is at that moment, so it must run after 20261218_xmas_sh_area and before 20261218_xmas_city_ticket (declared). Uses session TEMPORARY tables yy_*: run it in a fresh session. Run once, in order, only when the check says NEEDED/PARTIAL.  | None: about 16 inserted rows; INSERT … SELECT * relies on the temporary copy having the same columns (true in one session). |
| 17 | `20261218_xmas_city_ticket` | One ticket per city: the 4 multi-area cities get an all-areas description; all 17 Christmas topics get the lottery line. | NO for a live database: absolute overwrite of 4 descriptions; after 20261218_xmas_draw_xhs ran, a rerun puts the older lottery wording back and then 20261218_xmas_draw_xhs refuses to run. Run once, in order, only when the check says NEEDED/PARTIAL.  | None: 17 rows by primary key. |
| 18 | `20261218_xmas_short_subtitle` | Shorter subtitles for the 4 multi-area cities (the long one was cut off on Android). | NO: asserts the 4 topics are still marked by 20261218_xmas_city_ticket; once 20261218_xmas_draw_xhs ran, a rerun stops at its first check (no change). Run once, in order, only when the check says NEEDED/PARTIAL.  | None: 4 rows. |
| 19 | `20261218_xmas_draw_xhs` | Lottery line on all 17 Christmas topics: 'send a screenshot to 城瘾 on Xiaohongshu, drawn on 3 Jan'; 6 single-area subtitles lose 'find N trees'. | NO: asserts all 17 still carry the previous lottery line; a second run stops at its first check (no change). Run once, in order, only when the check says NEEDED/PARTIAL.  | None: 17 + 6 rows. |
| 20 | `20261218_xmas_station_photo_text` | Christmas photo stops: rule text and photo hint now say the AI must recognise a tree (no 'you may skip'). | Yes: exact match on the old texts; a rerun changes nothing. | None: tens of rows via UPDATE … JOIN. |
| 21 | `20261219_apple_token` | New table ums_member_apple_token (encrypted Apple refresh token and revoke progress) and config apple.login.nonce.mode = shadow. | Yes. CREATE TABLE IF NOT EXISTS; config row only when missing (keeps a changed value). | None. |
| 22 | `20261219_club_loop_calendar` | New table club_calendar_feed (revocable calendar subscription per member). | Yes. CREATE TABLE IF NOT EXISTS. | None. |
| 23 | `20261219_club_loop_rsvp` | New tables club_event_rsvp, club_event_share_link, club_event_photo (event replies, share links, photo wall). | Yes. CREATE TABLE IF NOT EXISTS. | None. |
| 24 | `20261219_platform_diagnostics` | New table app_diagnostic_report (iOS crash/hang reports) and switch feature.flag.appDiagnostics = false. | Yes. CREATE TABLE IF NOT EXISTS; switch only when missing. | None. |
| 25 | `20261219_support_tickets` | Switch feature.flag.supportTickets = false (members reading their own tickets in the app). | Yes: inserted only when missing. | None. |
| 26 | `20261222_account_media_erasure` | New table account_media_erasure (queue of photo files to delete after account deletion / deleted posts) and switch account.media.erasure.enabled = false. | Yes. CREATE TABLE IF NOT EXISTS; switch only when missing (keeps a changed value). | None. |
| 27 | `20261222_account_media_erasure_job_post_deploy` | sys_job row accountMediaErasureTask.run(), hourly (cron 47 23 * * * ?), enabled; it only counts while account.media.erasure.enabled is false. | Yes: inserted only when missing; keeps a changed cron/status. | None. |
| 28 | `20261222_analytics_opt_out` | New table member_analytics_preference (a member's own 'usage data' on/off choice; no row = the default of the login channel). | Yes. CREATE TABLE IF NOT EXISTS; read-back checks 3 columns. | None: new table. |
| 29 | `20261222_apple_pass` | Apple in-app purchase for passes: 3 new tables (account code, transaction, notification), 7 new platform_pass_order columns, a unique key, and the two CHECK constraints rewritten to allow channel APPLE with price_fen 0. | Yes: every step guarded by information_schema; constraints only rewritten when they do not mention APPLE. | MEDIUM on platform_pass_order: DROP CHECK + ADD CHECK is a table COPY that blocks writes to platform_pass_order while it runs and validates every row; ADD COLUMN is INSTANT, ADD UNIQUE KEY is online. Check the table size in [c] first; run at a quiet time. |
| 30 | `20261222_apple_pass_notification_shape` | If an older-shape platform_pass_apple_notification exists (no outcome column), rename it to platform_pass_apple_notification_r6a (rows kept) and create the new shape. | Yes: renames only when the outcome column is missing; otherwise no change. Its read-back requires exactly the 6 new columns. | None: RENAME + CREATE on a small table. |
| 31 | `20261222_club_event_timezone` | cms_activity gets the nullable column timezone VARCHAR(64) (the event's own local time zone name). No existing row is changed. | Yes: information_schema guard, the ALTER runs only when the column is missing. | Low if INSTANT applies (nullable column at the end); otherwise an online rebuild of cms_activity. Needs a short exclusive metadata lock: run at a quiet time with a short lock_wait_timeout. |
| 32 | `20261222_member_age_band` | ums_member gets nullable columns age_band and adult_from (age group and the day the member turns 18; no full birth date). | Yes: information_schema guards. Uses AFTER hero_bg, so 20261217_member_hero_bg must run first (declared). | Low if INSTANT applies (same as hero_bg); otherwise an online rebuild of ums_member. Needs a short exclusive metadata lock. |
| 33 | `20261222_member_login_password` | New table member_login_password (member-chosen password hash for phone + password sign-in). | Yes. CREATE TABLE IF NOT EXISTS. | None. |
| 34 | `20261222_play_crew` | New table play_crew (free private teams of up to 4 for 'play together') and the switch row feature.flag.playTogether = 'false' (only if the row is missing). | Yes. CREATE TABLE IF NOT EXISTS; the switch row only when missing (play_presence_choice inserts the same row the same way). Ends with a structure read-back. | None: new table and one sys_config row. |
| 35 | `20261222_play_open_team` | New table play_crew_open (which game a free team belongs to, and whether it is listed as open). | Yes. CREATE TABLE IF NOT EXISTS, then a structure read-back. | None: new table. |
| 36 | `20261222_play_presence_choice` | New table play_presence_choice (per player and game: may others see that I am playing; no places stored) and the same switch row feature.flag.playTogether = 'false' if missing. | Yes. CREATE TABLE IF NOT EXISTS; the switch row only when missing, an existing value is never changed. | None: new table and at most one sys_config row. |
| 37 | `20261222_play_invite` | New table play_invite (play-together invitations, valid 10 minutes, old rows removed after 48 hours by the writing code). | Yes. CREATE TABLE IF NOT EXISTS, then a structure read-back. | None: new table. |
| 38 | `20261222_read_path_indexes` | 11 plain secondary indexes for frequent reads (member phone, comments, scans, coupons, likes, order number, ...). | Yes: each index only when its name is missing; read-back checks the exact shape. | MEDIUM on large tables (ums_member, ums_comment, cms_registration*, oms_order, sms_coupon_history): online build ALGORITHM=INPLACE, LOCK=NONE, but each needs a short exclusive metadata lock at start and end and reads the whole table; behind a long transaction it waits and new queries queue behind it. Set a short lock_wait_timeout, run at a quiet time. |
| 39 | `20261226_club_badge_request_receipt` | New table club_badge_request_receipt (request number, source digest and result of a club badge create or grant, so the App can read the original result after a lost answer). No backfill. | Yes. CREATE TABLE IF NOT EXISTS. If a table of the same name with another shape exists, the file skips it silently: the check says CONFLICT. | None: new table. |
| 40 | `20261226_registration_timezone` | cms_registration gets the nullable column timezone VARCHAR(64) (local time zone copied once when the order is made). No existing row is changed, no default. | Yes: information_schema guard, the ALTER runs only when the column is missing. | Low if INSTANT applies; otherwise an online rebuild of cms_registration (an order table: size in part [c]). Needs a short exclusive metadata lock: quiet time, short lock_wait_timeout. |
| 41 | `20261126_club_post_hide_lane` | club_post 加列 hide_lane VARCHAR(16) NULL（AUTHOR 作者/内容安全删除，REPORT 举报下架；举报无效只恢复 REPORT 行）；不回填存量行。生产已存在该列，预期为空操作 | information_schema 守卫：列不存在才 ALTER，否则 SELECT 1；文件末尾 scalar-true 回读列存在。生产预检预期 APPLIED，执行即空操作；重跑零变更 | 低：MySQL 8.0.45 上可空列 ADD COLUMN … AFTER 走 INSTANT（8.0.29+），只改数据字典；生产列已存在时只跑 information_schema 查询 |
| 42 | `20261219_usage_records` | Switch feature.flag.usageRecords = false (iOS settings screen 'consent records', read-only). | Yes: inserted only when missing. | None. |
| 43 | `20261219_im_dm_gate_group_extras` | New tables im_dm_request, im_message_revision, im_message_pin, im_group_setting (message requests; group edit, recall, pin and slow mode) and the read index idx_im_message_conv_sender on im_message. It does not create the switch row feature.flag.imMessageRequests (no row = off). | Yes for a clean state: CREATE TABLE IF NOT EXISTS and an information_schema guard for the index. A same-named table with an older shape is skipped silently: check b11 and this line say CONFLICT; then do not run it. | Medium: the index is built on im_message (online, but it reads the whole table; size in part [c]). Quiet time, short lock_wait_timeout. |
| 44 | `content_i18n_20261209` | DO NOT RUN. Meant to add an i18n JSON column to 8 tables, but 3 names are wrong (cms_preset_route, cms_preset_route_node, cms_preset_theme_style do not exist; the real tables are preset_*). Replaced by content_i18n_preset_tables_20261222. | NO: first run stops at the 6th ALTER with 1146 after adding 5 columns; a second run stops at the 1st ALTER with 1060 and changes nothing. If it was already applied (partly), nothing needs undoing: content_i18n_preset_tables_20261222 adds the missing columns. Never create cms_preset_* tables to make it pass. | n/a (not run). |
| 45 | `content_i18n_preset_tables_20261222` | Adds nullable JSON column i18n to the 8 real content tables (cms_topic, cms_topic_chapter, cms_topic_node, cms_member_template, growth_badge, preset_route, preset_route_node, preset_theme_style), only where missing. | Yes, from every starting state (never ran / 20261209 stopped half-way / 5 columns present). | Low: ALGORITHM=INSTANT is named; if INSTANT is impossible the ALTER fails instead of rebuilding (then a person decides). |
| 46 | `20261222_k1_club_directory_roster_indexes` | 2 indexes: club(del_flag, status, create_time) and club_member(club_id, status, del_flag, join_time). | NO: its first check requires both indexes to be absent, so a second run stops there (no change); with one index present it can never finish (check says CONFLICT). Run once, in order, only when the check says NEEDED/PARTIAL.  | Low: online ADD KEY (default INPLACE) on club and club_member; short metadata locks. |
| 47 | `20261219_club_loop_checkin` | Club meetup check-in: 4 nullable columns (club_lead_checkin.method/distance_m, club_lead_state.checkin_code_hash/expires_at), 5 secondary indexes (incl. 2 on cms_activity) and 7 medal rows (CLUB_INPERSON_* ×4, CLUB_LEADER_* ×3) inserted switched off (status '1'). | Yes: every DDL guarded; medal rows only when missing. | Low–medium: ADD COLUMN may be INSTANT; the 4 indexes on club_lead_state / club_role_assignment / cms_activity are online (INPLACE, LOCK=NONE) but read the whole table; cms_activity can be large. |
| 48 | `20261210_external_game` | 3 new tables for external mini-games (submission, package, report) and one admin button business:externalGame:review granted to no role. | Mostly: tables IF NOT EXISTS, button only when missing. Its read-back requires that NO role has the button: once someone grants it, a rerun stops at that check (no change). | None (new tables; 1 menu row). Large packages need max_allowed_packet ≥ 16 MB (header). |
| 49 | `20261222_account_link` | New table account_link_audit (merged accounts, types only) and a plain index ums_member.idx_ums_member_phone (also added earlier by 20261222_read_path_indexes; whichever runs first creates it). | Yes: table IF NOT EXISTS; index only when missing. | Medium only if the phone index is still missing (online build on ums_member); normally already made by 20261222_read_path_indexes in the same release. |
| 50 | `20261127_prefab_life_worldclass` | 官方主题《预制人生》（id 990059 或 seed_prefab_life_20260918 种子主题）升级为完整觉醒版：主题文案/journey_rules_json/journey_story_json、5 个节点、5 个模板、4 个章节按 sort_id 整列覆写；幂等补注册 5 个 theme_state_key。纯 DML，无 DDL | 静态幂等：UPDATE 写绝对值（按 id=990059 或种子主题 + sort_id 定位），theme_state_key 用 INSERT…WHERE NOT EXISTS；文件末尾 scalar-true 全量回读。文件不是 requires=transaction：目标主题不是恰好 5 节点 / 4 章节时断言判假而前面的 UPDATE 已提交，预检据此判 BLOCKED_PREREQ，禁止执行。重跑只刷新 update_time | 低：按主键/topic_id 改 1 个主题、5 个节点、5 个模板、4 个章节，另插至多 5 行 theme_state_key；瞬时完成 |
| 51 | `xmas_tree_line_20261214` | New table xmas_tree_line (one line left 'under each tree' for the next stranger, with review status). | Yes. CREATE TABLE IF NOT EXISTS. | None. |
| 52 | `20261201_whole_yuan_prices` | 整元票价（owner 11-30）：范围内官方自玩主题（id 9913000–9914999、9915101，未删除、self_play=1）单人价 29.90 → 29.00；其单主题 SEAT2/SEAT4 多人票按 SeatTicketPricing 整元规则重算（¥29 → 49.00 / 89.00），只改价格确实变化的行，revision + 1。不删行、不改上架状态 | 静态幂等：只改 self_play_price = 29.90 的行与 cash_price 不等于新价的行；重跑零变化。文件头 scalar-true 前置断言表/列存在，末尾三条回读断言（无小数在售多人票、无 29.90、无高于原价的多人票） | 低：cms_topic 按主键范围改少量行；marketing_product 按商品编码改少量行（UPDATE JOIN 派生表，行锁只覆盖被写行） |

### 2.2 旧代码 / 新代码与顺序证据

| step | migrationId | 旧代码（fa8a9d00）在执行后 | 新代码在执行前 |
|---|---|---|---|
| 1 | `20261202_promo_code` | Not affected: fa8a9d00 never reads cms_promo_code. | NEEDED BEFORE the new code: every unpaid cancel and every expired-order close (orderCloseTask) runs restoreNewcomerPromo → CmsPromoCodeMapper.restoreUsedByRegistration with no switch; without the table those closes roll back. |
| 2 | `20261203_support_ticket` | Not affected. | NEEDED BEFORE the new code: POST /api/support/ticket inserts with no switch (anonymous allowed); account deletion tolerates the missing table. |
| 3 | `20261213_newcomer_promo_code` | Not affected. | NEEDED BEFORE the new code: CmsPromoCodeMapper selects and filters assigned_member_id on the same always-on close path. |
| 4 | `20261216_xmas_shanghai_route` | Not affected (data only). | Not needed by the code (content only). |
| 5 | `20261217_member_hero_bg` | Not affected: old member selects and inserts list their columns; the column is nullable. | NEEDED BEFORE the new code: POST /api/member/info reads it (selectHeroBgById); account deletion and content-safety callbacks write hero_bg = null. |
| 6 | `20261217_xmas_sh_ch1_nocoord` | Not affected. | Not needed by the code. |
| 7 | `20261218_xmas_carol_replay` | Not affected. | The new 'play again' button only works for topics with this key; no SQL error without it. |
| 8 | `20261218_xmas_final_stop_feedback` | Not affected. | Not needed by the code. |
| 9 | `20261218_xmas_next_tree_text` | Not affected. | Not needed by the code. |
| 10 | `20261218_xmas_sh_area` | Not affected. | Not needed by the code. |
| 11 | `20261218_xmas_areas` | Not affected. | Not needed by the code. |
| 12 | `20261218_xmas_station_photo_ai` | Not affected. | Not needed by the code (content). |
| 13 | `20261218_xmas_photo_requirement_short` | Not affected. | Not needed by the code. |
| 14 | `20261218_xmas_photo_plain_ai` | Not affected. | Not needed by the code. |
| 15 | `20261218_xmas_photo_fallback_pass` | Not affected. | Not needed by the code. |
| 16 | `20261218_xmas_sh_yuyuan` | Not affected (old code shows the new topic like any other). | Not needed by the code. |
| 17 | `20261218_xmas_city_ticket` | Not affected. | Not needed by the code. |
| 18 | `20261218_xmas_short_subtitle` | Not affected. | Not needed by the code. |
| 19 | `20261218_xmas_draw_xhs` | Not affected. | Not needed by the code. |
| 20 | `20261218_xmas_station_photo_text` | Not affected. | Not needed by the code. |
| 21 | `20261219_apple_token` | Not affected: old code reads neither. | Tolerated: token capture and the daily revoke catch the missing table; missing config means shadow. |
| 22 | `20261219_club_loop_calendar` | Not affected. | Behind feature.flag.clubCalendarFeed (no row = off). |
| 23 | `20261219_club_loop_rsvp` | Not affected. | Behind feature.flag.clubRsvp / feature.flag.clubGuestReply; account deletion and retention check the tables first. |
| 24 | `20261219_platform_diagnostics` | Not affected. | Intake is behind the switch, but dataRetentionCleanupTask deletes from this table unconditionally: without it that step fails and the job run is logged as failed with an alarm. Run before the code. |
| 25 | `20261219_support_tickets` | Not affected. | Missing row = off. |
| 26 | `20261222_account_media_erasure` | Not affected. | Tolerated (checks information_schema) but then nothing is queued and file addresses of accounts deleted meanwhile are lost: run before the code. |
| 27 | `20261222_account_media_erasure_job_post_deploy` | BREAKS the old code: fa8a9d00 has no accountMediaErasureTask bean. The scheduler checks every sys_job row at start and every 2 seconds on the leader: an old jar would not start, or would stop ALL timed jobs. Before any code rollback: DELETE FROM sys_job WHERE invoke_target = 'accountMediaErasureTask.run()'. | Run only AFTER the new code is up and healthy (bean exists in the new build; check b1). |
| 28 | `20261222_analytics_opt_out` | Not affected: fa8a9d00 never reads it. | Member reads and writes tolerate a missing table (AnalyticsPreferenceServiceImpl catches the error), and account deletion checks the table first. But recommendationScoreDailyTask (RecommendationScoreDailyMapper.selectActiveInterestProfiles) joins it with no check: if that job is on, its runs fail without the table. Run before the code. The app version that shows the new privacy text must only go out after this code (#469) is live. The mini-program default (privacy.analytics.default-enabled-mini = true) stays as it is. |
| 29 | `20261222_apple_pass` | Not affected: old inserts list columns and only use JSAPI/XPAY with price_fen > 0; the new CHECK accepts those rows (is_test defaults to 0). | NEEDED BEFORE the new code: every pass order select (orderColumns) lists the 7 new columns, including GET /api/platform-pass/orders with all pass switches off; daily account deletion deletes from platform_pass_apple_account. |
| 30 | `20261222_apple_pass_notification_shape` | Not affected. | NEEDED BEFORE the new code: Apple notifications cannot be stored without the new shape; run directly after 20261222_apple_pass. |
| 31 | `20261222_club_event_timezone` | Not affected: fa8a9d00 names its columns and never reads or writes timezone. | NEEDED BEFORE the new code: the club month calendar (/api/club/calendar/sessions, no switch) selects a.timezone directly (ClubCalendarMapper.selectClubSessionsInRange). Other reads go through ClubEventTimezoneResolver, which treats a missing column as 'no time zone'. Writes only happen with feature.flag.clubEventTimezone on. |
| 32 | `20261222_member_age_band` | Not affected. | NEEDED BEFORE the new code: AgeGateAspect reads both columns on every @AgeGated call (registration create/pay, pass orders, IM start) whatever the age switch says. |
| 33 | `20261222_member_login_password` | Not affected. | Behind chengyin.password-sign-in.enabled (default off); account deletion tolerates the missing table. |
| 34 | `20261222_play_crew` | Not affected: fa8a9d00 never reads play_crew or feature.flag.playTogether. | NEEDED BEFORE the new code: GET /api/play/crew/status and leaving a team work with the switch off on purpose (PlayCrewService.status → PlayCrewMapper.currentTeam joins play_crew), and the chat permission check for owner_type 91 teams reads it. Creating and joining stay behind feature.flag.playTogether (off). Account deletion checks that the table exists first. |
| 35 | `20261222_play_open_team` | Not affected. | Behind feature.flag.playTogether (off). Account deletion skips it when the table is missing. |
| 36 | `20261222_play_presence_choice` | Not affected. | Behind feature.flag.playTogether (off: /api/play/presence answers 404). Account deletion skips it when the table is missing. |
| 37 | `20261222_play_invite` | Not affected. | Behind feature.flag.playTogether (off). Account deletion and account linking check that the table exists first. |
| 38 | `20261222_read_path_indexes` | Not affected. | Not needed to start (no index hints); only faster reads. |
| 39 | `20261226_club_badge_request_receipt` | Not affected. | Used only when a client sends a request number with a badge create or grant (the new iPhone app); requests without one take the old path. Run it before the new code, so the new app never meets a server without the table. Account deletion skips it when missing. |
| 40 | `20261226_registration_timezone` | Not affected: fa8a9d00 names its columns and never reads or writes timezone. | NEEDED BEFORE the new code: 'my orders' list and order detail call CmsRegistrationServiceImpl.attachTimezones → CmsRegistrationMapper.selectRegistrationTimezones on every request, with no switch and no fallback; a new order for a route with a published time zone also inserts the column. |
| 41 | `20261126_club_post_hide_lane` | Not affected: old insert lists columns. Posts hidden by the old code keep hide_lane NULL, so the new 'restore after a rejected report' will not match them. | NEEDED BEFORE the new code: deleteClubPostById (author delete, content safety, audit) writes hide_lane with no switch. |
| 42 | `20261219_usage_records` | Not affected. | Missing row = off (ConsentRecordServiceImpl.usageRecordsEnabled: null → false). |
| 43 | `20261219_im_dm_gate_group_extras` | Not affected: fa8a9d00 never reads the new tables; the index changes no result. | NEEDED BEFORE the new code: /api/im/messages with after_change_id (sent by the new mini-program once the answer carries dmRequest, which the new server always sends) reads im_message_revision in ImServiceImpl.putChanges with no switch. Requests, edit, recall, pin and slow mode stay behind feature.flag.imMessageRequests and feature.flag.imGroupExtras (both off). |
| 44 | `content_i18n_20261209` | n/a. | n/a: the new code reads the real preset_* tables (fixed in #482). |
| 45 | `content_i18n_preset_tables_20261222` | Not affected: the one old SELECT * on cms_topic maps through a result map that ignores unknown columns. | NEEDED BEFORE the new code: CmsTopicMapper.selectLatinSearchIndexRows reads cms_topic.i18n for any topic list search with a Latin keyword, without a language gate; English content reads tolerate a missing column. |
| 46 | `20261222_k1_club_directory_roster_indexes` | Not affected. | Not needed to start; only faster reads. |
| 47 | `20261219_club_loop_checkin` | Not affected: old statements list columns; medal rows are off, and old code lists only status '0'. | Behind feature.flag.clubMeetupCheckin; account deletion checks distance_m first. |
| 48 | `20261210_external_game` | Not affected. | NEEDED BEFORE the new code: /api/external-game/* has no switch and fails without the tables. |
| 49 | `20261222_account_link` | Not affected. | Behind chengyin.account-link.enabled (stays off); account deletion checks the table first. |
| 50 | `20261127_prefab_life_worldclass` | Not affected (content only). | Not needed by the code. |
| 51 | `xmas_tree_line_20261214` | Not affected. | Only account deletion deletes from it, and it checks the table first. |
| 52 | `20261201_whole_yuan_prices` | Not affected. | Not needed by the code (SeatTicketPricing already uses whole yuan). |

### 2.3 需要人确认的数据（价格 / 主题 / 圣诞路线）

| step | migrationId | 人要确认什么 | 圣诞后（12-25 之后）再跑会怎样 |
|---|---|---|---|
| 4 | `20261216_xmas_shanghai_route` | Shanghai route text and coordinates. This is the first step of a chain (16 → 17 → sh_area → yuyuan → city_ticket → short_subtitle → draw_xhs); headers say parts were run by hand on production on 12-17/12-18: unknown, check. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 6 | `20261217_xmas_sh_ch1_nocoord` | Part of the Shanghai chain; confirm together with 20261216. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 7 | `20261218_xmas_carol_replay` | Whether Christmas runs may be replayed. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 8 | `20261218_xmas_final_stop_feedback` | Final-stop wording. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 9 | `20261218_xmas_next_tree_text` | Stop wording. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 10 | `20261218_xmas_sh_area` | Shanghai area wording. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 11 | `20261218_xmas_areas` | Area wording for 15 cities. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 12 | `20261218_xmas_station_photo_ai` | AI photo check for Christmas stops (first of 4 photo steps; the next 3 fix length, mode and fallback). | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 13 | `20261218_xmas_photo_requirement_short` | Wording of the photo requirement. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 14 | `20261218_xmas_photo_plain_ai` | Photo check mode. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 15 | `20261218_xmas_photo_fallback_pass` | Fallback rule. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 16 | `20261218_xmas_sh_yuyuan` | A second Shanghai area for sale. | Adds a new Christmas topic; after 25 Dec it adds a December-only product, so the person must decide whether to skip it. |
| 17 | `20261218_xmas_city_ticket` | Lottery wording and the 'one ticket per city' text. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 18 | `20261218_xmas_short_subtitle` | Subtitles. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 19 | `20261218_xmas_draw_xhs` | Lottery rules and date (3 Jan). | The line promises a draw on 3 Jan; after 3 Jan it is wrong. After 25 Dec the person must decide whether it still makes sense. |
| 20 | `20261218_xmas_station_photo_text` | Stop wording. | Only changes what new players see on the Christmas Carol pages; nothing else. After 25 Dec the event is over (the lottery is drawn on 3 Jan), so the person may decide to skip it; running it late is harmless but shows December wording until the topics are taken off sale. |
| 47 | `20261219_club_loop_checkin` | Turning the feature on later also needs the 7 medal rows set to status '0' (not part of this release). | — |
| 50 | `20261127_prefab_life_worldclass` | The new official story text of 990059 (from the 12-01 package). | Not Christmas-related. |
| 52 | `20261201_whole_yuan_prices` | PRICES: in-scope self-play topics 29.90 → 29.00 and their 2/4-seat tickets recalculated (from the 12-01 package). | Not date-bound; runs the same any day. |

### 2.4 回退

| step | migrationId | 回退 |
|---|---|---|
| 1 | `20261202_promo_code` | Can be undone without losing data only while no code was issued: DROP TABLE cms_promo_code and delete the 4 menu rows. After codes exist, keep it. |
| 2 | `20261203_support_ticket` | Without data loss only while it is empty: DROP TABLE cms_support_ticket. After tickets arrive, keep it (it holds contact data; deletion follows the retention rules). |
| 3 | `20261213_newcomer_promo_code` | File says: keep column and key, never DROP. Undo is not needed for a code rollback (old code ignores it). |
| 4 | `20261216_xmas_shanghai_route` | Not undoable by a script: the old text is only in backups or the seed history. Later steps overwrite it anyway. |
| 5 | `20261217_member_hero_bg` | Only after the code is rolled back: ALTER TABLE ums_member DROP COLUMN hero_bg loses the pictures members chose. Prefer to keep it. |
| 6 | `20261217_xmas_sh_ch1_nocoord` | Header gives the reverse values (longitude 121.450320, latitude 31.223860 on node 9920021); the later area step clears them again. |
| 7 | `20261218_xmas_carol_replay` | JSON_REMOVE of '$.replayEnabled' on the same 16 rows (no data loss; runs already started keep their snapshot). |
| 8 | `20261218_xmas_final_stop_feedback` | Reverse UPDATE with the old line is possible (old texts are in the file); no data loss. |
| 9 | `20261218_xmas_next_tree_text` | Reverse UPDATE with the old line; no data loss. |
| 10 | `20261218_xmas_sh_area` | Header gives the old coordinates; old texts only in backups. |
| 11 | `20261218_xmas_areas` | Old coordinates and names are in sql/draft_20261207_xmas_tree_hunt_31_topics.sql history; no script. |
| 12 | `20261218_xmas_station_photo_ai` | No clean reverse: it removes outcomeRules / recordSkip keys. Restore from backup if needed. |
| 13 | `20261218_xmas_photo_requirement_short` | Reverse UPDATE possible; but the long text breaks new runs, so do not. |
| 14 | `20261218_xmas_photo_plain_ai` | Reverse JSON_SET possible; not advised. |
| 15 | `20261218_xmas_photo_fallback_pass` | Reverse JSON_SET possible; it would make players stuck again. |
| 16 | `20261218_xmas_sh_yuyuan` | Delete the copied rows (cms_topic 9921601, its chapters/stops, templates 9921641–9921644, product_role 9921691) only if nobody bought or played it; otherwise take it off sale instead. |
| 17 | `20261218_xmas_city_ticket` | Old texts only in backups. |
| 18 | `20261218_xmas_short_subtitle` | Old subtitles are in the file of 20261218_xmas_city_ticket. |
| 19 | `20261218_xmas_draw_xhs` | REPLACE back to the previous sentence is possible; no data loss. |
| 20 | `20261218_xmas_station_photo_text` | Reverse UPDATE with the old texts (in the file); no data loss. |
| 21 | `20261219_apple_token` | Only when every row is REVOKED/FAILED: DROP TABLE ums_member_apple_token (pending revokes are lost otherwise); nonce: set the value to off. |
| 22 | `20261219_club_loop_calendar` | DROP TABLE club_calendar_feed after the code is rolled back; subscribed calendars get 404. |
| 23 | `20261219_club_loop_rsvp` | DROP the 3 tables after the code is rolled back; replies and links are lost (media files are not). |
| 24 | `20261219_platform_diagnostics` | DROP TABLE app_diagnostic_report and delete the switch row after the code is rolled back (reports are lost). |
| 25 | `20261219_support_tickets` | DELETE FROM sys_config WHERE config_key = 'feature.flag.supportTickets'. |
| 26 | `20261222_account_media_erasure` | Only with no waiting rows: DROP TABLE account_media_erasure; once dropped, the queued files can no longer be found. |
| 27 | `20261222_account_media_erasure_job_post_deploy` | DELETE FROM sys_job WHERE invoke_target = 'accountMediaErasureTask.run()' (no data loss); required before rolling the code back. |
| 28 | `20261222_analytics_opt_out` | After the code is rolled back: DROP TABLE member_analytics_preference; every member is back to 'on' and the recorded choices are lost. |
| 29 | `20261222_apple_pass` | Code rollback needs no DDL (old code ignores the columns). Dropping columns/tables is allowed only while platform_pass_order has no channel='APPLE' row; after that, never (payment records). |
| 30 | `20261222_apple_pass_notification_shape` | Not needed; the old table stays as platform_pass_apple_notification_r6a. |
| 31 | `20261222_club_event_timezone` | After the code is rolled back: ALTER TABLE cms_activity DROP COLUMN timezone; loses the saved event time zones (none are written while the switch is off). |
| 32 | `20261222_member_age_band` | After the code is rolled back: DROP both columns; loses the stored age groups. |
| 33 | `20261222_member_login_password` | Switch off; keep the table (the owner decides later). |
| 34 | `20261222_play_crew` | With the switch off: DROP TABLE play_crew and delete the switch row (only after play_presence_choice is also dropped). play_team rows with owner_type 91 can stay. |
| 35 | `20261222_play_open_team` | With the switch off and the code rolled back: DROP TABLE play_crew_open (teams stay; they only leave the open list). |
| 36 | `20261222_play_presence_choice` | After the code is rolled back: DROP TABLE play_presence_choice (loses the players' answers). Keep the switch row while play_crew exists. |
| 37 | `20261222_play_invite` | With the switch off and the code rolled back: DROP TABLE play_invite (teams and chats are elsewhere). |
| 38 | `20261222_read_path_indexes` | ALTER TABLE <table> DROP INDEX <index>, ALGORITHM=INPLACE, LOCK=NONE for each; no data loss. |
| 39 | `20261226_club_badge_request_receipt` | After the code is rolled back: DROP TABLE club_badge_request_receipt (badges themselves stay; only the replay of old request numbers is lost). |
| 40 | `20261226_registration_timezone` | After the code is rolled back: ALTER TABLE cms_registration DROP COLUMN timezone; loses the copied time zones of orders made since (times stay correct, only the local-time labels go). |
| 41 | `20261126_club_post_hide_lane` | Keep it (the 12-01 package said the column already exists on production: unknown, check). |
| 42 | `20261219_usage_records` | DELETE FROM sys_config WHERE config_key = 'feature.flag.usageRecords'. |
| 43 | `20261219_im_dm_gate_group_extras` | After the code is rolled back, in this order: drop the index, then im_group_setting, im_message_pin, im_message_revision (holds the text before edits and recalls: export first if the retention decision says so), im_dm_request. |
| 44 | `content_i18n_20261209` | Nothing to undo. If someone created cms_preset_* tables by hand, the check shows it; a person decides. |
| 45 | `content_i18n_preset_tables_20261222` | Manual DROP COLUMN i18n on the 8 tables loses stored translations (export first); Chinese text is not affected. |
| 46 | `20261222_k1_club_directory_roster_indexes` | ALTER TABLE club DROP INDEX idx_club_directory; ALTER TABLE club_member DROP INDEX idx_club_member_roster; no data loss. |
| 47 | `20261219_club_loop_checkin` | Header lists the DROP statements; awarded medals (player_badge) are kept by default. |
| 48 | `20261210_external_game` | bak_external_game_20261210_rollback.sql (header); drops submissions. |
| 49 | `20261222_account_link` | Switch stays off; ALTER TABLE ums_member DROP INDEX idx_ums_member_phone is possible; keep the audit table (never DROP). |
| 50 | `20261127_prefab_life_worldclass` | No script; restore the 990059 rows from backup. |
| 51 | `xmas_tree_line_20261214` | DROP TABLE xmas_tree_line after the code is rolled back (lines are lost). |
| 52 | `20261201_whole_yuan_prices` | No script; reverse prices only from backup (revision was raised). |

### 2.5 演练状态契约与执行后只读回读

expectedAtBaseline 只指仓库重建的合成库，不是生产当前状态。

| step | migrationId | 合成基线 | 首次执行后 | 重入策略 | 直接重跑 | SELECT-only 回读 |
|---|---|---|---|---|---|---|
| 1 | `20261202_promo_code` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code'; -- expect 1`<br>`SELECT COUNT(*) FROM sys_menu WHERE perms LIKE 'business:promoCode:%'; -- expect 4` |
| 2 | `20261203_support_ticket` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'cms_support_ticket'; -- expect 1` |
| 3 | `20261213_newcomer_promo_code` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code' AND column_name = 'assigned_member_id'; -- expect 1` |
| 4 | `20261216_xmas_shanghai_route` | NEEDED | APPLIED | PRECHECK_SKIP_APPLIED | CHANGES_LIVE_DATA | `SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9920001 AND update_by IN ('xmas_sh_route_20261216', 'xmas_sh_ch1_nocoord_20261217', 'xmas_sh_area_20261218'); -- expect 4` |
| 5 | `20261217_member_hero_bg` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ums_member' AND column_name = 'hero_bg'; -- expect 1` |
| 6 | `20261217_xmas_sh_ch1_nocoord` | NEEDED | APPLIED | PRECHECK_SKIP_APPLIED | REJECTED_NO_CHANGE | `SELECT COUNT(*) FROM cms_topic_node WHERE id = 9920021 AND longitude IS NULL AND latitude IS NULL; -- expect 1` |
| 7 | `20261218_xmas_carol_replay` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM cms_topic WHERE id BETWEEN 9920001 AND 9921501 AND JSON_EXTRACT(published_theme_runtime_config_json, '$.replayEnabled') = TRUE; -- expect 16` |
| 8 | `20261218_xmas_final_stop_feedback` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM cms_member_template WHERE id IN (9920043,9920143,9920244,9920343,9920444,9920545,9920643,9920743,9920843,9920942,9921042,9921142,9921242,9921345,9921447,9921544) AND feedback_text = '拍好了。这是今晚最后一棵树，故事只剩最后一页。'; -- expect 16` |
| 9 | `20261218_xmas_next_tree_text` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(DISTINCT m.id) FROM cms_member_template m JOIN cms_topic_node n ON n.template_id = m.id WHERE n.topic_id BETWEEN 9920001 AND 9921501 AND m.feedback_text IN ('收好啦。下一站在前面，故事也在前面。', '好，往下一站走吧。路上冷，把围巾围好。'); -- expect 0` |
| 10 | `20261218_xmas_sh_area` | NEEDED | APPLIED | PRECHECK_SKIP_APPLIED | CHANGES_LIVE_DATA | `SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9920001 AND update_by = 'xmas_sh_area_20261218'; -- expect 4` |
| 11 | `20261218_xmas_areas` | NEEDED | APPLIED | PRECHECK_SKIP_APPLIED | CHANGES_LIVE_DATA | `SELECT COUNT(*) FROM cms_topic_node WHERE topic_id BETWEEN 9920101 AND 9921501 AND update_by = 'xmas_area_20261218'; -- expect 67` |
| 12 | `20261218_xmas_station_photo_ai` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(DISTINCT t.id) FROM cms_member_template t JOIN cms_topic_node n ON n.template_id = t.id WHERE n.topic_id BETWEEN 9920001 AND 9921501 AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.photoCheck.mode')) = 'RECORD'; -- expect 0` |
| 13 | `20261218_xmas_photo_requirement_short` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM cms_member_template WHERE JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.requirement')) = '照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算'; -- expect 55` |
| 14 | `20261218_xmas_photo_plain_ai` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM cms_member_template WHERE JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.mode')) = 'CARD' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.requirement')) = '照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算'; -- expect 0` |
| 15 | `20261218_xmas_photo_fallback_pass` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM cms_member_template WHERE JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.fallback')) = 'pass' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.requirement')) = '照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算'; -- expect 55` |
| 16 | `20261218_xmas_sh_yuyuan` | NEEDED | APPLIED | PRECHECK_SKIP_APPLIED | REJECTED_NO_CHANGE | `SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9921601; -- expect 4` |
| 17 | `20261218_xmas_city_ticket` | NEEDED | APPLIED | PRECHECK_SKIP_APPLIED | CHANGES_LIVE_DATA | `SELECT COUNT(*) FROM cms_topic WHERE id BETWEEN 9920001 AND 9921601 AND description LIKE '%千元抽奖%'; -- expect 17` |
| 18 | `20261218_xmas_short_subtitle` | NEEDED | APPLIED | PRECHECK_SKIP_APPLIED | REJECTED_NO_CHANGE | `SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920501,9920901) AND subtitle NOT LIKE '%开局%'; -- expect 4` |
| 19 | `20261218_xmas_draw_xhs` | NEEDED | APPLIED | PRECHECK_SKIP_APPLIED | REJECTED_NO_CHANGE | `SELECT COUNT(*) FROM cms_topic WHERE id BETWEEN 9920001 AND 9921601 AND description LIKE '%小红书私信「城瘾」参加千元抽奖%'; -- expect 17` |
| 20 | `20261218_xmas_station_photo_text` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(DISTINCT t.id) FROM cms_member_template t JOIN cms_topic_node n ON n.template_id = t.id WHERE n.topic_id BETWEEN 9920001 AND 9921501 AND t.photo_require_desc = '画面里有圣诞树，或者圣诞的氛围：灯、装饰、橱窗都算'; -- expect 0` |
| 21 | `20261219_apple_token` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM sys_config WHERE config_key = 'apple.login.nonce.mode'; -- expect 1` |
| 22 | `20261219_club_loop_calendar` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'club_calendar_feed'; -- expect 1` |
| 23 | `20261219_club_loop_rsvp` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('club_event_rsvp', 'club_event_share_link', 'club_event_photo'); -- expect 3` |
| 24 | `20261219_platform_diagnostics` | NEEDED | APPLIED | EXECUTE | — | `SELECT config_value FROM sys_config WHERE config_key = 'feature.flag.appDiagnostics'; -- expect false` |
| 25 | `20261219_support_tickets` | NEEDED | APPLIED | EXECUTE | — | `SELECT config_value FROM sys_config WHERE config_key = 'feature.flag.supportTickets'; -- expect false` |
| 26 | `20261222_account_media_erasure` | NEEDED | APPLIED | EXECUTE | — | `SELECT config_value FROM sys_config WHERE config_key = 'account.media.erasure.enabled'; -- expect false` |
| 27 | `20261222_account_media_erasure_job_post_deploy` | BLOCKED_PREREQ | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM sys_job WHERE invoke_target = 'accountMediaErasureTask.run()'; -- expect 1` |
| 28 | `20261222_analytics_opt_out` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'member_analytics_preference' AND column_name IN ('member_id', 'enabled', 'changed_at'); -- expect 3` |
| 29 | `20261222_apple_pass` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.check_constraints WHERE constraint_schema = DATABASE() AND constraint_name IN ('ck_platform_pass_order_channel', 'ck_platform_pass_order_price') AND check_clause LIKE '%APPLE%'; -- expect 2` |
| 30 | `20261222_apple_pass_notification_shape` | NEEDED | APPLIED | EXECUTE | — | `SELECT GROUP_CONCAT(column_name ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_apple_notification'; -- expect notification_uuid,notification_type,transaction_id,environment,outcome,create_time` |
| 31 | `20261222_club_event_timezone` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_activity' AND column_name = 'timezone' AND column_type = 'varchar(64)' AND is_nullable = 'YES'; -- expect 1` |
| 32 | `20261222_member_age_band` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ums_member' AND column_name IN ('age_band', 'adult_from'); -- expect 2` |
| 33 | `20261222_member_login_password` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'member_login_password'; -- expect 1` |
| 34 | `20261222_play_crew` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'play_crew'; -- expect 1`<br>`SELECT config_value FROM sys_config WHERE config_key = 'feature.flag.playTogether'; -- expect false` |
| 35 | `20261222_play_open_team` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'play_crew_open'; -- expect 1` |
| 36 | `20261222_play_presence_choice` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'play_presence_choice'; -- expect 1` |
| 37 | `20261222_play_invite` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'play_invite'; -- expect 1` |
| 38 | `20261222_read_path_indexes` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND index_name = 'idx_ums_member_phone' AND seq_in_index = 1; -- expect 1` |
| 39 | `20261226_club_badge_request_receipt` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'club_badge_request_receipt'; -- expect 1` |
| 40 | `20261226_registration_timezone` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_registration' AND column_name = 'timezone' AND column_type = 'varchar(64)' AND is_nullable = 'YES'; -- expect 1` |
| 41 | `20261126_club_post_hide_lane` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'club_post' AND column_name = 'hide_lane' AND column_type = 'varchar(16)' AND is_nullable = 'YES'; -- 期望 1` |
| 42 | `20261219_usage_records` | NEEDED | APPLIED | EXECUTE | — | `SELECT config_value FROM sys_config WHERE config_key = 'feature.flag.usageRecords'; -- expect false` |
| 43 | `20261219_im_dm_gate_group_extras` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('im_dm_request', 'im_message_revision', 'im_message_pin', 'im_group_setting'); -- expect 4`<br>`SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'im_message' AND index_name = 'idx_im_message_conv_sender'; -- expect 3 (three columns)` |
| 44 | `content_i18n_20261209` | DO_NOT_RUN | DO_NOT_RUN | DO_NOT_RUN | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name LIKE 'cms\_preset\_%'; -- expect 0` |
| 45 | `content_i18n_preset_tables_20261222` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND column_name = 'i18n' AND data_type = 'json'; -- expect 8` |
| 46 | `20261222_k1_club_directory_roster_indexes` | NEEDED | APPLIED | PRECHECK_SKIP_APPLIED | REJECTED_NO_CHANGE | `SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics WHERE table_schema = DATABASE() AND index_name IN ('idx_club_directory', 'idx_club_member_roster'); -- expect 2` |
| 47 | `20261219_club_loop_checkin` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM growth_badge WHERE badge_code LIKE 'CLUB\_INPERSON\_%' OR badge_code LIKE 'CLUB\_LEADER\_%'; -- expect 7` |
| 48 | `20261210_external_game` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM sys_menu WHERE perms = 'business:externalGame:review'; -- expect 1` |
| 49 | `20261222_account_link` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'account_link_audit'; -- expect 1` |
| 50 | `20261127_prefab_life_worldclass` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM cms_topic t WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0 AND t.name = '预制人生 · 完整觉醒版' AND JSON_EXTRACT(t.journey_rules_json, '$.checkEnabled') = TRUE; -- 期望 1`<br>`SELECT COUNT(*) FROM theme_state_key s JOIN cms_topic t ON t.id = s.topic_id WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0 AND s.state_key IN ('counter.energy', 'counter.instability', 'tag.ending_standard', 'tag.ending_together', 'tag.ending_escape'); -- 期望 5`<br>`SELECT COUNT(*) FROM cms_topic_node n JOIN cms_topic t ON t.id = n.topic_id WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0 AND n.business_time = '00:00-24:00'; -- 期望 5` |
| 51 | `xmas_tree_line_20261214` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'xmas_tree_line'; -- expect 1` |
| 52 | `20261201_whole_yuan_prices` | NEEDED | APPLIED | EXECUTE | — | `SELECT COUNT(*) FROM cms_topic t WHERE t.self_play_price = 29.90 AND (t.id BETWEEN 9913000 AND 9914999 OR t.id = 9915101) AND (t.del_flag IS NULL OR t.del_flag <> 2) AND t.self_play = 1; -- 期望 0`<br>`SELECT COUNT(*) FROM marketing_product p JOIN marketing_product_item i ON i.product_id = p.id JOIN cms_topic t ON t.id = i.topic_id WHERE p.product_code = CONCAT('SEAT', p.seat_count, '-T', t.id) AND p.status = 1 AND (t.id BETWEEN 9913000 AND 9914999 OR t.id = 9915101) AND p.cash_price <> FLOOR(p.cash_price); -- 期望 0` |
<!-- END GENERATED RELEASE INVENTORY -->
