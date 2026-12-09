# proto/camera-r7 · 拍照取景框用实时相机

Source: REVIEW-r7-paper.md kitsB item 1 and sheets `shots/review-r7/*-5.jpg` / `*-6.jpg` (objectCard, photoCheck, qaShot).
Prototype: `prototype/web/mp.html`, fresh page load, `OVR={style,pal:'default'}`, `tryGame('qaShot'|'photoCheck'|'objectCard')`, 390×844.

| State | Prototype shot | Difference | Fix | Still open |
|---|---|---|---|---|
| qaShot / photoCheck viewfinder (all 4 looks) | `camera-r7/proto-{stardust,paper,survival,cyber}-qaShot.jpg` | The prototype's rounded card is filled by the scene. The mini-program showed a black `#111` box with a small camera icon. | `playkit-photocheck`: native `<camera device-position="back" flash="off">` fills `.pc__pv`. It mounts 540 ms after the card drops, or at once with reduced motion. Brackets, title, ✕ and the 取景中 pill stay on top. With base lib 3.7.3 the camera uses same-layer rendering, so plain views overlay it and no cover-view is needed. | Real-device check: same-layer camera under the `pop.wxs` drop transform and the play-stage. |
| Shutter | — | The shutter opened the system camera with `chooseMedia`. | When the live camera is mounted, the shutter calls `wx.createCameraContext(this).takePhoto`. The photo goes to the existing preview, then 提交 fires the existing `shoot` event, then the page uploads and submits, unchanged. 重拍 returns to the live view. After a failed verdict, the first tap brings the live view back and the second tap shoots. If takePhoto fails twice, the camera turns off and the shutter falls back to `chooseMedia`. | — |
| Fallback | — | — | `pages/playkit/utils/live-cam.js`: no camera in DevTools (`platform === 'devtools'`), no camera when `scope.camera === false`, and `binderror` turns it off. In each case the card shows the previous placeholder icon, the shutter uses `chooseMedia(['camera'])`, and 从相册选 is kept. Inline (story-flow) and outline-framing (`frameUrl`) modes are unchanged. Only one camera is mounted per page: the card camera hides while the framing layer is open. | — |
| objectCard viewfinder | sheets `*-5.jpg` left | It already mounted `<camera>`. In DevTools it showed a black box. | Calls `_probeCam` through the same helper. In DevTools or with permission denied, the card shows the placeholder camera icon (`camSoft`), not the error sentence and not a black box. A real camera error still shows 相机无法打开，可以从相册选一张. | — |
| Backdrop | sheets `*-6.jpg` | The review says the mini-program backdrop is black. | No change. I measured the prototype `.pvpop.on` at `rgba(6,8,18,.9)` in all 4 looks, the same value for every look. The mini-program's `.pc__dim` and `.oc__dim` already use that value. Sheet pixels at the same point read proto `(6,6,14)` / mp `(8,8,16)`, and the prototype render reads `(4,6,15)`. The black in the shots is the empty viewfinder card (`#111`), which the live camera now fills. | If the lead still sees black on a device, check what sits under the stage (`--pk-stage-bg:transparent`). |

Tests: `tests/unit/proto-camera-r7-1208.test.js` (5 tests: markup, takePhoto → preview → shoot, retake, fallbacks for DevTools, denied permission, camera error and inline, and the objectCard placeholder).

## Verification (commit 2e761699)
- `npm run lint`: pass. `bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci`: pass. `bash ci/xcx-check.sh`: 小程序静态门 pass.
- `node --test tests/unit/proto-camera-r7-1208.test.js`: 5/5. Every existing test that mentions photocheck or objectcard passes, except `action-ledger.test.js`, which fails in this sandbox with and without this change.
- `npm run test:unit`: 19970 tests, 19969 pass, 0 fail, 1 skipped.
- Package size: pages/playkit 811,577 → 814,883 bytes (+3.3 KB). MAIN unchanged.
