# 城瘾 迷雾 (Mist): Game Design Document

Written 2026-12-05, updated the same day with your decisions. Design only; no prototype has been built for this document.

**Decided:** fog never comes back. A district is complete at 60%. Strangers' footprints and lamps may appear on the map. The mini-program comes first, reusing what it already has. Mist should feel more like a game, borrowing design patterns (not rules) from the City Monopoly prototype.

Mist and City Monopoly are two separate games. Nothing in this document adds ownership, rent, coins or take-overs to Mist, and nothing here changes Monopoly.

**How to read this.** Section 1 is the summary. Section 2 is what already exists (from a read of the code; nothing was run). Section 3 is the diagnosis: why the current game is not yet fun. Sections 4 to 11 are the design. Section 12 is the build order. Section 13 lists decisions, made and open. Section 13a is the version 2 core (narrow fog, loops, streets, riddles), which replaces parts of sections 5 and 6. Section 14 maps each proposal onto what the mini-program already has. Section 15 lists what Mist borrows from the Monopoly design. Apart from the decided items above, sections 4 to 15 are proposals until you approve them.

---

## 1. Summary

**What Mist is.** The city starts hidden under fog. Walking clears it. What you clear stays clear, and what you find inside it becomes your own record of the city.

**The problem today.** The fog mechanic works in both the mini-program and the iOS app, but fog alone is a progress bar. Reviewers say the same of Fog of World, the best-known app of this kind: repetitive and grindy over time. Mist currently gives a walker no reason to turn left instead of right, no goal for today's walk, and no city-wide number to grow.

**The design in one line.** Put things worth finding inside the fog, give every walk a shape (a lead, a few finds, an ending), and let the cleared map grow into a personal atlas, with no failure, no decay and no competition.

**Five additions that carry it:**
1. **微光 (glows):** you can see faint lights through the fog before you reach them, so the fog pulls you somewhere.
2. **线索 (leads):** each morning the cat guide sends three leads. A walk has a purpose before it starts.
3. **口袋 (pocket):** finds are picked up by walking past and looked at later, so the phone can stay in your hand or pocket.
4. **片区点亮 (district tiers) and a city percentage:** a number that grows, with the finish line set at 60% of a district so the last dead ends are optional.
5. **灯 (lamps) and 足迹 (footprints):** you see that other people were here and can leave something for them, without ranking anyone.

---

## 2. What exists today

From a read of the code on 2026-12-05. Sources: mini-program `~/chengyin-refs/chengyinhub-xcx/pages/roam/`, iOS `~/chein-g11` (branch `feature/import-ai-vr`), design notes in `~/chengyin-handoff/ORIGINAL-HANDOFF/workspace-documents/`. The mini-program helper files came from an older snapshot, so details there may be out of date.

### 2.1 Built and working
| Area | Mini-program | iOS app |
|---|---|---|
| Fog storage | Geohash-7 cells (about 153 m), saved on the phone and sent to the server | Same cells, sent to the same server endpoint |
| Fog drawing | Black overlay at 70% with circles cut out; each GPS point clears 55 m | Rasterised mask at 62%, day and night colours |
| What clears fog | Walking only, one reveal per 15 m moved | GPS fixes with accuracy of 80 m or better |
| Controls | 更多, a centre button (tap to pause, hold 3 s to end), 拍照 | 更多, start/pause/resume, finish flag, 拍照, plus 隐身 and 追踪 |
| Places | POIs within 3 km; passing within 55 m marks one "seen"; shop check-in within 130 m gives 探索值 | Same set |
| Rewards | 探索值, stamps, a shop-streak medal, a "城市点亮 N 格" medal, merchant coupon or task | Same set |
| AI | Guide lines at start, at 25 and 80 cells, and at the end; an AI route story at settlement | Same, plus an AI guide button |
| Settlement | Shops, 探索度 %, stamps, 探索值, medals, route story, stamp strip, route map, share. Time and distance are left off on purpose (your ruling) | A finish report |
| Social | Your position shared every 30 s, blurred to about 100 m; nearby walkers listed; say hello; view their walk; share to 广场, 朋友圈, 小红书 | 隐身, follow another walker, teams |

