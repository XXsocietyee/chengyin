# 城瘾 City Monopoly: Review and Implementation Plan

Written 2026-12-04. Covers the HTML prototype up to v20 (artifact version 25) and the plan to turn it into a native app that can compete for an Apple Design Award.

Prototype: https://claude.ai/code/artifact/3b143cde-c402-4c08-8483-9690e9350e7d
Prototype sources: `~/Library/Caches/chein-proto` (build with `python3 -I build.py`, test with `node jsd/run.js city-monopoly.html`)
Swift project: `~/chein-g11` (branch `feature/import-ai-vr`)

**How to read this document.** Section 1 is the summary. Section 2 lists the rules you have already decided; these are fixed. Section 3 is the honest review. Sections 4 to 9 are the implementation spec. Section 10 is the order of work. Section 11 lists what is still unverified or needs your decision. Anything marked **PROPOSED** is my recommendation and has not been approved by you.

---

## 1. Summary

**What exists.** A single-file HTML prototype of a location game on a real Shanghai map (徐汇, OSM data). You walk to shops, photograph them to check in, claim empty ones, collect rent when others visit yours, and defend them with dice. It has a black map with 3D buildings, a flip card that stands on its pin, solid Revolut-style pop-ups, a full-screen camera, season goals, colour sets, a reputation bar, a regular-visitor discount and a first-run intro.

**What it is good for.** It is a spec. The rules, the screens, the colour system and the economy numbers are all settled enough to build from.

**What it cannot be.** It cannot win an Apple Design Award. The award goes to native apps, and the prototype has no pinch-zoom, no working haptics on iPhone, no sound, no VoiceOver access to the map, and animations that play like recordings instead of following the finger.

**The three biggest gaps against award winners** (from 21 Apple Design Award citations, 2023 to 2026):
1. **Identity.** Icons are Microsoft's Fluent set and photos are Wikimedia placeholders. Nothing on screen is unmistakably 城瘾.
2. **Feel.** No sound, no haptics, no interruptible motion, and the map does not react to touch except on pins.
3. **Inclusivity.** Store types are told apart by colour alone, text goes down to 9 px, tap targets down to 30 px, and the map is invisible to VoiceOver.

**The plan in one line.** Freeze the prototype, try four gameplay changes in it cheaply, then build natively in SwiftUI and MapKit in six stages, with inclusivity, haptics and sound designed in from the first stage.

---

## 2. Decisions already made (fixed rules)

These came from you during the prototype rounds. New work must not break them.

### 2.1 Product
- **City Monopoly is app only.** It is not offered in the mini-program, so the screen has no mini-program capsule; a settings button sits top-right instead.
- **Settings has a switch, 在地图上显示我的状态 (show my status on the map), on by default.** Off means other players cannot see your live position or which shop you just visited, and your check-ins are recorded without your name. Your shops still show you as the owner. While hidden, the settings button carries an eye-off badge and your own dot has a dashed ring.
- City Monopoly and Fog of War are separate games. Monopoly has no fog layer and no game switch at the top.
- The top-left is the title 城市大富翁. The bottom has one round camera button and nothing else.
- Navigation (路线) lives only on the shop card.
- Every action is a tappable button. Swipes may be offered as an extra, never required.

- **Native components for navigation, search and guides** (decided 2026-12-05). In the app: SF Symbols for navigation icons, a system search field in a bottom sheet (`.searchable` or a sheet with detents, as in Apple Maps), and TipKit for tips. The prototype imitates these with drawn line icons because the web cannot load SF Symbols. Game art (coins, dice, stars) stays custom.
- **Search rows** show a type-coloured icon, name, type and owner, with distance and walking time on the right. Scope pills: 全部 / 我的 / 空店 / 好友的. Players appear in results with an add-friend button.
- **我的地盘 (my places) shows who left their mark** on your shops (check-ins and notes, with the shop and time), then your shops. Each visitor has an add-friend button.
- **Friends:** requests, my friends, nearby players. Friends can see each other on the map unless hidden.
- **Invite friends to a shop** (after the reference from ashdesignin, 2113656769402773691): a row that expands into a card with a mini map of real streets; friends' avatars show minutes left and travel along dotted routes; the flag counts arrivals; the button turns into a tick with confetti. Works for sending and for receiving.

