# xfer-20261207 · 四套腾讯个性化地图的配色(LOOKS 车道)

The four map styles live in the Tencent Location Service console. The repo only keeps their binding numbers (`utils/map-style.js`, filled by `scripts/release-map-style.js` at upload time). So the colours cannot be changed from code. **Owner: paste the values below into the console, one style at a time, then publish each style.** Do not change the binding order (white 1 / black 2 / paper 3 / 2077 4), or the numbers in the release script stop matching.

Source: prototype `web/src/world/map.js` `MAPLOOK` (one map per look) and `web/src/world/flatmap.js` `MAPKIND` (light / dark realistic map). Values are copied exactly.

## Which style each look uses (code, `utils/map-style.js kindForLook`)

| Look × palette | Map style |
|---|---|
| 星尘 (and 圣诞), 末世 | black |
| 星尘 · 白, 末世 · 雾 (WHITE) | **white** (new in this PR: light palette → light map, as in the prototype) |
| 纸本 (any paper except 乌金笺) | paper |
| 纸本 · 乌金笺 (palette DEFAULT set explicitly) | **black** (new: black paper → dark map) |
| 城市 (all five times of day) | 2077 |
| Author picked a map in the editor | that map (unchanged) |

## Console elements → colours

Console element names follow the Tencent style editor (地图样式编辑器). "填充" = fill, "描边" = stroke.

### black (星尘 / 末世) ← `MAPLOOK.stardust`
| Element | Colour |
|---|---|
| 陆地 / 背景 land | `#0C1026` (page behind the map `#070A18`) |
| 道路 填充 (all levels) | `#1B2350` |
| 道路 描边 | `#141A38` |
| 绿地 / 公园 green | `#10203A` |
| 水系 water | `#081634` |
| 建筑 顶面 building top | `#2B3260` |
| 建筑 侧面 building side | `#1C2246` |
| 建筑 描边 | `rgba(169,184,255,.25)` |
| 文字 label | `#F3EFE6`, halo `#0C1026` |
| POI 图标 | hide (play shows only the next stop) |

Survival-only variant if the owner wants a fifth style later (`MAPLOOK.survival`): land `#1B2422`, road `#2C3634`, park `#2B4532`, water `#1A3340`, building top `#4B5351`, side `#353C3B`, label `#E9E3D6`. For now 末世 shares black.

### white (商家 / 编辑器 / 星尘·白 / 末世·雾) ← `MAPKIND.light`
| Element | Colour |
|---|---|
| 陆地 | `#ECE9E2` (background `#F3F1EC`) |
| 普通道路 填充 / 描边 | `#FFFFFF` / `#DAD6CD` |
| 主干道 填充 / 描边 | `#FFF3C4` / `#EBCB7A` |
| 绿地 | `#CFE8C3` (trees `#B5D9A5`) |
| 水系 | `#A9D3EE` |
| 建筑 顶面 / 侧面 | `#DFDBD2` / `#CFCAC0` |
| 文字 / 光晕 | `#5B5B60` / `#FFFFFF` |

### paper (纸本) ← `MAPLOOK.paper`
| Element | Colour |
|---|---|
| 陆地 | `#EADFC4` (background `#E6D9BD`) |
| 道路 填充 | `#F8F1DF` |
| 道路 描边 | `rgba(42,31,21,.35)` (ink ruling along both road edges) |
| 绿地 | `#CDD4AD` |
| 水系 | `#B7CAD2` |
| 建筑 顶面 / 侧面 / 底边 | `#F5EAD0` / `#CDB791` / `#B9A178` |
| 建筑 描边 | `rgba(42,31,21,.55)` |
| 文字 | `#2A1F15`, halo `#FBF6EA` |

### 2077 (城市) ← `MAPLOOK.cyber`
| Element | Colour |
|---|---|
| 陆地 | `#07070E` (background `#05050A`) |
| 道路 填充 | `#141027` |
| 道路 描边 | `rgba(25,240,255,.18)` (thin cyan casing) |
| 绿地 | `#0A181A` |
| 水系 | `#071328` |
| 建筑 顶面 / 侧面 / 底边 | `#141430` / `#0D0D1F` / `#0A0A18` |
| 建筑 描边 | `rgba(25,240,255,.7)` |
| 文字 | `#E8F8FF`, halo `#07070E` |

## Check after publishing
- Open a 纸本 theme with 乌金笺, a 星尘 · 白 theme and a 城市 theme on a phone; the play map should match the look (dark / light / paper / neon).
- `<map>` camera fly-in (gap row 19) was not changed in this PR.
