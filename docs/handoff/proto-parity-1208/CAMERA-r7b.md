# proto/camera-r7b · every photo station uses only the top-half viewfinder

Owner: "The photo format is still incorrect. The original format is the viewfinder that frames the top half of the screen."

Target, from the prototype `pvpop` (see `camera-r7/proto-*-qaShot.jpg`):
- a rounded card under the top bar filled by the live scene, with the title at the top left, ✕, corner brackets and 取景中;
- after the shutter, the photo stays in the same card with 已拍下, and the bottom row becomes 重拍 / 提交 (跳过拍照 where the server allows it);
- no inline photo card in the story text, no full-screen system camera, and no full-screen preview or crop page.

The viewfinder component is `pages/playkit/components/playkit-photocheck` (photoCheck and qaShot); objectCard uses `playkit-objectcard`, which has the same layout.

## Every path a player can meet a photo task

| # | Path | Before | Now |
|---|---|---|---|
| 1 | Story flow (chapter reading), inline photoCheck / qaShot / objectCard | Cover entry card in the text (`chfull__kitcard`). The dispatcher still had inline layouts: playkit-qa inline photo layout (#133), photocheck `pc--inline`, and objectCard falling back to inline photocheck. | One-line link in the text (`拍照审核 · 站名`, reusing `.chfull__game-cue`). The viewfinder opens by itself the first time. ✕ collapses it, and the link reopens it. The dispatcher sends every photo kit to the viewfinder with `inline=false`, so the inline layouts can no longer be reached. |
| 2 | Story-flow game cue → start dialog (嵌入 / 全屏) | A photo station opened the embed/full start dialog first. | photoCheck and objectCard stations skip the dialog (`/拍/.test(kitTypeLabel(node))`) and open the viewfinder. A qa station set to SHOT only in `advancedConfig` is still labelled 问答 and still gets the dialog, then the viewfinder. |
| 3 | Full-screen presentation (station card / `present: full`) | Overlay, already the viewfinder. | Unchanged. |
| 4 | Shutter fallbacks inside the viewfinder | `chooseMedia(['camera'])` opened the full-screen system camera. A full-screen framing layer (`.pcv`) showed the author's outline. | Removed. The author's outline floats inside the card over the live camera. If the card has no live camera, the shutter asks for camera permission and remounts the camera in the card; if refused, it guides the player to settings. In DevTools the shutter opens the album. 从相册选 is always there. |
| 5 | objectCard | Overlay; DevTools showed a black box (fixed in r7). | Unchanged. If the camera fails, the shutter opens the album. |
| 6 | Legacy game screen, photo question (`photoGame`, vm=2) | Dashed photo box plus 拍照上传, then the system picker and crop page. | The photo box is removed. 拍照上传 opens the viewfinder (`shotPick`, `upload-direct`). After 提交, the photo uploads through the original `app.chooseImage` pipeline (`paths`, no crop), and the original callback (`submitPhoto`) runs unchanged. |
| 7 | Station task photo evidence (`photoPlayerTaskEvidence`) | 拍照或选择图片 opened the system picker (up to 3 photos) and the crop page. | Opens the viewfinder with one photo per shot. Retaking replaces the photo. The callback and its guards are unchanged. |
| 8 | Official place challenge photo step (`pages/play/poi-challenge`) | playkit-qa shot screen, opening the system camera. | Same viewfinder. Upload and submit still run through the page's own `onShoot`, and the server still judges. A failed upload or a failed check keeps the player in the viewfinder with 上传失败，请重拍, and the server's reason shows as a toast. |
| 9 | Roam nearby 开始挑战 (arrival) | `cy-proto-cam` floating card with a full-screen toggle and camera flip. | Same viewfinder. The shot uploads through the original `onSpotShot`. |
| 10 | Album kit completion photo (`playkit-album`) | `chooseMedia(camera+album)` opened the system camera. | Opens the same viewfinder. The shot is passed back through the original `shoot` event. |
| 11 | journeyCheck | No photo step (D20 check). | No change. |
| 12 | Scan (playkit-scan, `scanGame`, task scan evidence, POI vm=4) | QR code scanning, not a photo station. | No change. |

## Still open

| Path | Why still open |
|---|---|
| Roam POI detail arrival photo (`subpackageMember/components/cy/scene-roam-poi-detail`, `validationMethod 2` and `photoRequired`) | It still uses `app.chooseImage`, and its photo-required step uses `cameraOnly` (full-screen system camera). Its pending re-verification and recovery contract is built on the native picker returning through page `show` (`poi-checkin-transport-contract`, `citynode-validation-methods`, about 20 tests). Wiring the viewfinder needs those contracts reworked; I prototyped it and reverted. Proposed follow-up: an `_openPoiShot` that calls `app.chooseImage(cb, 1, { paths, skipCrop })` after 提交, with the transport tests rewritten for an in-page overlay. |
| Not photo tasks, left as they are | Profile avatar (`playkit-profile`), the roam free footprint camera (`pages/roam` proto-cam), city-stamp postcard (`citystamp`, `stamp-camera`), and comment images. |

## Size
`pages/play` must stay ≤ 1950KB (play-package-split-guard). To fit, the new code is compact and the dead `.gp2__photo` box was removed. After merging master (including #145) the estimate is 9 bytes under the cap. The next lane that adds to `pages/play` must make room. The overlay logic lives in `pages/playkit`.