### 2.2 Look
- **Map:** neutral black. Not warm, not yellow. The resting view is flat; 3D tilt appears only while focusing on a shop or following a walk.
- **Colour means store type only:**

| Type | Colour | Type | Colour | Type | Colour |
|---|---|---|---|---|---|
| 餐厅 | `#FF9F0A` | 酒吧 | `#BF5AF2` | 地标 | `#5E5CE6` |
| 咖啡 | `#AC8E68` | 书店 | `#0A84FF` | 公园 | `#30D158` |
| 烘焙 | `#FF8FA3` | 小店 | `#64D2FF` | 里弄 | `#FF453A` |

  机会格 (chance squares) are `#FFD60A`.
- **Gold is money only:** coins, rent bubbles, income numbers.
- **Ownership is said in words, not colour:** you are white (white badge, soft white ring). Other owners are neutral grey on the map. Cards carry a pill reading 我的店 / 小周的店 · 打卡要付租 / 无人持有 · 可以圈下.
- **Pop-ups are opaque,** like the Revolut screenshots: graphite gradient `#2A2A2D → #1C1C1E → #161618`, inner surfaces `#2C2C2E`, corner radius 36 to 40, a thin 1 px light edge, a plain black dim behind. No outlines.
- **Buttons:** white pill (54 pt high, black text) for the action; `#3A3A3C` pill for the other choice.
- **Text:** `#F5F5F7` primary, `rgba(235,235,245,.62)` secondary. Numbers in SF Pro Rounded.
- **Spacing:** 16 between blocks, 12 inside them, 8 between small items.
- **The map behind a pop-up never shrinks.** It only dims.
- **No Google-hosted resources.** They are blocked in mainland China and blanked the page once.

### 2.3 Card
- The shop card stands on its pin with a tail pointing at it and follows the pin as the camera moves.
- Tapping the card flips it in 3D. Front: photo, name, ownership pill, what this visit costs and earns, the colour-set line, the main button. Back: why to act (four reasons), 抢夺 and 详情.
- Zoom changes the pins: far = photo dots in the type colour (nearby same-type dots merge with a count); middle = shop pins with awning; near = pins with a type sticker.

### 2.4 Economy (as built in v20)

| Rule | Value |
|---|---|
| Check-in range | 40 m |
| Claim price by tier (小店 / 咖啡·酒吧·书店·烘焙·餐厅 / 公园·里弄 / 地标) | ✦60 / 120 / 240 / 400 |
| Base rent by tier | 3 / 5 / 8 / 12 |
| Level multiplier (插旗, 前哨, 据点, 地标旗) | ×1, ×1.4, ×1.8, ×2.4 |
| Check-in at another player's shop | Pay the rent; coins are destroyed and the system pays the owner the same amount (no player-to-player transfer). Visitor gets +3 声望 |
| First visit to a shop | +2 声望 extra |
| Regular (常客) | From the 3rd visit, rent is half |
| Claiming an empty shop | Free check-in, then stay 60 s at the door, then pay the claim price. Protected 24 h |
| Own shop | No photo check-in. Arriving refreshes the 15-day clock |
| Weathering (风化) | 7 days without a visit: rent halved. 15 days: shop is released |
| Colour set | All shops of one type in one district (2 or more): each earns ×2. Owning half a district: ×1.2 |
| Take-over | Dice (d20) at the shop. Defender has 45 s to arrive and roll |
| Buyout | An offer at ×1.6 of value; the owner has 24 h to accept |
| Shield | ✦60 for 12 h |
| Chance square | 2 draws a day, +15 coins fixed reward |
| 声望 levels | 0 / 10 / 30 / 60 / 100 / 160. Unlocks: text notes, photo notes, 3D scan + pin 1 note, dice +1, buyout offers, teams |
| Season | 28 days. Goals: own 5 shops, complete 1 colour set, reach 声望 Lv3. Prize: 街区之王 + ✦500 |
| AI attacks | At most one every 5 real minutes, one per shop per game day |

The season goal, prize, ×2 set bonus, +2 first visit and half-price regular were my picks. **Confirm or change them.**

---

## 3. Review

### 3.1 What works
- The loop is readable: every card says whose shop it is, what a visit costs and earns, and why.
- Colour has a job in play (sets), not only in looks.
- The camera stays on the shop you opened.
- One spring curve is used everywhere, so motion is consistent.

### 3.2 What does not, by angle