### 2.2 Designed but not built
- A city-wide 探索度 with one large number (your July design note, item D3).
- Choosing an area or a theme before a walk (items A2, A3).
- Trends and goals (items D4, D5).

### 2.3 Gaps and faults
- **No city percentage anywhere.** The "探索度 %" shown today only measures a 1.2 km square around where the walk started, capped at 99.
- **iOS shows only this walk's fog.** Past cells are not loaded, so the map looks unexplored every time. A second fog store exists in the code with sync turned off.
- **Map styles are saved but never applied on iOS.** The 白 / 黑 / 纸本 / 2077 picker has no effect.
- **Object cards are never awarded during a walk.** The collection list exists; nothing feeds it.
- **A conflict in the notes.** The July note says foreground location only; background location has since been built.
- **Not verified on a device.** The iOS repo's own audit says real-device and simulator checks are pending.

---

## 3. Diagnosis: why it is not fun yet

| What a walker asks | What the game answers today |
|---|---|
| Where should I go? | Nothing. Fog is the same in every direction. |
| What is today's walk for? | Nothing. A walk has a start button and an end button. |
| What did I get? | A cell count and a percentage of a square I can't see. |
| Why come back to a street I've cleared? | No reason. |
| Is anyone else out here? | A list of nearby walkers, outside the map. |
| How much of my city have I seen? | Not shown. |

**What other games teach** (from reviews; I have not played them):
- **Fog of World:** clearing fog is satisfying at first and grindy later. Fog needs content.
- **Pikmin Bloom:** no competition and no failure; finds queue up so nothing demands stopping; trails fade after a week so old streets matter again; players call it a diary.
- **CityStrides and Wandrer:** a percentage of your city is strongly motivating; the last few percent become a chore of dead ends.

---

## 4. Design pillars

Every later decision is checked against these.

1. **The fog hides something.** There is always a light in the fog worth walking toward.
2. **Every walk has a shape.** A reason to start, things found on the way, an ending worth seeing.
3. **Eyes up.** The game is played by walking. The screen is for the start, for pauses, and for the end.
4. **Nothing is lost.** No stamina, no decay of cleared fog, no failure, no streak that breaks.
5. **Other people are warmth, not rivals.** You see traces of them and leave traces for them. Nobody is ranked.
6. **It becomes yours.** The cleared map, the finds and the stories add up to a personal atlas of the city.

**What Mist never has:** ownership of places, rent, coins, dice, take-overs, timers that count down, leaderboards.

---

## 5. The core loop

### 5.1 Three verbs
- **走 (walk):** clears fog. Unchanged: 55 m around you, stored as geohash-7 cells.
- **找 (find):** walk into a glow to pick it up. No tap needed.
- **留 (leave):** at a place you like, leave a photo, a stamp or a lamp.

### 5.2 One walk, start to end
1. **Before:** the morning letter offers three leads (section 6.2). You pick one, or pick 随便走走 (just walk).
2. **Start:** the fog opens around you. The nearest glows show through the fog.
3. **Walking:** fog clears. Passing a glow gives a short haptic tick and drops the find in your pocket. The guide speaks rarely: at the start, at a find that matters, at a district tier, at the end.
4. **Pausing:** when you stop for 20 seconds or tap the pocket, the finds open one at a time.
5. **Ending:** the settlement shows what the city gave you: the newly cleared area filling in, each find, the city percentage going up, and the route story.
6. **After:** finds go to the atlas (section 8). The next morning's letter refers to what you found.

A walk of 15 minutes should give 2 to 4 finds and one moment worth showing someone.

---

## 6. Systems

### 6.1 微光 (glows): what the fog hides

A glow is a soft light visible through uncleared fog, within about 300 m. It tells you something is there, not what it is.

