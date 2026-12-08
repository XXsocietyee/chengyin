# Lead DevTools feedback — round 2 preview (2026-12-08 ~11:30 UTC)

Preview = master (incl. #112 Cursor parity, #116 audit) + proto/harness, read, gates, xmas, kitsB. Captured with `scripts/_shot_states.js` (harness lane), diffed with `_pixdiff_batch.py`. Table + heat maps (prototype / mini-program / red diff): `shots/r2/TABLE.md`, `shots/r2/<theme>-<state>.jpg`. Only 星尘 pre-start passes (4.4%).

Real gaps, by owner lane (fix these in your next round):

- read:
  - Reading page (all looks): after the first paragraph the prototype shows 「本章要走 N 站 · 约 M 分钟」 + the numbered stop list (①②…) — missing. Chapter image placement differs; text colour is greyer than the prototype.
  - Corner mini-map renders as a large grey disc when the radar image is not baked (yimao-bag, yimao-map) — must fall back to the prototype flat map, never a grey disc.
  - The 「边走边听」 chip overlaps open sheets (bag) — hide it while any sheet is open, as in the prototype.
  - 末世 (yeye) pre-start/reading sky: prototype = misty blue-grey gradient with rain; mini-program = flat dark grey (yeye-intro 84%).
  - 城市 (jiuwu) reading 62%: check street background + glass per prototype.
- pop:
  - Tools sheet content differs from the prototype: prototype rows = 背景音乐 (toggle) · 旁白 (toggle) · 暂停这一局 · 切换章节 · 旅程手记 · 我的权益·入场码 · 自动记录足迹 (toggle) · 到点提醒 (toggle) · 同路的人; mini-program shows 本局读数 / 扫码到达 / 开始这一局 / 设置. Match the prototype rows, order and toggles (keep existing handlers; map each row to the existing feature).
  - Backpack sheet: prototype has the three stat tiles (生命值 / 体力 / 幸运值) at the top, centred; missing.
  - Navigation pop-up (map state) 19–92%: card colours must follow the look (AU-X5), and the pop must show even when no flat layout is baked (harness note: "mapPopup not shown (no flat layout → story map)").
- gates:
  - Opening flyover on 纸本/星尘: compare yimao/chidao fly-mid/fly-end; the paper map tint, marker discs and the end route card (home lane builds the card; gates owns the camera/map).
  - Finale card: yeye 99%, qifeng 69%, jiuwu 52% — finale not rendering for those looks in preview.
- Harness/fixtures (lead): flyover base map images are not served locally → black (chidao/qifeng fly-* 99%). Production needs the OSS upload too.
