# LOOKTYPE r7: look typography and accent tokens

Branch `proto/looktype-r7-1208`. It is based on master `71b68d47`.

## Prototype reference

I swept the prototype once. I loaded `mp.html` fresh, set `OVR={style,pal:'default'}` and called `tryGame(key)`. That covered 44 kit keys in 4 looks, 176 states in all. The computed values are in `shots/looktype-r7/proto-sweep.json`.

| Look | Eyebrow `.gk__k` | Title `.gk__t` | Primary `.sbtn2.pri` |
|---|---|---|---|
| Paper | Songti, 600, letter-spacing 3px (.24em), on all 44 | CY WenKai (kaiti), 700 declared. The font has one weight and does not synthesize bold, so it renders regular. | `#A3301F` brick red on `#FFF8EC`, on all 28 |
| Stardust | system sans, .04em | system sans, 700 | `#FFFFFF` on `#0B0B0F`, with glow `0 6px 22px rgba(255,255,255,.18)` |
| Survival | monospace, .12em | system sans, 700 | `#FF8A3D` on `#150C04` |
| Cyber | monospace, .1em | system sans, 700 | `#F3E600` on `#0B0B0F` |

Screenshots are in `shots/looktype-r7/`: paper-barter, paper-d20, paper-slowtask, stardust-d20, survival-album and cyber-barter.

## Changes

| Item | Difference | Fix | Commit |
|---|---|---|---|
| P1 Paper eyebrow | Bold sans with .04em spacing. | `gk-looks.wxss` (stage) and `flow.wxss` (play page) give Paper `--gk-k-font` (Songti) and `--gk-k-ls` (.24em). The eyebrows that read them are `.gk__k` (gk-kit), the stage eyebrow `.gk-k` (gk-frame), the kitsB eyebrow list (gk-eyebrow), `dzi__lab`, `mc__k`, `dn__k`, `so__k` and the slowtask `pk-eyebrow`. | 8264940f, 928bb1da |
| P1 Paper title | Bold sans. | Paper gets `--gk-t-w: 400` and keeps `--gk-t-font` (kaiti). Readers are `.gk__t` and two central lists of each game's own title class, written with the class doubled so they win over the component's own rule. The `gk-kit` list covers bt__title, cf__prompt, so__prompt, ma__prompt, br__q, hm__q, qa__q and ac__q. The `gk-eyebrow` list covers bl, oc, qt, rk, sh, sp, sw, ti and jc `__t`, plus dz__k, dzi__k, d20__title and mc__title. diyname, silentorder and slowtask read the tokens in their own rules. | 8264940f, 928bb1da |
| Cyber eyebrow | Card eyebrows used sans (only the stage `.gk-k` was mono). | Cyber gets `--gk-k-font` (mono) and `--gk-k-ls: .1em`, from prototype `gameskin.css:167`. | 8264940f |
| P2 d20 | 按住摇骰 read the page accent `--lk-a`: gold on Paper, cream on Stardust. | `.d20__roll` reads `--gk-hi` and `--gk-on`, plus `--gk-sel-sh` for the Stardust glow. While disabled it shows at .55 opacity. | 928bb1da |
| P2 diyname | The `--lk-*` fallback sat on `.dn`, after `gk-looks.wxss`, so it overrode the brick red with gold. | The fallback now sits on `dn--nolook`, which is added only when no look is recognised. The look is detected again each time the game opens. | 928bb1da |
| P2 silentorder | 已表演 / 认输说话 read `--pk-embed-accent` (gold). | They read `--gk-hi` first. In the prototype, `var(--acc)` inside a card is the card's highlight colour. | 928bb1da |
| P2 slowtask | Lavender `#7E8CE0` in every look. | The button, moon ring and scratch frame read `--gk-hi` / `--gk-on`, which `flow.wxss` sets per look × palette. Lavender is now only the fallback when there is no look. | 928bb1da |
| Stardust d20 | Cream button. | Same fix as d20: `--gk-hi` is white in Stardust. | 928bb1da |
| Survival glow | No glow. | Survival alone defines `--gk-glow: 0 0 46rpx rgba(255,138,61,.42)`. The album and hidden photo frames and their primary buttons read it, so other looks have no glow. | 928bb1da |

No layout, behaviour, @keyframes or transitions were changed.

## Still open

- **silentorder, slowtask and dailySign have no cream card.** That is kitsA review item 5. Until the card lands, silentorder's brick-red 已表演 text sits on the dark Paper page and is hard to read. Its title is already invisible today, because `--gk-ink` assumes a card. Once the card lands, no further change is needed. I did not apply dailySign's typography tokens; that belongs with its card.
- **Survival countdown also glows in the prototype** (button and fuel bar). Only album and hidden were asked for, so I did not extend the glow to countdown.
- **Font.** The mini-program does not load CY WenKai. Paper titles use the system Kaiti SC / STKaiti, the same fallback chain as before.
- **Not rendered in WeChat DevTools.** This cloud lane has no DevTools. I checked the changes by tracing each token to the rules that read it and with the unit tests. The lead's DevTools pixel diff is still needed.

## Tests

- `node --test tests/unit/proto-looktype-r7-1208.test.js`: 4/4 pass.
- The 37 related test files: 436 pass, 0 fail. I changed one assertion, audit-f02 L02-185: the timer and give-up colour now read `--gk-hi` first, because in the prototype `--acc` inside a card is the card's highlight colour.
- `npm run lint`: pass. `ds-hardcode-gate --ci`: pass. `ci/xcx-check.sh`: pass, after running `node ci/prepare-mini-artifacts.js` the way CI does.
- Full `npm run test:unit`: 19,969 tests, 19,968 pass, 0 fail (exit 0). The remaining one is a skip/todo.
- Package size (package-graph estimate against master): pages/playkit +1,792 B (811,577 → 813,369), pages/play +172 B.