| Glow | What it is | How you get it | Exists today? |
|---|---|---|---|
| **店 (place)** | A shop, park, landmark or lane | Pass within 55 m: it is "seen" and outlined. Check in within 130 m: it lights in colour and gives 探索值 | Yes |
| **物 (object)** | A city object card: a doorplate, a street tree, a manhole cover pattern, a shop cat | Pass within 30 m. It drops into the pocket | The card collection exists; drops do not |
| **信 (signal)** | A rare find with no map marker, only a direction and a rough distance ("东北方向，约 200 米") | Follow the compass. Reaching it gives a story fragment about that spot | New |
| **灯 (lamp)** | A note or photo another walker left | Pass within 30 m | New (section 9) |

Rules:
- Glows never sit on roads, in private compounds or anywhere unsafe to stand.
- At most six glows show at once, the nearest first, so the fog never looks like a shopping map.
- Signals appear at most once per walk and never during the first five minutes.

### 6.2 线索 (leads): a reason for today's walk

Each morning the cat guide sends a letter with three leads, written in its dry voice. This is the "morning letter" direction already agreed for the AI companion. There is no stamina and no refill.

| Lead | Example | Done when |
|---|---|---|
| **雾边 (the edge)** | "安福路西头还是一片雾。那里好像有家书店。" | You clear 5 new cells there |
| **寻物 (the hunt)** | "听说这一带有三只店猫。" | You find 3 objects of that kind, over any number of walks |
| **奇遇 (the odd one)** | "傍晚以后，武康大楼背面会有点不一样。" | You are there at the stated time or weather |

- Leads never expire with a penalty. An unfinished lead is simply replaced by a new one after three days.
- Finishing a lead gives a stamp in the passport and one line from the guide. There is no daily streak. The rhythm shown is "这周走了 3 次" (walked 3 times this week), which cannot be broken.
- Choosing an area or a theme before a walk (your notes A2 and A3) becomes "pick a lead".

### 6.3 口袋 (pocket): finds without stopping

- Walking past a find picks it up with a haptic tick. Nothing needs tapping while you move.
- The pocket button shows a count. Opening it, or standing still for 20 seconds, reveals finds one at a time.
- Anything unopened is revealed at settlement.

This is the eyes-up rule made concrete. It replaces any moment where the game would ask you to stop and tap mid-stride.

### 6.4 片区 (districts) and the city percentage

- **Walkable cells only.** The percentage counts cells that contain a public street, path or park, so 100% is reachable and rivers, compounds and motorways don't count.
- **城市探索度:** one large number for the whole city (your note D3), growing with every walk. It replaces the current per-walk square.
- **District tiers.** Each 片区 has four:

| Tier | Share of the district's walkable cells | What you get |
|---|---|---|
| 初见 (first sight) | 10% | The district appears in your atlas |
| 熟客 (regular) | 35% | The district's stamp |
| 点亮 (lit) | 60% | The district counts as complete; its night layer unlocks (section 6.5) |
| 通透 (through and through) | 90% | A title for that district; nothing else depends on it |

- **Why 60%.** The reviews of CityStrides and Wandrer agree that the last stretch is a chore. Completion sits at 60%, and the rest is for people who enjoy it.
- Cleared fog never returns.

### 6.5 Layers: why a cleared street is worth walking again

Fog does not come back. Instead, the same street holds different finds at different times.

- **夜 (night):** after dusk a thin mist lies over lit districts, with its own objects and signals (neon, night stalls, lit windows).
- **雨 (rain):** on rainy days, a small set of rain-only objects.
- **季 (season):** a few finds per season (plane-tree leaves in autumn, osmanthus in September).

Layers only add. Nothing already found is hidden or removed.

### 6.6 向导 (the guide)

- The existing cat guide, with the dry voice already agreed. No hunger, mood or energy meters.
- It speaks at most five times per walk and never while you are crossing a road (it holds a line until you have slowed).
- It writes the morning letter, names what you found, and writes the route story at the end.
- It remembers preferences (you like bookshops; you walk in the evening) and uses them to choose leads.
- It never changes theme storylines; themes are a different mode.

