# Research A: Design study of location-based games (for a WeChat mini-program city-orienteering story game)

How this was researched: WebSearch result snippets, cross-checked across outlets. WebFetch could not reach minecraft.net, techcrunch.com or zombiesrungame.com from the research environment, so claims credited to those primary pages come through secondary coverage that quotes them. Anything marked **[uncertain]** has only community or single-source support.

---

## 1. Pokémon GO (Niantic 2016; owned by Scopely since 2025)

**Core loop.** You walk, find Pokémon spawns, catch them, collect and evolve them, and spin PokéStops for items. Gyms and raids add co-op and team play. Niantic's three design pillars are "exploration and discovery of new places, exercise, and social interaction" ([Business Insider](https://www.businessinsider.in/The-CEO-behind-Pokemon-Go-explains-why-its-become-such-a-phenomenon/articleshow/53161927.cms); a Niantic GDC Summer 2020 panel restated them, per [MassivelyOP](https://massivelyop.com/2020/08/07/gdc-summer-2020-pokemon-gos-niantic-offers-augmented-reality-design-advice/)).

**How location is used.**
- *Where POIs come from.* Ingress portals seeded PokéStops and Gyms. Portals with heavy Ingress activity became Gyms and less active ones became PokéStops ([GamesRadar](https://www.gamesradar.com/why-your-local-church-and-water-towers-are-pokemon-go-gyms-and-pokestops); [Vice](https://develop.vice.com/en/article/what-pokemon-go-owes-ingress/)). Spawn habitats used a different dataset ([Inverse, Hanke](https://inverse.com/article/28485-pokemon-go-secret-history-google-maps-ingress-john-hanke-updates)). New POIs now come from players through **Niantic Wayfarer**. Players at level 35 or above can nominate, edit and review Wayspots ([Pokémon GO Hub](https://pokemongohub.net/post/news/pokemon-go-lowers-wayfarer-requirement-to-level-35/)). The criteria are a "great place for exploration", "for exercise" or "to be social", and "eligibility alone isn't sufficient" for acceptance ([Wayfarer eligibility criteria](https://niantic.helpshift.com/hc/en/21-wayfarer/faq/2770-eligibility-criteria/)). Not every accepted Wayspot appears in game. The usual reason is that it is "too close to existing PokéStops or Gyms" ([Wayfarer forum](https://community.wayfarer.nianticlabs.com/t/wayspot-was-accepted-but-does-not-appear-in-games-despite-distance-from-other-wayspots/115278)).
- *S2 cells.* **[uncertain: community reverse-engineering, not official]** Density is said to be limited to one PokéStop or Gym per level-17 S2 cell (about 20 m on a side up to roughly 300 m in practice), with Gym counts set per level-14 cell. Community S2 tools exist (e.g. [pogo-s2](https://github.com/AlfonsoML-s/pogo-s2)). Niantic's public wording only says "too close" (above).
- *Interaction radius.* In 2020 Niantic doubled it from 40 m to 80 m for social distancing. In 2021 it went back to 40 m in the US and NZ, then returned to 80 m worldwide after a community boycott. Niantic admitted the change was "not handled well" ([Pokémon GO task-force update](https://pokemongo.com/en/news/sep-taskforce-update); [PocketGamer.biz](https://www.pocketgamer.biz/niantic-restores-80-metre-interaction-radius-in-pokemon-go); [TechCrunch](https://techcrunch.com/2021/08/26/after-community-backlash-pokemon-go-reinstates-a-covid-safety-and-accessibility-feature/)).
- *Anti-cheat.* A three-strike policy has been in place since July 2018. Spoofing, modified clients and bots are named offenses. Strike 1 is a warning plus about 7 days of restrictions (rare spawns hidden, no EX Raid invites). Strike 2 is a 30-day suspension. Strike 3 is a permanent ban. Some offenses lead straight to termination ([Niantic Help](https://niantic.helpshift.com/hc/faq/39-three-strike-discipline-policy); [TechCrunch](https://techcrunch.com/2018/07/20/niantic-explains-how-and-why-it-bans-players-in-pokemon-go)).
- *Indoor and urban accuracy.* Niantic's own guide warns that "when playing in urban areas with lots of tall buildings, your GPS may drift or jump" ([Niantic GPS troubleshooting](https://niantic.helpshift.com/hc/en/6-pokemon-go/faq/2520-gps-troubleshooting-guide/)). Drift indoors can even hatch eggs while the player sits still ([Automaton](https://automaton-media.com/en/?p=1974)). Expect false positives on speed and distance.

**Session length.** Niantic does not publish this. **[uncertain]** Sessions are typically a few minutes of spinning and catching, plus fixed 3-hour Community Day blocks (below).

**Safety design.**
- A splash screen at launch tells players to be aware of their surroundings ([Bulbapedia safety](https://bulbapedia.bulbagarden.net/wiki/Walkthrough:Pok%C3%A9mon_GO/Safety)).
- From November 2016, gameplay was disabled at driving speed, roughly >30 mph by reports, including for passengers ([Nintendo Life](https://www.nintendolife.com/news/2016/10/new_pokemon_go_update_appears_to_disable_spawns_and_sightings_when_travelling_at_high_speed); [Android Authority](https://www.androidauthority.com/pokemon-go-update-moving-vehicles-723007)).
- A "You're going too fast!" pop-up asks the player to confirm they are a passenger ([Digital Trends](https://digitaltrends.com/gaming/pokemon-go-driving-message/)).
- Wayfarer's original goal was pedestrian-safe POIs: "places that are pedestrian-safe" ([GamesRadar](https://www.gamesradar.com/why-your-local-church-and-water-towers-are-pokemon-go-gyms-and-pokestops)).

**Play with the phone in your pocket.** **Adventure Sync** (October/November 2018) counts walking distance through Apple Health or Google Fit while the app is closed. It is opt-in, hatches eggs, earns buddy candy, and sends a weekly summary ([Niantic](https://nianticlabs.com/news/adventuresync); [Engadget](https://www.engadget.com/2018-11-01-pokemon-go-adventure-sync-apple-health-googlefit.html)). Pokémon GO Plus is the hardware equivalent.

**Audio vs screen.** The game is screen-first. Audio is only ambience.

**Social and co-op.**
- *Raids* and *Community Day*: a monthly 3-hour event with boosted spawns of one Pokémon and an exclusive move. It ran 6 hours from April 2020 to March 2022 and went back to 3 hours in April 2022 ([Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/Community_Day)). Niantic's stated reason for shortening it was not wanting players playing from the couch ([GamesRadar](https://www.gamesradar.com/uk/pokemon-go-community-day-changes-were-introduced-because-niantic-doesnt-want-you-playing-from-your-couch/)).
- *Remote Raid Passes* (2020, pandemic). From April 6, 2023 the price rose from 100 to 195 coins and use was capped at 5 per day. Niantic said remote passes "have come to dominate the experience… in a way we never intended", which led to boycott calls ([TechCrunch](https://techcrunch.com/2023/03/30/pokemon-go-will-raise-the-price-of-remote-raid-passes); [GameSpot](https://www.gamespot.com/articles/niantic-raises-prices-of-pokemon-go-remote-raid-passes-implements-daily-limit/1100-6512867/)).
- *Campfire*: a separate social and meetup app. It started with Ingress, rolled out to PoGO in 2022 and went global in June 2023 with "Team Up" for raids ([Niantic](https://nianticlabs.com/news/campfiregloballaunch/); [TechCrunch](https://techcrunch.com/2022/06/30/niantics-campfire-social-ar-app-rolls-out-for-pokemon-go-players)). Chat lives outside the game, which some outlets read as a way to keep the game family-friendly ([TechRadar](https://techradar.com/news/organizing-your-pokemon-go-meet-ups-just-got-easier-with-the-official-companion-app)).

**Monetization.** Free-to-play with coins: items, Remote Raid passes and event tickets. Lifetime spending was about $8.5B when Scopely bought the games business for $3.5B in March 2025. PoGO made up about 95% of Niantic games revenue ([PocketGamer.biz](https://www.pocketgamer.biz/scopely-acquires-pokmon-go-developer-niantics-games-business-in-35bn-deal); [TechCrunch](https://techcrunch.com/2025/03/12/pokemon-go-maker-niantic-is-selling-its-games-division-to-scopely-for-3-5b)). Lifetime revenue passed $9B by the 10th anniversary ([PocketGamer.biz](https://www.pocketgamer.biz/pokemon-go-celebrates-10th-anniversary-with-over-9bn-in-revenue/)). AppMagic puts 2024 at about $544M against a 2021 peak of about $909M ([hartware](https://www.hartware.de/?p=332336); third-party estimates).

**Retention mechanics.** Collection (Pokédex), daily streaks, research tasks, monthly fixed-time events, raids that need a group, egg distance goals, buddies and seasons.

**Steal for a WeChat city-orienteering story game.**
- Use an 80 m tap radius and nothing below 40 m. Phone GPS is too noisy in Chinese urban canyons.
- Use a WeChat speed lock: if the speed from `wx.onLocationChange` exceeds about 25 km/h, pause story triggers and show a "Passenger?" confirmation. Never reward distance covered in a vehicle.
- Keep a spacing rule between POIs, like the S2 L17 rule. Use S2 or geohash cells in the backend for density caps and server-side checks.
- Follow the three-strike ladder: soft-restrict first (hide rare rewards), then suspend, then ban. Never ban on the first teleport.
- Run the curated POI queue as UGC with peer review, using Wayfarer-style criteria (explore / exercise / social, pedestrian-safe, publicly accessible).
- Use a fixed monthly "城市日" event with 3-hour windows. Keep remote participation limited so it cannot replace being on site.

---

## 2. Ingress (Niantic/Google 2012-13; now Ingress Prime, kept by Niantic Spatial)

**Core loop.** Players join one of two factions, Enlightened or Resistance. They hack portals at real landmarks for items, deploy resonators to capture portals, link portals, and close triangles into **control fields** scored in "Mind Units" by the population underneath ([Wikipedia](https://en.wikipedia.org/wiki/Ingress_(video_game)); [Ingress Initial Briefing](https://support.ingress.com/hc/en-us/articles/41140308463131-Initial-Briefing)). Link range scales with portal level.

**How location is used.** Portals are "significant man-made landmarks such as public art, memorials, notable buildings" ([Wikipedia](https://en.wikipedia.org/wiki/Ingress_(video_game))). They were first player-submitted, then reviewed by crowds through Operation Portal Recon (OPR), the predecessor of Wayfarer. OPR's first week added about 64,000 portals ([Pokémon GO Hub](https://pokemongohub.net/post/news/opr-activity-surges-new-wave-poke-stop-gym-changes-expected/); [TechCrunch via Google cache](https://www.google.com.hk/amp/s/techcrunch.com/2016/11/17/niantics-invite-only-portal-recon-tool-lets-players-vote-new-real-world-locations-into-ingress/amp/)). This portal set later became the PoGO map, which makes it the best-documented case of **one UGC POI dataset reused across products**. The interaction radius is commonly cited as about 40 m **[uncertain: no official page found]**. Ingress follows Niantic's three-strike policy, and Niantic Spatial publishes the same ladder for its titles ([Niantic Spatial help](https://nianticspatial.helpshift.com/hc/en/4-peridot/faq/718-three-strike-discipline-policy)).

**Session, safety, audio.** Map-focused and screen-first. Large fields need days of planning and coordinated "ops" across many players. Safety follows the Niantic pattern (surroundings warning, speed limits).

**Social.** Faction identity gives strong out-of-game coordination. Campfire began as an Ingress beta ([TechCrunch](https://techcrunch.com/2022/06/30/niantics-campfire-social-ar-app-rolls-out-for-pokemon-go-players)). There are also live "anomaly" events where the outcome feeds the ongoing story.

**Monetization and ownership.** A light free-to-play store. Ingress Prime and Peridot stayed with Niantic Spatial after the Scopely sale ([Niantic blog](https://nianticlabs.com/blog/niantic-next-chapter); [TechCrunch](https://techcrunch.com/2025/03/12/pokemon-go-maker-niantic-is-selling-its-games-division-to-scopely-for-3-5b)).

**Steal.**
- Treat the POI database as the long-term asset. Build it once with crowd review and reuse it across seasons and story themes. This matches the repo's own "reuse existing engine with new content" rule.
- Give players teams or factions and regional leaderboards over areas (e.g. districts lit up by completed routes), plus a story whose ending responds to what players do ("global ARG outcome").

---

## 3. Harry Potter: Wizards Unite (Niantic + WB Games, June 2019 – Jan 31, 2022) [DEAD]

**Core loop.** A PoGO-style map. Players trace spell glyphs on "Traces" to collect "Foundables". Inns (energy), Greenhouses (potion ingredients) and Fortresses (co-op AR battles) replace PokéStops and Gyms. It was more story-driven than PoGO's sandbox ([PhoneArena](https://www.phonearena.com/news/harry-potter-wizards-unite-shutting-down_id136152)).

**Location.** It used the same Niantic POI base (Wayspots). During COVID, Niantic spawned more Traces and ingredients, put Spell Energy on the map and improved potion effects so the game could be played at home ([GameRant](https://gamerant.com/harry-potter-wizards-unite-changes-play-home/)).

**Shutdown.**
- Announced November 2, 2021. Removed from stores on December 6, 2021. Servers closed January 31, 2022. No refunds. Niantic said "millions" played and "We'll take all of the learnings… into our other projects", but gave no reason ([TechCrunch](https://techcrunch.com/2021/11/02/harry-potter-wizards-unite-shut-down-niantic/); [GameSpot](https://www.gamespot.com/articles/harry-potter-wizards-unite-is-shutting-down/1100-6497637/); [PocketGamer.biz](https://www.pocketgamer.biz/news/77466/harry-potter-wizards-unite-shutting-down-on-31-january-2022/)).
- Data and analysis:
  - Sensor Tower forecast $400–500M for year one. Actual 2019 revenue was about $23M ([TechCrunch](https://techcrunch.com/2020/01/13/building-long-tail-success-after-a-breakout-game/)), about $12M in the first month ([PocketGamer.biz](https://www.pocketgamer.biz/harry-potter-wizards-unite-generates-12-million-in-revenue-in-its-first-month)), and about $40M over its lifetime against PoGO's $1B+/year ([PhoneArena](https://www.phonearena.com/news/harry-potter-wizards-unite-shutting-down_id136152)).
  - 2021 installs were about 739K in 10 months, down 57% year on year (reported in TechCrunch coverage, as summarized above).
- John Hanke later said "I don't think the audience will tolerate a mediocre game" ([SI Videogames](https://videogames.si.com/news/harry-potter-wizards-unite-shut-down-reason)). Analysts saw it as "more of a Pokémon GO clone than a true Harry Potter experience" that "failed on most parameters" ([PocketGamer.biz](https://www.pocketgamer.biz/comment-and-opinion/76443/harry-potter-wizards-unite-failed-magic/)).
- COVID hurt a game built around walking and co-op, but **COVID was not the official reason**. The officially stated cause is none. The real causes are inferred: weak engagement and revenue, a complex UI with a reskinned loop, and IP that did not fit "collect them all" as well as Pokémon.

**Steal (lessons).**
- A strong IP does not save a loop that copies another game. The story has to *change* what you do at a place, not just reskin the collection.
- Have a remote/at-home fallback ready *before* a disruption, and keep it as a temporary mode.
- Too many currencies and energy systems drive away casual walkers. Keep it to one currency.

---

## 4. Minecraft Earth (Mojang/Microsoft, early access Oct–Nov 2019 – June 30, 2021) [DEAD]

**Core loop.** Tap "tappables" (blocks, chests, mobs) on the map to collect resources. Build on tabletop AR "buildplates", then play them life-size. "Adventures" were life-size AR survival encounters at real locations ([Windows Central](https://www.windowscentral.com/how-minecraft-earth-gameplay-works); [TechCrunch](https://techcrunch.com/2019/05/17/minecraft-earth-makes-the-whole-real-world-your-very-own-blocky-realm)).

**Location and tech.** It used OpenStreetMap map data. Azure Spatial Anchors gave persistent shared AR, and PlayFab hosted the backend ([Microsoft UK Stories](https://ukstories.microsoft.com/features/beyond-the-blocks-how-the-latest-technology-made-minecraft-earth-a-reality/)). Tappable reach was cited as up to about 70 m **[uncertain: wiki]** ([Minecraft wiki](https://minecraft.fandom.com/wiki/Minecraft_Earth:Minecraft_Earth)). Adventures were generated from OSM data rather than hand-placed POIs, which let it scale with no UGC queue.

**Shutdown (official).** Mojang announced on January 5, 2021 that it would end June 30, 2021. It said the core features, "free movement and collaborative play", had become "near impossible in the current global situation" (COVID). Real-money purchases were removed. Purchasers got free Bedrock Minecraft, unused rubies became Minecoins, and data was deleted on July 1 ([minecraft.net post](https://www.minecraft.net/en-us/article/minecraft-earth-coming-end), quoted by [GameSpot](https://gamespot.com/articles/minecraft-earth-shutting-down-citing-coronavirus-pandemic/1100-6485894/), [GeekWire](https://www.geekwire.com/2021/microsoft-owned-mojang-studios-shutting-ar-powered-minecraft-earth-game-june/) and [PC Gamer](https://www.pcgamer.com/minecraft-earth-is-closing-in-june)). **[uncertain/analysis]** It also never left "early access", and heavy AR sessions drained batteries and were awkward on the street.

**Steal (lessons).**
- Don't make AR camera mode the core action. Make it an optional flourish, because it is a battery, safety and accessibility cost.
- OSM-derived procedural content scales to every city on day one. Use it as a baseline layer under curated story POIs.
- Plan a shutdown and fallback path: currency conversion, data export, an offline mode.

---

## 5. Pikmin Bloom (Niantic + Nintendo, Oct 26, 2021; Scopely since 2025)

**Core loop.** Walking (steps) grows Pikmin seedlings. Feeding nectar makes flowers bloom and yields petals. Planting petals while walking paints flowers on the map. Squads attack mushrooms (up to 30 players together) for fruit. Expeditions bring back postcards. A "lifelog" diary collects the day's photo and notes ([Nintendo](https://www.nintendo.com/au/games/mobile/pikmin-bloom/); [Pikmin wiki](https://www.pikminwiki.com/Pb); [RIT Reporter review](https://reporter.rit.edu/6526/tech/game-review-pikmin-bloom/)).

**Location.** Mostly step-based, with low dependence on POIs (mushrooms and fruit at Wayspots). Distance counts while the app is closed through HealthKit ([App Store](https://apps.apple.com/us/app/-/id1556357398)). It is designed as a "walking companion" that "doesn't require a lot of your attention while you're walking around" ([RIT Reporter](https://reporter.rit.edu/6526/tech/game-review-pikmin-bloom/); [Engadget](https://www.engadget.com/pikmin-bloom-has-been-helping-me-meet-my-outdoor-walking-goals-for-years-000025214.html)).

**Session and safety.** Short check-ins, with the phone in your pocket most of the time. That is safety by design: there is little reason to look at the screen while crossing a road.

**Social.** Mushroom co-op, friends' flower trails, community walk events (e.g. "party walk", [pikminbloom.com](https://pikminbloom.com/news/june24-partywalk)).

**Monetization.** Free-to-play plus a web shop. It earned $36.1M net on the major stores in year 5, its best year so far ([PocketGamer.biz](https://www.pocketgamer.biz/pikmin-bloom-blossoms-in-fifth-year-with-record-36m/)). It is small but grows slowly and steadily, which shows a low-intensity walking game can last a long time.

**Steal.**
- Leave a visible trace of your route (flowers or ink) on the city map. Use a WeChat map polyline as the "my city diary", shareable as an image to Moments.
- End each day with a lifelog card (photo + note + route) for WeChat sharing.
- Make it pocket-first: count steps through `wx.getWeRunData` (WeRun) so progress continues with the mini-program closed. **[note: WeRun gives daily steps only, not real-time]**

---

## 6. Zombies, Run! (Six to Start + Naomi Alderman, 2012)

**Core loop.** You run with music. Between songs, radio-drama story clips play, featuring you as "Runner 5". Supplies are collected automatically while you run and are spent afterwards in a **base-builder** meta-game. Upgrading the base can unlock story events ([Wikipedia](https://en.wikipedia.org/wiki/Zombies,_Run!); [Base Builder support](https://support.zombiesrungame.com/hc/en-us/articles/4421007214353-Base-Builder)).

**Audio first, phone in pocket.**
- Hon's stated aim was to rely on audio so runners would not have to look at their phones ([Barclays Games Hub talk](https://games.barclays/resource-hub/games/games-innovation/using-game-audio-to-its-full-potential)). The studio calls the audio story "our main attraction… central to our production" ([ten years of ZR](https://blog.zombiesrungame.com/2022/03/30/ten-years-of-zombies-run/)).
- Roles are split: Alderman has control of the story and Hon of the game design ([List interview](https://list.co.uk/news/interview-zombies-run-creator-adrian-hon-13225)).
- **No GPS-precise POIs at all.** Location is used only for distance and pace, so the game works in any city with no content pipeline. This is the key scaling insight.

**Mission length and pacing.**
- A story mission lasts about 30 minutes, set by how many songs play between clips. iOS once let players stretch a mission to about 1 hour by adding songs ([fan wiki](https://zombiesrun.fandom.com/wiki/Player%27s_Guide?oldid=5273); [ZR tips](https://zombiesrungame.com/news/tips-for-running)).
- After a mission ends, **Radio Mode** fills the remaining run with DJ chatter ([ZR tips](https://zombiesrungame.com/news/tips-for-running)).
- Story clips play on a time/distance cadence, not at places.
- **Zombie chases** (optional, GPS): you must speed up for a short stretch (Wikipedia says ≥10% faster; a review says about 20% for about a minute) or drop supplies. This works as disguised interval training ([Wikipedia](https://en.wikipedia.org/wiki/Zombies,_Run!); [Gamezebo](https://www.gamezebo.com/reviews/zombies-run-review/)).

**No-GPS / treadmill.** "If you're on a treadmill, then switch to Step Counter". The accelerometer tracks the phone in a pocket or armband ([ZR tips](https://zombiesrungame.com/news/tips-for-running)). Chases are tuned or disabled when GPS is off.

**Monetization and scale.** Paid at launch, free-to-play plus subscription from v4.0 in 2015 ($3.99/mo, $19.99/yr at the time) ([Android Police](https://www.androidpolice.com/2015/05/15/new-zombies-run-v4-0-shifts-to-free-to-play-subscription-model-offers-legacy-users-some-perks/); [Hon on subscription success](https://mssv.net/2016/06/08/how-we-made-an-app-store-subscription-success/)). Free users are capped at 10 supplies per run ([support](https://support.zombiesrungame.com/hc/en-us/articles/4421007214353-Base-Builder)). Reported figures: about 8.5M downloads, about 300K MAU, about 50K paying ([PocketGamer.biz](https://www.pocketgamer.biz/the-slow-steady-progress-of-zombies-run)). Six to Start was acquired by OliveX in 2022 and later had redundancies ([PocketGamer.biz](https://www.pocketgamer.biz/redundancies-at-zombies-run-and-marvel-move-developer-six-to-start)). **[uncertain]** A zombiesrungame.com news header says Naomi Alderman "has acquired Zombies, Run!". I could not fetch the date or terms.

**Retention.** Seasons of episodic story (hundreds of missions), character attachment, cliffhangers, base progress, virtual races.

**Steal.**
- Make the narration audio, with the screen optional. Use `wx.getBackgroundAudioManager` so story clips keep playing with the screen locked. Play each chapter as a 1–3 min clip between "walk legs".
- Make a full route a "mission" of about 20–40 min. After the final story beat, an ambient "city radio" mode keeps people company.
- Add an optional "chase" beat: "you're being followed, walk faster for 60 s". Make it speed-capped (walking pace only, never running across streets), with a safety opt-out.
- Use a supply → base meta-game to turn steps into a persistent reward hub (e.g. unlocking rooms of a story HQ / 侦探社).
- Give a no-GPS fallback: indoor or rainy-day "listen mode" driven by WeRun steps or time only.

---

## 7. The Walk (Six to Start + Naomi Alderman, Dec 11, 2013; NHS/Department of Health funded)

**Core loop.** A conspiracy thriller begins with a bomb at Inverness station, and "Walker" must carry a package on foot to Edinburgh. Steps move you along a fictional map, and each distance milestone unlocks the next audio episode ([PocketGamer](https://www.pocketgamer.co.uk/the-walk/walk-all-the-way-to-scotland-with-six-to-starts-nhs-funded-fitness-game-the-walk/); [Digital Health](https://digitalhealth.net/2013/12/fitness-app-starts-with-bomb-attack); [presskit](https://thewalkgame.com/presskit/presskit.html)).

**Pocket and location design.**
- The accelerometer tracks walking "whenever you get up and walk – even when the game isn't running", with the phone in a pocket or purse ([App Store](https://apps.apple.com/us/app/-/id678971662)).
- It rewards staying active all day, adapted to your fitness level, rather than a fixed step goal ([PocketGamer](https://www.pocketgamer.co.uk/the-walk/walk-all-the-way-to-scotland-with-six-to-starts-nhs-funded-fitness-game-the-walk/)).
- Real places do not matter: everyday steps count, commutes and treadmill included **[treadmill support inferred from step-only tracking; not explicitly confirmed]**.
- Scale: 65 episodes, about 800 minutes of audio, "hundreds of miles". An early version had 51 episodes ([App Store](https://apps.apple.com/app/id678971662); [Android Police](https://www.androidpolice.com/2013/12/11/new-game-zombies-run-developer-six-to-start-launches-a-new-slower-paced-app-to-get-people-moving-the-walk/)). That works out to about 12 min of audio per episode on average.
- The story is paced to take about 3 months of normal walking ([PocketGamer](https://www.pocketgamer.co.uk/the-walk/walk-all-the-way-to-scotland-with-six-to-starts-nhs-funded-fitness-game-the-walk/)).

**Monetization.** The first 5 episodes are free. The other 60 come with a subscription (shared with ZR) ([App Store](https://apps.apple.com/app/id678971662)).

**Weakness.** Reviewers complained that each unlocked episode has to be started by hand, with no playlist ([148Apps](https://148apps.com/reviews/walk-review)). A pocket-first game should auto-play.

**Steal.**
- Distance-gated chapters: unlock chapter N after X steps (WeRun) or X metres. That gives a guaranteed baseline in any city, including people who never visit a POI.
- Pace the whole story over weeks (e.g. one chapter per 2,000–3,000 steps), with city POIs as *bonus* side-chapters rather than gates.
- Auto-queue the next unlocked clip, which fixes The Walk's main UX complaint.

---

## 8. Orna (Northern Forge Studios, ~2019) and Munzee (Freeze Tag)

**Orna.** A turn-based fantasy RPG/MMO on an **OpenStreetMap** world. Monsters, shops, dungeons, "Towers of Olympia", monuments and kingdoms appear around the player, so it works anywhere with no curated POIs ([App Store](https://apps.apple.com/us/app/orna-a-geo-rpg/id1451775309); [NWA Online review](https://www.nwaonline.com/news/2022/jan/17/opinion-game-on-orna-lets-you-enjoy-turn-based/); [Game Developer PR](https://gamedeveloper.com/press-release/indie-mobile-rpg-orna-the-gps-rpg-releases-a-monumental-update-in-time-for-holiday-travel-)). Players can capture and hold territory as kingdoms. It is a small indie with a deep RPG and cosmetic/subscription-style monetization. **[uncertain: no official monetization breakdown found]** Takeaway: procedural OSM-based spawns let a tiny team cover the whole world. The depth comes from RPG systems, not from places.

**Munzee.** A scavenger hunt in the style of geocaching. Players **scan physical QR codes** placed on street furniture, which proves they were there. Virtual munzees can be captured within about 300 ft. Players buy pieces and deploy them for others, and both the finder and the deployer earn points ([Munzee help](https://munzee.zendesk.com/hc/en-us/articles/211253046); [Wikipedia](https://en.wikipedia.org/wiki/Munzee); [App Store](https://apps.apple.com/us/app/munzee/id1367282248)). Takeaway: **QR codes are a cheap, spoof-resistant proof of presence**. Players deploying pieces is a UGC content pipeline that pays the creator.

**Steal.**
- **WeChat-native proof of presence**: partner shops or venues display a mini-program code (`wx.scanCode` / 小程序码 with a scene parameter) at each checkpoint. It is far more reliable than GPS indoors and in urban canyons, and it doubles as merchant co-marketing.
- OSM/POI-API baseline content (Tencent Map POI search) for cities without curated routes, with curated story routes layered on top.

---

## 9. Cross-cutting: Niantic Lightship / Spatial VPS

VPS localizes the device with "centimeter-level accuracy" at VPS-activated locations. Coverage is uneven: about 30K locations in 2022, dense in a few cities, thin in rural areas ([Niantic Spatial docs](https://nianticspatial.com/docs/nsdk/features/lightship_vps/); [Lightship Summit recap](https://pokemongohub.net/post/news/niantic-lightship-summit-recap/)). Activated Wayspots are "unique or notable, publicly accessible" ([Niantic dev docs](https://niantic.dev/docs/ardk/vps/index.html)). Coverage grows from player scans through Scaniverse. **For WeChat**, no VPS SDK is available in mini-programs. Use QR codes, venue Wi-Fi/BLE beacons, or photo-of-landmark (with human or AI review) as the "precise" layer, and GPS at 80 m for the coarse layer.

---

## 10. Consolidated "steal list" for the WeChat mini-program city-orienteering story game

1. **Layered presence.**
   - Coarse layer: GPS with an 80 m radius.
   - Precise layer: scanning a 小程序码 at checkpoints (Munzee).
   - Baseline: WeRun steps unlock chapters anywhere (The Walk). Nobody is ever blocked by bad GPS.
2. **Audio-first chapters.** 1–3 min narrated clips that play with the screen locked through the background audio manager. A route is about 20–40 min (ZR mission). An ambient "city radio" mode plays after the final beat.
3. **Safety.**
   - Splash reminder to be aware of surroundings.
   - Speed lock at about 25 km/h with a passenger confirmation and no distance credit.
   - "Chase" beats capped at walking pace.
   - POIs restricted to pedestrian-safe, public places by Wayfarer-style criteria. No triggers in roadways.
   - Night-time and weather warnings.
4. **Content pipeline.**
   - Curated story routes on a reusable POI table built once and reused across themes (Ingress→PoGO pattern; also matches this repo's "reuse engine, add content/config" rule).
   - Crowd-reviewed POI nominations from trusted players.
   - Tencent Map POI search as a procedural fallback (Orna / Minecraft Earth OSM pattern).
5. **Anti-cheat.**
   - Validate speed and teleport jumps on the server against S2/geohash cells.
   - Graduated three-strike discipline.
   - QR proof for high-value rewards.
   - Tolerate GPS drift. Never ban on a single anomaly.
6. **Social.**
   - Fixed monthly city event in 3-hour windows (Community Day).
   - Small-team co-op checkpoints (raids / mushrooms).
   - Remote participation limited to a capped allowance (Remote Raid lesson).
   - Shareable route-trace and lifelog cards to Moments (Pikmin Bloom).
7. **Retention.**
   - Episodic seasons with cliffhangers (ZR).
   - Persistent hub that grows with collected supplies (ZR base).
   - Collections and badges per district.
   - Weekly WeRun summary (Adventure Sync).
8. **Monetization.**
   - First chapters free with a subscription or season pass for the rest (ZR / The Walk).
   - Partner-venue sponsorship of checkpoints.
   - Avoid pay-to-skip-presence (Remote Raid backlash).
9. **Failure lessons.**
   - Don't reskin another game's loop with IP (HPWU).
   - Don't make AR or group play mandatory (Minecraft Earth).
   - Ship a solo / at-home / rain mode from day one. Plan a graceful sunset (currency conversion, data handling).
