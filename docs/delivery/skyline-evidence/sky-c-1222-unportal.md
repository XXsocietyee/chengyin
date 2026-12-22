# sky-c: root-portal removed from cy-modal-host / cy-sheet (2026-12-22)

**Why:** iPhone Skyline buttons inside a `root-portal` don't respond to taps; the app lane found this on the pickup card and reverted it in 578e970f. The z38/z39 consent fix was really `min()` (63f5cdf0) plus the kits hiding the photo layer (f9702a57 `veil` while the consent is asked, daf8c14b while `moreShow` is on).

**Probe:**
- Own DevTools copy on auto-port 9516, Skyline, base lib 3.18.3, synced to this branch.
- A probe page inside `pages/play` mounts the real `cy-modal-host` and the full-screen `cy-playkit` photocheck kit.
- It runs the same flow as `pages/play/index.js`: `veil(true)` on `#playKit >>> .pk-photo`, then `modal.show`. Then it calls the kit's `onMore`.

| Evidence | Result |
|---|---|
| `sky-c-1222-unportal-consent.png` | The consent dialog shows in full: card 251 px, with the full text and both buttons. An automator `tap()` on 单独同意 resolves it (`success` with `confirm: true`). |
| `sky-c-1222-unportal-more.png` | The ⋯ option sheet shows: panel 141.5 px, row 58 px. Tapping the row closes it (`moreShow` back to false). |

DevTools can't reproduce the iPhone tap problem itself; phone z47+ has to confirm.
