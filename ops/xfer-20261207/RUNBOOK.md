# Go-live runbook — prototype → product (2026-12-07)

Everything the owner does to put the 1:1 mini-program (5 themes + 圣诞寻树, 4+1 looks, 44 kits) live. Agents prepared every step; the owner runs the ones that need credentials, production, or WeChat.

## 0. Merge order (GitHub, admin merges, owner's OK)
1. #68 club-date test fix → master
2. #66 looks → master (backend `ThemeLook` gets XMAS / SNOW / FOG)
3. the integration PR from `xfer/parity` / `xfer/parity2` (contains #67 games, #70 圣诞寻树, #71 flow, #72 games2, #73 looks2, #74 parity and the 8 cloud lanes, each pixel-verified in DevTools)
4. #69 backend (photoCheck aiScore, 圣诞卡 领取码 issue/verify/redeem)
CI must be green on each (only `club-detail-g1a-fixes` was red before #68).

## 1. Backend deploy (needs SSH — outside the agent sandbox)
Deploy master as usual (`deploy.sh` / chengyin-db-migrate per repo docs). Order matters: the backend must accept `look_json` palette `XMAS`, climate `SNOW`/`FOG` and `look_json.story` **before** any SQL below writes them. Quick check after deploy: open an official topic in the admin editor and save its look once — it must save without a validation error.

## 2. Images to OSS (≈230+ files, ≈30 MB — final count printed by the script)
On the merged master checkout, with `ossutil` configured for bucket `chengyin-oss`:
```
python3 ops/xfer-20261207/upload_oss.py            # dry run: lists files, fails if any is missing
python3 ops/xfer-20261207/upload_oss.py --apply    # upload (idempotent: -u skips unchanged)
python3 ops/xfer-20261207/upload_oss.py --verify   # every public URL must answer
```
It reads every `docs/handoff/xfer-20261207-oss-manifest-*.json` (one per lane).

## 3. SQL (production DB `chengyinhubdb`) — backup first, then in this order
Backup: `python3 scripts/db-backup-restore.py backup …` per `ops/db-backup-restore.md` (in the release maintenance window).
Each draft file has a header with READ-ONLY checks to run before and after; run those, then apply:
1. `sql/draft_20261207_theme_fixes.sql` — existing themes: object-form `when`, missing ending tags, ending config, looks (only where prod is empty).
2. `sql/draft_20261207_stopgames_content.sql` + `sql/draft_20261207_stop_copy_fixes.sql` — the 14 stop game swaps + 3 stops' copy; afterwards open each of those templates once in the admin editor and save (runs the validator).
3. `sql/draft_20261207_parity_proto_images.sql` — the prototype's covers / chapter images.
4. `sql/draft_20261207_xmas_tree_hunt_31_topics.sql` — 31 圣诞寻树 topics (¥9.9, **unpublished**).
5. Review a few 圣诞 topics in the admin (many trees are 往年 / low-confidence — spot-check 3 cities), then run the one-line publish UPDATE from that file's header.
After each: rename `draft_` → `applied_` in a follow-up PR (repo convention).

## 4. Upload the mini-program
In `chengyinhub-xcx/` on merged master: bump the version, then upload with the map-style injection as in the 12-04 handoff:
`node scripts/release-map-style.js --dir <copy> --require` (injects the Tencent subkey + 4 styles; the new screens draw baked map images and do not need it, older map pages still do), then upload via DevTools (项目 → 上传) as an experience version.

## 5. Real-phone check (experience version; iPhone + one Android) — ≈1 hour
Tick each; anything off → screenshot to the agent with the step number.
1. Home → 票夹: ticket stack springs, tap a ticket → detail with route line.
2. 一猫三主: 出发前 page (title, 85/1.61/8/1930, 3 个视角 line, 看路线，出发) → cloud-descent map flyover (counter 0/7 → 7/7关, route draws) → 星尘 prism gate rotates → reading view (stars drift with scroll, text never covered).
3. Tap the corner mini-map → enlarges → tap → popup → 导航去这里 opens WeChat map at the right place.
4. Open the backpack (only ONE entry) → tabs, items with art, stamps; popups grow from the pressed control; press springs on buttons.
5. Play one kit of each kind: 拍照 (shutter / 从相册选 / 跳过), 选择题 (✓/✗ mark pops in place), 排序 (↑↓), 罗盘, 硬币/骰子, 随机翻牌 — no swipes needed anywhere.
6. 迟到情书 (纸本·黄) and 七封信 (纸本·蓝): paper texture, brush 第N章 + seal gate. 爷爷的画 (末世): weather sky, fog gate. 旧物罢工 (城市): city street background, station-board gate.
7. Finish a theme: finale souvenir card spins in, tap flips, foil follows the finger; no sound anywhere; haptics only.
8. 圣诞寻树: 官方线路 → 圣诞寻树 → 上海: dark map, tinted route cards, tap D → route detail → 选择这条路线 → topic page (¥9.9). Play one route on a phone: knit flip-up, snow behind text only, a photo stop, the choice → ending → garland → card (领取码) → 我的圣诞卡 reopens it.
9. Settings → 动态效果 off (Reduce Motion): everything still works, no drifting/rotation.
10. Performance: scroll the reading view fast on the Android phone — no stutter; leave a page open 5 min — phone not hot.

## 6. Submit for WeChat review
Version notes (draft):
> 新增「圣诞寻树」：11 座城市 31 条逛街路线，跟着《圣诞颂歌》的故事从一棵圣诞树走到下一棵，拍下圣诞树收集徽章，走完得到一张圣诞卡。全面更新五套主题的画面风格、章节转场、背包、弹窗与 44 种互动玩法。

Review notes (备注给审核员):
> 「圣诞寻树」为付费城市漫步主题（¥9.9/条路线），内容为原创改编朗读文本与公开地点；拍照仅用于玩家自己的打卡与纪念卡，不上传他人肖像。测试路径：首页 → 官方线路 → 圣诞寻树 → 上海 → 新天地 · 石库门星光 → 选择这条路线（可用测试账号免支付体验，账号见下）。

Provide a test account / 体验名单 in the review form if paid content blocks the reviewer. Typical review: 1–3 days.