**User (someone walking in Shanghai)**
- The first minute is four slides of text, then a dense map. Award winners teach by doing.
- The game needs eyes on the screen while walking.
- The photo the player takes is discarded after the shutter. It is the most personal thing in the app.
- Countdown timers and losing shops create anxiety.

**Game**
- Rent rewards sitting on shops; the product goal is exploring. They pull apart.
- No reason to open the app today rather than tomorrow.
- The dice roll has no decision in it.
- Early players will own every good shop and GPS spoofers can farm. No caps or resets are designed.
- Other people's notes and photos are the content, but they are two taps deep.

**UI/UX**
- Animations are fixed clips. You cannot catch a card mid-flip; taps during the close are ignored.
- Sheets show a grabber that does not drag.
- No pinch-zoom code exists in the prototype.
- Pins and street names collide with the clock and title.
- Close buttons are 30 to 36 px (Apple's minimum is 44 pt). Captions are 11 to 12 px, badge letters 9 px.
- Store types differ by colour alone.
- Close buttons sit top-right, out of thumb reach.
- Light mode has not been checked since the card redesign.

**Platform**
- No haptics on iPhone (the web vibrate call is ignored by iOS Safari), no sound, no widgets, no Live Activities.
- The code is 11 patch layers on one HTML file.

**Safety and ethics**
- Walking while looking at a screen needs a safety design.
- Real shops are "owned" and commented on without their owners' consent.
- Other players' check-ins reveal where they were.

### 3.3 What award winners were praised for, mapped to us

Taken from Apple's official citations. I read the citations; I have not used these apps.

| Lesson | Winners | What we do about it |
|---|---|---|
| Native glass on controls | Moonlitt, Tide Guide (2026) | Section 5.2, decision needed |
| Palette follows time of day | Tide Guide (2026) | Section 7.3 |
| One simple idea with its own hand | grug (2026) | Section 8 |
| Everything responds to touch; no timers | Is This Seat Taken? (2026) | Sections 6.4, 9.3 |
| VoiceOver, Dynamic Type, Differentiate Without Color | Guitar Wiz (2026), oko (2024) | Section 9 |
| Accessibility offered before play | Pine Hearts (2026) | Section 9 |
| No reading needed | Sago Mini (2026), Rytmos (2024) | Section 4.2 |
| Photo becomes a collectible | CapWords (2025) | Section 4.1 |
| Big feedback for small actions | Balatro (2025) | Section 7 |
| Clear live map | Watch Duty (2025) | Section 5.1 |
| Information right where you need it | Crouton (2024) | Section 6.1 |
| Encouraging, not nagging | Gentler Streak (2024) | Section 4.3 |
| Sound; other people's creations | Rooms (2024) | Sections 7.2, 4.5 |
| Daily replay | NYT Games (2024) | Section 4.4 |
| Live Activities through a journey | Flighty (2023) | Section 7.4 |
| Shareable 3D map artefacts | Any Distance (2023) | Section 4.1 |
| One-handed play | Afterplace (2023) | Section 6 |
| One mechanic that raises stakes | MARVEL SNAP (2023) | Section 4.4 |

---

## 4. Gameplay changes (PROPOSED, try in the HTML prototype first)

These are cheap to test in the prototype before any Swift work. Each needs your approval.

### 4.1 The photo becomes the deed
- After the shutter, the player's photo is cut into a deed card: photo, shop name, type colour band, date, visit number.
- The deed flies into the shop card and replaces the placeholder photo for that player.
- A 收藏 (collection) screen shows all deeds as a grid, grouped by district, with empty outlines for shops not yet visited.
- 分享地契 exports the deed as an image (today it is a stub).
- **Done when:** a check-in ends with the player's own photo on the card, and the collection count goes up.

### 4.2 Teach by doing
- Replace the four slides with a guided first check-in: the camera flies to the nearest shop, a single line says 走到这里，拍一张, the shutter is the only button, and the result explains rent and 声望 in the moment.
- Claiming and collecting rent are each taught the first time they become possible, one line each.
- Keep the slides as 玩法介绍 in settings.
- **Done when:** a new player completes a check-in with no screen of pure text.

### 4.3 A softer loss loop
- At 15 days the shop becomes 褪色 (faded) instead of released: it earns nothing and anyone may claim it, but the old owner can reclaim it at half price for 7 more days.
- The 45-second defend timer becomes a 10-minute window with no visible ticking seconds; show 小周正在路上 with a progress ring.
- **Done when:** no screen shows a seconds countdown, and a lapsed shop can be recovered.

### 4.4 A daily ritual and a stakes choice
- **今日路线:** three shops picked each morning within walking distance (one yours, one someone else's, one empty). Finishing all three gives a chance card.
- **加注 (raise):** before a take-over roll, the attacker may double the stake (lose twice the fee on failure, gain a level on success). The defender may answer once.
- **Done when:** the HUD shows today's route progress, and the dice screen offers one decision before the roll.

### 4.5 Other people on the map
- Shops with a note from the last 24 hours show a small speech mark on the pin.
- At near zoom, the newest note's first line appears beside the pin for a few seconds, one at a time.

---

## 5. Native build: foundations

### 5.1 Map (SwiftUI MapKit)
The project already uses SwiftUI MapKit: `RoamMapHomeView.swift:130` sets `.standard(elevation: .realistic)` and `NativeR2RouteReplay.swift:109` uses `MapCamera` (seen earlier in this session; re-check before starting).

- **View:** `Map(position: $cameraPosition)` with a dark, muted standard style and realistic elevation.
- **Pins:** `Annotation` views built in SwiftUI, one component with three zoom tiers (dot, pin, pin with sticker). Pick the tier from the camera distance reported by `onMapCameraChange`.
- **Clustering:** SwiftUI `Map` does not cluster annotations for you. Group same-type shops in code when the camera distance passes a threshold, as the prototype does (30 pt radius on screen).
- **Camera moves:** `mapCameraKeyframeAnimator` for the opening dive, the fly-to with a zoom-out bump mid-flight, and the slow orbit while a card is open. Use `MapCamera(centerCoordinate:distance:heading:pitch:)`.
- **Territory streets:** `MapPolyline` per owned street segment, neutral grey for others, white for yours.
- **You:** `UserAnnotation` with a heading cone.
- **Top safe area:** keep pins and labels out from under the clock and title by padding the map's content margins.
- **Gestures:** pinch, rotate and two-finger tilt come free with MapKit.

### 5.2 Material (DECISION NEEDED)
You asked for opaque pop-ups. Apple's 2026 citations praised Liquid Glass integration twice. My recommendation combines both:
- **Content surfaces stay opaque** as you asked: card, sheets, confirm pop-up, intro.
- **Floating controls use native Liquid Glass:** HUD chips, search bar, locate button, camera button, route bar. In SwiftUI this is `glassEffect` inside a `GlassEffectContainer` (iOS 26).
- With Reduce Transparency on, controls fall back to the opaque graphite.

### 5.3 Location
- Live updates through Core Location; ask for When In Use only, with a plain explanation first.
- **China coordinates:** Apple Maps in mainland China uses shifted coordinates (GCJ-02), while OSM shop data is WGS-84. Shop positions will be off by hundreds of metres unless converted. This must be tested on a real device in Shanghai before anything else.
- Reject locations flagged as simulated (`CLLocationSourceInformation.isSimulatedBySoftware`), and verify check-ins on the server with App Attest.

### 5.4 Data
- Shops, owners, visits, notes and deeds live on a server; the app caches the district around the player.
- The prototype's OSM extract and shop seed list are in `v12.html` in the sources folder.

---

## 6. Native build: components that move like water

One rule for all of them: motion is driven by springs that take the finger's velocity, and any animation can be grabbed and reversed mid-way.

**Springs.** The prototype's two curves, converted for SwiftUI:

| Name | Use | SwiftUI |
|---|---|---|
| Bouncy | Cards, pop-ups, pins, rewards | `.spring(response: 0.39, dampingFraction: 0.59)` |
| Snappy | Sheets, flips settling, HUD | `.spring(response: 0.31, dampingFraction: 0.93)` |

### 6.1 Shop card
- **Open:** grows out of the pin (a matched transition from the annotation), about 300 × 392 pt, tail on the pin.
- **Follow:** stays anchored to the pin's screen position while the camera moves.
- **Flip:** tap flips; a horizontal drag rotates the card with the finger (`rotation3DEffect`), and release settles to the nearer side with the drag velocity.
- **Close:** tap the map, tap ×, or drag down. It shrinks back into the pin and can be caught again before it lands.
- **Front, top to bottom:** type tag, photo with ownership pill and name, two numbers (cost and gain), colour-set line, one white pill button, flip hint.
- **Move the "why" forward:** one line of reason on the front (for example 付 7 城币 → +3 声望，解锁留言墙); the back keeps the detail.
- **Close button** at least 44 pt, and reachable: put it bottom-left of the card as well as top-right.

### 6.2 Sheets
- Native `.sheet` with `presentationDetents` (medium and large) and a real grabber.
- Solid graphite background, 40 pt top corners.
- Used for: my shop, a rival's shop detail, ledger, assets, reputation, season goals.

### 6.3 Confirm pop-up
- Centred, opaque, 40 pt corners, icon on top, title, one sentence, up to three rows, white pill, grey pill.
- Appears with the bouncy spring from 0.6 scale; the map dims but does not move.

### 6.4 Pins
- Pop in with the bouncy spring when they enter the screen; press scales to 0.93 and releases with a small overshoot.
- Neighbouring pins shift a few points away when a card opens, then return.
- Tapping empty map gives a faint ripple so the map never feels dead.
- Each type gets a glyph as well as a colour (cup, fork, book, glass, bread, bag, tower, tree, lane gate).

### 6.5 Camera
- Full screen, real camera feed (AVFoundation), 6:7 viewfinder with a thirds grid, 76 pt white shutter in thumb reach, the shop name at the top.
- Falls back to the photo library if camera permission is refused.

### 6.6 HUD
- Title, season goal pill with a progress ring, three chips (coins, shops, level with a reputation bar), search, locate, camera button.
- Minimum text 11 pt; all targets 44 pt.

### 6.7 Dice and deed reveal
- These two stay full-screen black, as you chose.
- The d20 is a real 3D object (SceneKit or RealityKit) that can be flicked; the result lands with a heavy haptic.

---

## 7. Feel and immersion

### 7.1 Haptics (Core Haptics)

| Moment | Pattern |
|---|---|
| Entering the 40 m range | Two soft taps |
| Shutter | One sharp tap |
| Check-in success | Tap, pause, rising buzz |
| Coin collect | A quick run of light ticks, one per coin |
| Card flip | One soft tap at the half-way point |
| Dice landing | One heavy thud |
| Colour set complete | Three rising taps and a long soft tail |
| Shop under attack | Two firm taps, repeated once |

Simple cases can use `.sensoryFeedback`; the coin run and set completion need `CHHapticEngine` patterns.

### 7.2 Sound
- A set of about ten short sounds matched to the haptics above, plus a quiet city ambience that follows the time of day.
- Respect the silent switch; add a sound toggle in settings.

### 7.3 Living map
- The map's tint follows the real time of day and weather in Shanghai (dawn, day, dusk, night, rain).
- Lit windows on 3D buildings at night; a few cars on main roads.
- Your streets glow faintly after you collect rent.

### 7.4 Outside the app
- **Live Activity and Dynamic Island:** the walking route (distance left, shop name) and the defend window (who is coming, time ring).
- **Widgets:** rent waiting to be collected; today's route; days left on your oldest shop.
- **Notifications:** one per shop per day at most, written in an encouraging voice.
- **Eyes-free walking:** haptic cues for turn, arrival and "a shop is 40 m away", so the phone can stay in a pocket.

---

## 8. Identity

- **Icons:** replace the Fluent 3D set with a custom set in one hand (coin, flag, dice, camera, crown, shield, star, hourglass, note, trophy, and the nine type glyphs).
- **Photos:** real user photos and deeds replace Wikimedia placeholders. Keep credits for any that remain.
- **One signature element:** the deed card (地契). It appears at check-in, in the collection, in sharing and on the App Store page.
- **App icon:** build it around the black prism from the wider 城瘾 identity, with the awning stripe.
- **Type:** SF Pro and PingFang for interface; SF Pro Rounded for numbers; one display weight for titles.
- **Voice:** short, warm, no jargon. A button keeps its name through a flow (拍照打卡 leads to 打卡成功).

---

## 9. Inclusivity and safety

### 9.1 Inclusivity (build in from stage 1)
- **VoiceOver:** every pin is an element ("转角奶茶，咖啡，小周的店，36 米，打卡付 7 城币"). A list view of nearby shops offers the same actions without the map.
- **Dynamic Type:** all text scales; cards grow taller and scroll at large sizes.
- **Differentiate Without Color:** type glyphs on pins, tags and set dots.
- **Reduce Motion:** camera cuts instead of flying; cards fade instead of flipping.
- **Reduce Transparency and Increase Contrast:** opaque controls, stronger edges.
- **Contrast:** secondary text at least 4.5:1 on its surface.
- **Settings at first launch:** offer text size, motion and sound choices before play begins.
- **Languages:** Simplified Chinese and English at launch.

### 9.2 Safety
- A reminder to look up when walking speed is detected with the screen on; the map dims while moving fast.
- No play prompts above cycling speed.
- Check-in range excludes roads; quiet hours at night.

### 9.3 Fairness and privacy
- A cap on shops per player, and a season reset that keeps deeds and titles but releases ownership.
- Other players appear by nickname only; a check-in shows "今天" and not a time.
- Shop owners can ask for removal; notes can be reported; photos are moderated.
- Server checks for location spoofing (section 5.3).

---

## 10. Order of work

| Stage | Work | Done when |
|---|---|---|
| 0 | **China map test.** On a real iPhone in Shanghai: 3D building coverage in Apple Maps, and whether shop coordinates need converting | We know whether MapKit alone is enough |
| 1 | **Prototype trials** of section 4 (deed, teach by doing, softer loss, daily route, raise) and fixes for HUD collisions and tap sizes | You approve or reject each of the five |
| 2 | **Native foundations:** map, pins with three tiers and glyphs, camera moves, location, VoiceOver list, Dynamic Type | You can walk, see shops and open a card on a device |
| 3 | **Components:** card (open, follow, flip, close), sheets, confirm pop-up, HUD, real camera | Every animation can be interrupted; all targets 44 pt |
| 4 | **Game loop on a server:** check-in, claim, rent, sets, reputation, goals, deed collection | Two phones can visit each other's shops |
| 5 | **Feel:** haptics, sound, coin physics, dice | Each moment in table 7.1 has its pattern |
| 6 | **Immersion:** time-of-day map, Live Activity, widgets, eyes-free cues | A walk can be finished with the phone in a pocket |
| 7 | **Identity:** custom icons, app icon, deed design, App Store assets | No borrowed assets remain |
| 8 | **Street test:** GPS drift, battery, one-handed use, sunlight, 10 testers for a week | Issues fixed; fairness numbers tuned |

Stages 2 and 3 carry the Interaction category; stages 5 to 7 carry Delight and Fun.

---

## 11. Unverified, and decisions needed from you

**Not verified**
- Apple Maps 3D building coverage in Shanghai.
- Whether shop coordinates need WGS-84 to GCJ-02 conversion (very likely).
- Performance of the prototype on a real phone; it was only measured on the simulator and a software renderer.
- Light mode after v17.
- The Swift file and line references above, since the project may have moved.
- I read award citations only; I have not used the winning apps or watched videos of them in motion.

**Decided on 2026-12-04**
- Liquid Glass on floating controls, opaque content surfaces (section 5.2): **approved**. Minimum iOS is therefore 26.
- Gameplay proposals 4.1 to 4.4: **approved**, and built into the prototype as v21 (artifact version 26). In the prototype, sharing a deed is still a stub and the dice raise is attacker-only. Proposal 4.5 (notes on the map) was not asked about and is still open.
- The economy numbers at the end of section 2.4: **keep as they are**.

**Decisions still needed**
1. Proposal 4.5: other people's notes shown on the map.
4. Whether other players' streets get a subtle per-player shade, since grey makes territory hard to read.
5. Minimum iOS version. Liquid Glass needs iOS 26.
6. Whether to keep the HTML prototype's light mode at all.

---

## Sources
- Apple Design Awards 2026: https://developer.apple.com/design/awards/
- Apple Design Awards 2025: https://developer.apple.com/design/awards/2025/
- Apple Design Awards 2024: https://developer.apple.com/design/awards/2024/
- Apple Design Awards 2023: https://developer.apple.com/design/awards/2023/
- Motion references you sent on X: rybinandy (2112514892813205801, 2113220009677701594, 2115772540723318882), jacobrodri_ (2093027445750263893), MiruDaws (2114116167015268522), 60fpsdesign (2116026519089037572), bilalgursen777 (2127767016107102455), CollectUI (2098230046334832710), jh3yy (2107166904188338534), 0lgaKo (2128556758574538918)