---

## 7. Feel

No sound design for now, as you asked. Everything below is visual or haptic.

- **Fog parting:** the fog edge moves like breath on glass, easing outward as you walk, not popping cell by cell.
- **Glows:** a slow pulse, slightly brighter as you approach.
- **Haptics:** one soft tick for a find; two for a signal reached; a longer swell when a district tier is reached.
- **The compass:** when following a signal, a small arrow at the screen edge; it is the only thing that needs a glance.
- **Settlement:** the newly cleared area fills in with light along the route you walked, then finds appear one by one, then the city percentage counts up.
- **Map styles:** 黑, 白, 纸本 and 2077 stay as a setting and must actually apply (they don't today on iOS). In 纸本 the fog reads as ink wash.

---

## 8. What you keep: the atlas

- **地图 (your map):** every cell you have ever cleared, on both platforms. This requires the iOS app to load past cells.
- **护照 (passport):** district stamps and lead stamps.
- **图鉴 (collection):** object cards, grouped by kind and by district, with outlines for the ones not yet found.
- **足迹 (walks):** each walk with its route story and finds. Time and distance stay off the settlement, per your ruling; they can sit in the walk's detail for people who want them.
- **书房 (the study):** the agreed home for the collection, shared with the rest of 城瘾. Mist only feeds it.

**探索值** stays as experience, shown as an explorer title (for example 路人 → 街坊 → 向导 → 活地图). It is never spent, and it is not a currency.

---

## 9. Other people

All of this respects the existing 隐身 switch and the blur of positions to about 100 m.

- **足迹微光 (footprints):** for 24 hours, the routes of friends and of consenting nearby walkers show as faint lines inside your fog. They show that someone walked there, with no name unless it is a friend. The first and last 200 m of any route are never shown.
- **灯 (lamps):** leave a lamp with one line or one photo at a place. Others find it as a glow. You are told how many people passed your lamp, never who. A lamp lasts 30 days; anyone can report one.
- **同行 (walking together):** when a friend is within 30 m, the pair clears 80 m instead of 55 m and each receives the other's finds. An invitation works the way the invite card in Monopoly's prototype does (who is on the way, minutes left), with Mist's own look.
- **全城 (the city goal):** one shared weekly target, for example "这周全城一起点亮 50,000 格", with a small collective reward. No individual ranking.
- **Removed:** the per-person "%" comparison in the nearby list. It ranks people.

---

## 10. Safety, privacy and fairness

- **Eyes up:** no interaction is required while moving; finds are collected by proximity.
- **Speed:** above cycling speed, fog still clears but no finds are collected and the guide stays silent.
- **Placement:** no finds on roads, in private areas, or anywhere flagged unsafe; fewer finds late at night away from main streets.
- **Home:** nothing is shared within 200 m of where a walk starts or ends.
- **Location permission:** the notes and the build disagree (foreground only versus background). This needs one decision (section 13).
- **Cheating:** there is nothing to win, so only basic filters are needed: the existing accuracy and jump limits.
- **Shops:** a shop can ask to be removed from the POI list.
- **Money:** per your notes, Mist is free with no pass. Merchant coupons at check-in stay as they are.

---

## 11. Screens

Principles carried over from your rules: map first, buttons not swipes, less text with details on a tap, opaque pop-ups, native components for navigation and search.

| Screen | Contents | Change from today |
|---|---|---|
| **Morning letter** | The guide's letter with three leads; pick one or 随便走走 | New; replaces the planned area and theme pickers |
| **Walking** | Map with fog and glows; city percentage chip; pocket count; the existing three controls (更多, centre, 拍照) | Adds glows, pocket and the percentage; keeps the control trio |
| **Pocket** | Finds revealed one at a time, each with one line from the guide | New |
| **Settlement** | Route filling in with light, finds, lead result, city percentage rising, route story, share | Keeps today's content; replaces the per-walk square with the city number |
| **Atlas** | Map, passport, collection, walks | Gathers what exists into one place |
| **更多** | Nearby walkers, lamps I left, rules, settings | Drops the per-person % comparison |

The walking screen keeps the mini-program's bottom trio. Those three buttons belong to Mist and are not used in Monopoly.

---

## 12. Build order

Each stage is useful on its own and can be judged before the next.

| Stage | Work | Done when |
|---|---|---|
| 0 | **One city number:** define walkable cells and compute a city percentage on the server from the fog cells already stored; show it in the mini-program | The mini-program shows one city number that grows |
| 1 | **Glows and pocket:** place glows through fog; proximity pickup; pocket; settlement shows the city number rising | A walker can say why they turned a corner |
| 2 | **Leads and districts:** morning letter, three lead types, district tiers and stamps | A walk has a purpose before it starts |
| 3 | **Objects:** object-card drops with a first set of about 40 cards for one district; collection view with outlines | A 15-minute walk yields 2 to 4 finds |
| 4 | **People:** footprints, lamps, walking together, the weekly city goal | A walker sees that others were here |
| 5 | **Layers:** night first, then rain and season | A cleared district is worth an evening walk |
| 6 | **App catch-up:** load past fog on iOS, apply the map styles, then bring stages 1 to 5 across | The app matches the mini-program |

Stages 0 to 5 are built in the mini-program first, per your decision.

A playable HTML prototype makes sense after you approve stages 1 and 2 on paper. It should be its own page, not built on the Monopoly prototype.

**How we'll know it is fun:** more walks per person per week, more walks ended through the settlement screen and fewer abandoned, more finds opened, more routes shared, and more people returning in the second week.

---

## 13. Decisions

**Made on 2026-12-05**
1. Fog never comes back. Layers (night, rain, season) give the reason to return.
2. A district is complete at 60%.
3. Strangers' footprints and lamps may appear, with the position blur and the 200 m trim near where walks start and end.
4. Mini-program first; the app follows.

**Still open**
1. **探索值:** experience only, shown as a title, never spent? (My recommendation.)
2. **Objects and stickers:** the mini-program already gives a city sticker or a 今日城市签 after a check-in, and has stamps. I recommend that 物 (objects) extend that same collection so there is one collection, not two.
3. **Location:** foreground only, as the July note says, or background as built? Background lets pocket pickup work with the screen off.
4. **The "谁点亮了哪块" list** shows each nearby walker's percentage. Keep it, or show it without the numbers so nobody is ranked?
5. **The first district** for objects and leads. I suggest the 湖南路 / 武康路 area.
6. **Sound:** left out as you asked.

---

## 13a. Version 2 core (2026-12-05): the game is your route

**Why this replaces parts of sections 5 and 6.** The first prototype had almost no decisions: fog cleared by itself, finds were picked up by walking past, and leads were checklists. Other fog apps show where the play comes from. In Fog of World the fog band is narrow (roughly 5 m each side by one user's estimate), so every unwalked street still shows. In Squadrats, CityStrides and INTVL the decision is the route: which square to finish, which street to complete, which loop to close. Version 2 makes the route the game. You approved this direction, and you asked that animation and feedback carry the feel.

### The four mechanics

1. **Narrow fog.** Walking clears a band about 20 m wide along your path, not a 150 m cell. A street you have not walked stays fogged even when it is one block away.
2. **圈 (loops).** When your path closes on itself, the fog inside the loop clears at once. It works as scouting: every find inside becomes visible, and places inside are marked. The streets inside do not count as walked; you still choose which to go and get. Bigger loops reveal more and cost more walking.
3. **Streets as the unit of progress.** Each named street has its own progress, shown live while you are on it. Walking 90% of it completes the street, lights it up and gives its 路牌 (street sign) stamp. 城市探索度 is the share of all street length you have walked, and district tiers (10 / 35 / 60 / 90%) use the same measure. A 街块 (block) is one closed loop.
4. **谜 (riddles) in place of checklist leads.** The morning letter carries three riddles, all open at once, solved in any order. Each needs working out, not counting. Examples from the first district: "有条路，名字里藏着一个省。把它从头走到尾。" (湖南路); "绕着藏书最多的那栋楼走一圈。" (a loop around 上海图书馆); "找一条没有出口的弄堂，走到底。" (any dead-end lane). Each has one optional hint. Solving one gives a stamp.

Unchanged from before: fog never returns; 60% completes a district; the pocket; places and check-in; lamps and footprints; no coins, ownership, timers or ranking.

### Feedback rules

Every action gets an answer within a tenth of a second, and bigger actions get bigger answers.

| Action | Feedback |
|---|---|
| Each step | The fog edge eases open; a soft trail follows you; the current street's bar fills |
| Passing a find | Sparks at the spot, a tick, the find flies to the pocket, the pocket number bumps; quick pickups chain into ×2, ×3 |
| Completing a street | A light runs the length of the street; its sign stamp slams onto the screen; a longer haptic |
| Closing a loop | The camera pulls back to show the loop; light floods inward from its edge; each find inside pings into view one after another; a small screen shake |
| Solving a riddle | The stamp slams down with an ink ring; the guide says one line |
| District tier | A banner and confetti at 点亮 |
| Idle | The fog drifts slowly; lights breathe |

### What this needs from the real mini-program

- **Finer fog storage.** Today fog is stored as 153 m cells. Version 2 needs the walked path itself, or walked street segments, stored per player. The mini-program already keeps a simplified track per walk (up to 600 points), which is a starting point.
- **Snapping to streets.** City GPS drifts by 10 to 20 m, enough to jump between parallel lanes. Street progress needs each position matched to the nearest street within about 25 m.
- **Street data.** A list of public streets with names and lengths for each city.
- **Loop detection** can run on the phone from the current walk's track.

---

## 14. Mini-program first: reuse map

The mini-program's roam page is large (about 6,000 lines of logic and 1,100 of markup) and already holds most of the surfaces this design needs. The rule: extend an existing piece wherever one fits; add a new one only where the table says so.

| Proposal | Existing piece to extend | New work |
|---|---|---|
| 微光 (glows) | POI markers; the "本地足迹边缘" highlight that already marks one edge of your past footprints; the fog canvas | Draw a soft light through the fog canvas for up to six nearby finds |
| Guide lines for finds | The top prompt stack, which already shows one message at a time by priority; the AI line coordinator behind the `roamNpcEvent` flag | Add find and tier messages at a set priority in that stack |
| 线索 (morning letter) | The 漫游护照 home with its stat row and cards | One letter card on that home; three lead types on the server |
| 口袋 (pocket) | The bottom stat card (numbers already count up); the floating photo card used during shop check-in; the "打卡之后" sheet | A pocket count in the stat card; reuse the after-check-in sheet to reveal finds |
| City percentage | The middle stat "地盘"; the passport's four readings; the server's fog cell table | Server-side walkable-cell list and a city total; swap the per-walk square for the city number |
| District tiers | The milestone badge screen (B5); passport stamps | Tier thresholds per 片区 |
| 物 (objects) | City stickers, 今日城市签 and stamps given after check-in | Let them also drop by walking past; outlines for ones not yet found |
| 信 (signals) | The compass; the prompt stack | A direction-and-distance hint with no map marker |
| 足迹 (footprints) | Location sharing every 30 s, blurred; the nearby-walkers layer; the track trimming used when sharing | Draw recent routes as faint lines in the fog for 24 hours |
| 灯 (lamps) | The "who checked in here" avatars on shop cards; the share sheet's visibility levels | A lamp record on the server; a lamp glow on the map |
| 同行 (walking together) | 地图组队 (map teams) | Wider reveal when teammates are within 30 m; shared finds |
| 全城 goal | The official-events layer that already overlays a walk | One weekly city event |
| Layers | The official-events layer; the day and night fog colours | Night, rain and season find sets |
| Settlement | The settlement screen (shops, 探索度, stamps, 探索值, medals, route story, share) | Route fills in with light; city number counts up; finds listed |

**Your earlier rulings that stay in force**
- No time or distance on the settlement.
- Fog drawing can be switched off in settings; footprints still record.
- A check-in that is too far away shows a disabled button and the distance left, never a failure.
- Demo seed points are labelled as demo.
- Only one top prompt shows at a time.
- The bottom bar stays 更多, the centre button and 拍照.

**Mini-program limits to design within**
- Fog is a canvas over WeChat's map, so glows and footprints are drawn on that canvas, not as map styling. The custom map style is off because of its monthly cost.
- No 3D camera moves; the map stays flat.
- Haptics are limited to WeChat's short and long vibrations.
- Package size is limited, so the first object set should be small and loaded from the server.

---

## 15. Shared design language with City Monopoly

You said the mini-program lacks game feel and that you like the Monopoly prototype's design. Mist can borrow its patterns. It borrows no rules: no ownership, rent, coins or dice.

**From Monopoly into Mist**

| Monopoly pattern | Use in Mist |
|---|---|
| A card that stands on its pin and flips when tapped | A place or find opens as a card on its spot: front shows the photo, name and one number; the back tells its story |
| Colour means type, with a glyph as well as a colour | Glows and collection cards are coloured by kind (place type, object kind), never by owner |
| Pins change with zoom: dots far away, pins close up | Same for glows and found places |
| One "today" chip that opens a small pop-up | Today's lead, the city percentage and the collection sit behind one chip, keeping the map clear |
| Less text on screen; details pop up on a tap | Every Mist screen follows this |
| The check-in photo becomes a deed that flies into a collection | A find flies into the pocket; an opened find lands in the collection, with outlines for the ones still missing |
| Teach by doing: a three-step bar instead of intro slides | The first walk teaches walking, finding and leaving in three steps |
| Tips in the system style: icon, title, one line, close | Same, shown through the existing prompt stack |
| Solid graphite pop-ups; white pill for the action, grey pill for the other choice; round × top-left | The mini-program's black sheets already match; align the buttons and spacing |
| Invitation that expands into a card with a mini map of who is on the way | The invitation for 同行 |
| Count-up numbers, springy button presses, confetti for a big moment | City percentage, tier reached, lead finished |
| A switch to hide your status on the map | Already exists in Mist as location sharing and 隐身; keep the wording consistent between the two games |
| Friends: requests, add, who came by | "谁路过你的灯" uses the same list pattern |

**From Mist into Monopoly** (optional, later)
- The settlement and share card as the end of a Monopoly session.
- The top prompt stack, so banners never overlap.
- The first-find ritual card, for a first claimed shop.

**What stays different on purpose**
- Mist is calm: no countdowns, no red alerts, no rivals.
- Mist keeps its own bottom bar (更多, centre button, 拍照); Monopoly keeps its single camera button.
- Mist's fog and glows are its own look; Monopoly has no fog.

---

## Sources

Existing game: a code read of the mini-program roam page, the iOS roam files and your design notes (城瘾Questify_自由漫游模式_UIUX设计指导书_2026-07-03, 自由漫游roam_现状差距与外科改造清单_2026-07-13).

Reference games, from reviews:
- Fog of World: https://play.google.com/store/apps/details?id=com.ollix.fogofworld and https://iphone.appstorm.net/reviews/games-reviews/fog-of-world-discover-your-world/
- Pikmin Bloom: https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/PikminBloom , https://www.nintendojo.com/reviews/pikmin-bloom , https://magazine.weverse.io/article/view/1334?lang=en , https://www.engadget.com/pikmin-bloom-has-been-helping-me-meet-my-outdoor-walking-goals-for-years-000025214.html , https://ixd.prattsi.org/2026/02/design-critique-pikmin-bloom-iphone-app/
- Wandrer and CityStrides: https://www.dcrainmaker.com/2020/12/reviews-wandrer-tracks.html , https://www.teesche.com/everysinglestreet , https://runningwithrock.com/city-strides/
