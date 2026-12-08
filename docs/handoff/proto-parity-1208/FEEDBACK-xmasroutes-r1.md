# Lead feedback for lane xmasroutes (PR #127) — 2026-12-08

PR #127 base is now master (proto/xmas-1208 was merged). Please `git merge origin/master`.

1. Photo credits: `xhs-nicknames-2026.json` (note id → poster nickname, from the logged-in Xiaohongshu session). Set `img.author` / `photo_credit` to `小红书 @<nickname> · <note url>` and re-run the generator.
2. Coordinates — lead geocoded locally (OSM Nominatim, WGS-84 converted to GCJ-02), file `xmas-geocode-osm-1208.json`:
   - 西安 海德小镇: OSM puts 光化门 (the post says the town is right at 光化门 station exit) at GCJ-02 108.90245, 34.28645 — your estimate 108.90959, 34.27988 is ~1 km off. Move the tree there and recompute the 西安 route length / time / path; if the route becomes > 3 km, reorder or drop 海德小镇 and keep a ≥5-tree 老城根 G Park loop (老城根 G Park via 方所 = 108.91646, 34.28488).
   - 广州 igc 天汇广场 = 113.33192, 23.11591 (yours ~75 m off — fine, use this).
   - 青岛 银鱼巷 = 120.31443, 36.06717; 琴屿路 = 120.33039, 36.05381 (yours ~230 m); 瑞吉酒店 = 120.36971, 36.05668; 奥帆中心 = 120.39627, 36.05598. Use these as anchors for the shop trees on those streets.
   - 天津: OSM only has street centrelines (睦南道 117.20682, 39.11051; 重庆道 117.19899, 39.11015; 民园广场 117.20499, 39.11235; 泰安道 117.20938, 39.11771; 浙江路 117.21432, 39.11839). Your 安里甘 / 12Stay pins are 400–500 m north of 泰安道/浙江路 — re-check against the 泰安道 × 浙江路 crossing and keep them flagged for Gaode.
   - 广州柏悦 / 康莱德, 天津 安里甘 / 12Stay / 和尔泰 / 棠礼 / 104: not in OSM — keep `coord_source: "estimate — 需高德取点"`.
3. Re-bake the affected city maps and re-run build --check, audit, xmas unit tests, lint; push to #127 and keep CI green.
