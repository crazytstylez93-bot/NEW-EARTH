# NEW EARTH (Eden): handover

Paste this into a new chat to pick the project up where we left off. The full details are in
`ROADMAP.md` (every step, its results and a dated log). The code map is in `README.md`.

## Where things are

| What | Where |
|---|---|
| Repository | `crazytstylez93-bot/new-earth` on GitHub |
| Branches | `claude/loving-einstein-crk307` (Phases 8–19), `claude/gifted-bohr-rnkxvk` (Phases 0–7, GitHub default) and `main` (Phases 0–7) |
| Playable page with AI minds | "Eden - A New World": https://claude.ai/artifact/UoymDf4GRZwvviyZ5iRR5t (private to the owner; artifact slug `e135f034-7fcf-4ce8-b646-f6ce19e8014b`). Runs the Phase 19 build (published 2026-12-14 with the owner's yes, version `1797282845-85da`) |
| Standalone file | `release/index.html` (about 510 KB). It opens in any browser, but outside claude.ai the colonists run on rules only, with no AI |
| Plan and log | `ROADMAP.md` |
| Code map and how to add things | `README.md` |

## The game

A browser colony game (a god game until Phase 13). Since Phase 14, Eden is an alien planet with a teal sky,
violet trees and pink shores. The colony ship **Asterion** of the (made-up) company **Solvane Interstellar**
crashed there, and five of its crew walked out of the wreck: Jonah, Ilse, Tomas, Aiko and Nadia. Each colonist has
a mind of their own. The AI comes through the claude.ai artifact's `sample` capability. When the AI is not
available, built-in rules run the colonists instead. The player is **ORA**, the ship's AI, speaking from a terminal
in the wreck. ORA can watch, change the speed and skip time, use its powers with energy, and speaks to one colonist
at a time. That colonist tells the others what they *understood*, and each person decides for themselves what to
believe. The crew know ORA as a machine; after a few generations it is a myth. The plan (Phases 15–19) takes the
colony's knowledge as far as rebuilding ships.

Inside the code the old names remain: the terminal is the object type `shrine` (`G.shrineBuilt`, `G.shrinePos`),
energy is `G.lord.grace`, interventions are `MIRACLES`, the glowfruit is `pink_fruit`/`pinktree` and the Whisperer
is `G.devil`. Only the text the player and the AI minds see was changed. The story's names and the crew are in
`src/data/colony.js`.

## How we work (the owner's rules)

- **Whole phases, not single steps.** Every report says what is still left: the phases and their steps.
- **Every phase ends with:**
  - the unit tests
  - the browser checks on both builds
  - 100-year runs over five seeds
  - a "What was built" section and a log entry in `ROADMAP.md`
  - a commit and push to the working branch
- **Publishing:** ask before updating the claude.ai page.
- **Rules from the owner so far:**
  - a hut holds 1 to 8 people
  - history should move slowly (feedback on Phase 2)
  - villagers have light skin

## Build and test

```bash
npm install
```

```bash
node build.mjs                 # src/ → dist/index.html
```

```bash
npm run -s release             # minified → release/index.html (this is what gets published)
```

```bash
npm test                       # 149 unit tests (node --test tests/unit)
```

```bash
node tests/sim.mjs --years 100 --seeds 1,2,3,4,5 --every 10 --lord 4
```

```bash
node tests/e2e.mjs && node tests/e2e.mjs ../release/index.html
```

- **Simulation runs:** `tests/sim.mjs` runs the world headless, rules only. `--lord N` adds a stand-in Lord
  who answers a prayer every N days; `--powers N` lets them look every N days for a reason to work a miracle;
  `--teach k1,k2@Y` gives every adult that knowledge at year Y; `--saveat Y1,Y2` writes saves to `tests/out/`.
- **Browser checks:** `tests/e2e.mjs` runs 18 checks in headless Chromium and saves screenshots to
  `tests/out/`.

**Tech:**
- The code is vanilla JS ES modules, bundled by esbuild into one HTML file.
- The simulation never touches the page, so it runs in Node.
- Random numbers come from the world seed.
- A day is 1440 minutes and a year is 36 days.
- Saves are versioned (now **version 20**) and migrated step by step, so even the original v2 saves still
  load. They are kept in IndexedDB, with localStorage as a fallback.

## Phases and what each one built

Phases 0–13 are done ✅. Nothing further is planned yet.

### Phase 0: Foundation (steps 0.1–0.8)
- Committed the original single-file v2 game in `legacy/`. Its baseline: 10 people after 21 years.
- Split it into modules in `src/`, built into one `dist/index.html`.
- One registry for items, buildings, recipes and actions. Each entry lists the knowledge it requires.
- Every villager has a list of what they know, and their AI prompt is built from it.
- Saves got a version number and migrations, and moved to IndexedDB with localStorage as a fallback.
- A headless 100-year test harness, unit tests, and browser checks.
- First publish to the live page.

### Phase 1: Survival without help (steps 1.1 and 6–12)
- **Bugs the harness found, fixed:**
  - people starved while the sheds were full
  - finished buildings were re-created without end (246 fields)
  - everyone lived in one hut
  - pathfinding was 50× too slow
  - births now follow how much food is stored
- **Housing (1.1):** each hut has a household and at most 8 people. Couples move out, old parents move in,
  and children are fostered by relatives when a family is too big. Empty huts are reused or fall into ruin.
- **Settlement planner (6):** decides what to build, gives every adult a job from what the village needs,
  and looks ahead to winter (food and wood).
- **Food (7):** food spoils at its own rate and can be preserved by drying, smoking and salting. Clay jars
  and salt.
- **Skills and jobs (8):** 12 skills that grow with practice. New jobs: food keeper, healer, priest and
  crafter.
- **Health (9):** illnesses that spread, injuries, herbal medicine, and lifespans that grow with what the
  village knows.
- **Ecology (10):** herds breed and migrate, forests regrow, and fields wear out and recover.
- **Disasters (11):** floods, droughts, wildfires, harsh winters, storms and famine.
- **Children (12):** they learn by watching, at home and through play. Adults discover knowledge by
  working.

### Phase 2: Knowledge and research tree (steps 13–16)
- **Knowledge lives in people.** It is taught and written down, and it is lost when the last person who
  knows it dies.
- **The tree:** 61 items (now 63) across the Wild, Stone Age, Neolithic, Bronze Age and Classical eras.
  Each item has real effects.
- **Discovery** comes by doing, by observing, by experiment (judged by the AI) and from the Lord's hints. A
  hint that is too advanced becomes a myth.
- **Knowledge tab.**
- **Slower pace of history, after the owner's feedback:**
  - Each era's ideas need the earlier ones to be settled into village life first.
  - Bronze Age ideas need a chief and 30 people; Classical ones need a council and 60 people.
  - The Lord's hints halve the wait.

### Phase 3: Society (steps 17–23)
- Houses (clans), lineage and inheritance, and reputation.
- Leadership grows from the elders, to a chief, to a council. Group decisions are made once a day, with an
  AI council mind.
- Customs that become laws (written ones never fade). Theft, violence and cheating are judged, up to exile.
- Barter and market days.
- Feuds between houses.
- **Culture:**
  - a village language, and place names on the map
  - stories that drift each time they are retold
  - festivals, music and cave paintings
- **Society tab.**

### Phase 4: Faith as a system (steps 24–32)
- Typed prayers to the Lord: grief, dispute, decision and world.
- A faith judge reads what villagers take from the Lord's words.
- Religions with a name, founder, holy place and teachings that drift until they are written as a holy
  text.
- Sects, prophets and false prophets. All of them still pray to the Lord.
- Commandments that are kept according to faith.
- Practice:
  - worship and offerings
  - mourning and pilgrimage
  - blessings and rest days
- Signs: events credited to the Lord or blamed on Him.
- Altars, standing stones and temples.
- A stronger devil, whose temptations depend on what the village knows.
- **Faith tab.**
- Villagers got light skin.

### Phase 5: A vast world (steps 33–39)
- **The world:** 81 × 81 regions around Eden, generated from the seed in 8 × 8 chunks, with biomes. The ores
  are far away (obsidian, copper, amber, tin, iron and gold).
- **Boats:**

  | Boat | Carries | Reach |
  |---|---|---|
  | raft | 4 people | one stretch of shallow water |
  | canoe | 6 people | two stretches |
  | sail | 12 people | across open sea |
  | galley | 30 people | far away |

  Boats are built on the shore.
- **Voyages:** to explore, fetch ore, trade and found colonies. The crew is away from the village and can
  drown, get lost, get hurt or die in the wild.
- **Two-level pathfinding.** Sea routes that are used often become sea roads.
- **Fog of war as knowledge.** Lands are forgotten when the last person who saw them dies, unless the village
  has maps. Lands are named in the village's own language.
- **Ore unlocks metalworking.** Copper is struck into coins.
- **Colonies** are simulated as numbers once a day. Each one has an altar and its people pray from afar.
  Colonies can quarrel with Eden, raid it, become independent and trade with it. Sects may leave to found
  their own colony.
- **Roads** are worn by feet: trails, then paved roads.
- **World map (M key) and World tab.**

### Phase 6: AI at scale (steps 40–43)
- **Tiered minds:**
  - **key minds** (6 by default, set in Options) think with the AI at full pace;
  - **aware minds** (the next 12) use it four times less often;
  - everyone else is **routine** and runs on rules.

  The Villager tab says which tier someone is in and why.
- **Memory with importance (1–10).** The weakest and oldest memories are forgotten first.
- **Yearly reflection.** It writes each person's life story; key people reflect with the AI and keep a
  lesson.
- **World judge for free-form actions.** Its effects come from a fixed menu and the game checks each one
  before applying it (`sim/freeform.js`).
- **AI budget.** All AI calls share one bucket that refills each minute (4–40 calls a minute, 12 by default),
  with priorities: the Lord's words at the shrine always go through. When the budget is short, the rules
  take over.

### Phase 7: Following along (steps 44–46)
- **A yearly record and a history book.** The book keeps important events for the whole game; the chronicle
  only keeps its latest 500 lines.
- **History tab:**
  - graphs of people, births and deaths, knowledge, food, faith and colonists
  - a crosshair readout and a table view under each graph
  - the history book, filtered by kind of event
- **Faith tab additions:** a family tree of faiths, followers over time, and a map of holy places. Faith
  colours are checked for colour-blind readers.
- **Filterable news.** Each news line has a kind. Options sets which kinds pop up, and the Chronicle and the
  history book can be filtered by kind.

### Phase 8: Open threads (steps 47–50)
- **Seed 3 was not chance.** Single adults never courted when they carried no food (courtship came after "go
  gathering" in the rules); now it comes first, and people court the one they like most. In small villages the
  next child leans toward the sex that is short, and the only possible mother rarely dies in childbirth.
  Mothers with several small children, or over 35, conceive less often, and when children begin to outnumber
  working adults the village has fewer (without this, a baby boom ended in famine around year 115).
- **Wood:** nobody cuts for the store once it holds plenty; with forestry, woodcutters coppice and plant saplings;
  over-cut trees recover; a tended forest holds twice the trees; one fire per 10 people up to 150, then one per
  25 more, and in the warm weeks only about one per 25 people is kept lit.
- **Thirst:** people find the nearest river bank they can actually reach; nothing may shut ground into a pocket
  (anyone shut in pushes through); dangerous thirst breaks off work; orphaned toddlers are taken in; building
  sites nobody can reach are given up.
- **Speed:** about 1.8× faster at 800+ people (98 s → 55 s per game year).

### Phase 9: Play and feel (steps 51–54)
- **Questions in the page:** the viewer refuses browser pop-ups, so restarting did nothing; questions are now a
  dialog in the page, and restarting goes back to the start screen. Fixed on the way: the world froze for good on
  the first night after a hut stood, and on narrow screens the world sat behind the panel.
- **Full screen** (Shift+F, or the panel is hidden if the viewer refuses) and **H** to slide the panel away.
- **A livelier screen:** animated start screen, sun-and-moon clock, season badge, population counter, news cards,
  tab icons, a living portrait with gliding need bars, a flickering shrine candle.
- **Moments in the world:** hearts, births, ghosts, bulbs, confetti, dust, a shake for disasters; signs over people
  in trouble; poke a villager and they hop and answer. Drawing only: the seeded world is unchanged.

### Phase 10: The Lord's hand (steps 55–57)
- **Grace:** once the shrine stands, faith gives The Lord grace every morning (the orb in the top bar), up to
  100 + half a point per person (at most 300).
- **Eight miracles** in a row above the world, each with a price and a wait: rain, blessing, healing, manna,
  calm, a sign, forest, lightning (aimed). People remember them; too many in a short time impress less.
- **The Book of Deeds** (B): 46 goals in eight groups that give grace, with a banner when one is reached.
- Code: `src/sim/miracles.js`, `src/sim/deeds.js`, `src/ui/powers.js`. Saves are version 12.

### Phase 11: Sound (steps 58–60)
- All made in the browser (Web Audio), no sound files: birds, crickets, wind, river, rain and fire that follow
  season, hour and weather; a quiet tune per season; a sound for births, deaths, couples, discoveries, buildings,
  disasters, deeds, prayers, pokes, buttons and each miracle.
- Speaker button and V to mute; four volumes in Options, kept in the browser (`eden.sound`), not in the save.
  Starts on the first click (browsers require it). Works in the claude.ai viewer.
- Code: `src/audio/sound.js`. The simulation never loads it.

### Phase 12: Trade between areas (steps 61–64)
- **Prices** follow what is scarce (food, wood, stone, salt, herbs, furs, clay: ×0.35 to ×3, updated daily).
- **Work camps** in the near lands: when the village is short and has a boat, a crew sails to a forest, hills,
  coast, grassland or marsh it knows, works six days and brings a boatload home (timber, stone, salt, dried fish,
  grain, herbs, furs). Camps used again grow into outposts.
- **Colonies** have their land's goods to spare and traders bring home what Eden is shortest of.
- **Marketplace** with the knowledge of markets; a Trade section in the Village tab; camps on the world map; five
  trade deeds (51 in all). Code: `src/sim/market.js`, camps in `src/sim/explore.js`, data in `src/data/world.js`.

### Phase 13: The village grows visibly (steps 65–68)
- **Homes improve** with what the village knows: with mud brick the oldest huts are rebuilt as cottages, with the
  kiln as tiled houses (built beside the old hut; the family moves in and the hut comes down). Better homes rest
  people better and keep illness away. Still at most 8 people a home.
- **Wells** among the houses (people drink there), **walls with a gatehouse** (raids a third as likely), a paved
  **square** around the shrine once there are leaders.
- **Looks:** brick and tiles, glowing windows, chimney smoke, gardens, fences round the fields, the wall ring.
- **Then and now:** a picture of the village every ten years, with a slider in the History tab. Six deeds (57 in
  all). Code: `src/sim/growth.js`, `src/render/village.js`, levels in `HOME_LEVELS` (`src/data/registry.js`).
- Fixed on the way: nobody walks to a building site they cannot supply (a site waiting for clay with nobody who
  knows pottery stopped a test village from farming); nothing may be built that shuts a pocket of ground in, of
  any size (a 24-tile pocket closed by a new house killed ten people by thirst in a test run).

### Phase 14: Landfall (steps 69–73)
- **A land 4× as large** (160×160 tiles; `K = W / 80` in `src/core/util.js` scales distances), drawn in pieces of
  16×16 tiles (`src/render/terrain.js`) and as a small map when zoomed out. Every piece of land can be walked to.
- **Five crew** with trades (`CREW` in `src/data/colony.js`), the wreck in seven pieces round ORA's core, the
  terminal working from day one. `oraKnown(p)` says what each generation knows of ORA.
- **All text rewritten** for the colony: ORA, the terminal, messages, energy, interventions, the glowfruit, the
  Whisperer; the tabs Colonist, Colony and Beliefs; the AI minds' prompts describe the alien planet and the crash.
- **Salvage:** hull metal (and now and then a ship part) gathered from the wreck; while there is more than 100
  metal left a new home is a hull-plate shelter. Ship parts wait for Phase 15. Code: `src/sim/sites.js`.
- **The alien look:** trees, plants, animals, ground and water, the wreck and the core, flight suits, night glow,
  the start screen.
- Saves are version 15. A world from before the landing cannot continue; the start screen says so and keeps it
  until a new landing starts.

### Phase 15: Power (steps 74–78)
- **The reactor** (`src/sim/power.js`, state in `G.power`): biomass cut from the grass (`gather biomass`) is fed in
  (`fuel_reactor`); each day it burns 3 fuel (+1 per 15 colonists) at 1.5 energy each, plus 1 from the hull. Energy
  is still kept in `G.lord.grace`; faith no longer gives it (`dailyGrace()` now calls `dailyPower()`).
- **Brownouts:** no fuel and no energy → the terminal is dark, no powers, no lights; 10 fuel or energy bring it back.
  The planner's job `tender` keeps the reactor fed (one while it is under two-thirds full, two in a brownout).
- **Seven new powers** in `src/sim/miracles.js`: scan, analyse, warn, fabricate, drone, defence, wake (15 in all).
  `warned()` softens storms, floods and wildfires (`disasters.js`); `shielded()` stops raids (`explore.js`) and the
  Whisperer (`devil.js`); `toolBonus()` speeds all work (`skills.js`). Six sleepers wait in the pod (`SLEEPERS` in
  `src/data/colony.js`).
- **Lights:** homes within 24 tiles of the wreck glow at night (`litHomes()`; drawn in `render/scene.js`); the
  reactor line and lights switch in the side panel (`ui/powers.js`). **Biofuel** doubles fuel per biomass and the
  reactor's size. Seven Power deeds.
- **The Phase 14 hunger deaths** were in a far colony; colony deaths are now named correctly and reported apart.
- Saves are version 16 (version 15 saves gain the reactor).

### Phase 16: The alien world (steps 79–83)
- **Species** in `src/data/species.js`: shellbacks (grazers with a shell) and night stalkers join the frillbacks
  and puffhops; four new plants: sweetroot (food), ashpod (poison), bloodcap (medicine), snarevine (danger).
- **Untested food:** nobody knows what a new plant does until someone tastes it (`taste`) or ORA scans it.
- **ORA's encyclopedia** (`G.codex`, `src/sim/codex.js`; 🧬 or E opens it): who first saw each species, and what
  the colony learned. The AI minds are told what it holds.
- **Dangers** (`src/sim/wildlife.js`): stalkers attack people alone in the dark (fire, light and company keep
  them off; a spear may kill one), glowmite swarms eat the stores in summer, snarevines cut legs.
- Saves version 17.

### Phase 17: What we remember (steps 84–88)
- **Knowledge up to the starship:** eras 5–8 (Machine, Electric, Space, Starfaring): steam, electricity (lights
  reach twice as far, fuel gives twice the energy), computing (powers cost a quarter less), rocketry, the starship.
  A **shipyard** by the wreck builds it (120 metal, 20 parts); ship parts can be taken on purpose with mechanics.
- **Memory of Earth** (`src/sim/earth.js`): the crew remember Earth and their trade's lore; children ×.6 each
  generation; lore works like half a hint; the literate write it down. The Knowledge tab shows the memory's stage.
- **ORA's archive:** a 16th power that reads the next step to the three most curious.
- **Fixed:** courting only within 15 years of age (seed 4 died out when the only young man partnered a 47-year-old).
- Saves version 18.

### Phase 18: Trust in the machine (steps 89–92)
- **Trust and factions** (`src/sim/factions.js`): faith is trust in ORA; the Keepers of ORA (trust it) and the
  Free (turned from it; they will not tend the reactor except in a brownout). They quarrel. ORA's help wins back
  some of the Free.
- **The Hum of Eden:** the alien influence the Whisperer speaks for (`p.hum`): whispers given in to, glowfruit and
  living by the glowfruit trees. The attuned are spared by stalkers and vines but trust ORA less.
- **ORA as a myth:** "the ship's AI" → "the machine of the first five" → "the Voice in the wreck" → "Mother ORA".
- The Beliefs tab opens with *Trust in ORA*. Saves version 19.

### Phase 19: Beyond the landing zone (steps 93–97)
- **Drop pods** (`src/sim/frontier.js`): three, far out on the land; one has a living sleeper, one the flight
  recorder (shows the ruins), one supplies. Found by walking near, the drone, a rover trip or the beacon.
- **Ruins** of Eden's first people: studied (`study`) for hints and a little of the Hum.
- **Rover** (engines): faster far from the wreck; **beacon** (radio): finds every pod, and years later an answer
  from the sky with a supply pod.
- Art for pods, ruins, rover, beacon and the shipyard. Saves version 20.

### Phase 20: The colony's buildings (steps 98–100)
- **Ground** (`src/world/objects.js` `FOOT`, `fits`, `builtOn`, `nearBuilt`): a footprint for each kind of
  building; a new one needs open ground, a path round it and no picture over another. Trees, saplings and graves
  keep off; the fence leaves gaps at buildings.
- **Upgrades** (`LEVELS` in `src/data/registry.js`; `bestLevel`, `upgradeOne`, `replaceOld` in `src/sim/growth.js`):
  homes in five levels, stores, wells and the market in three, rebuilt beside the old one, contents carried over.
- **The look** (`src/render/buildings.js`): every building and level drawn as a colony. Saves stay version 20.

## Results at the end (2026-12-14, after Phase 20)

- **Tests:** 212 unit tests and 18 browser checks pass on both builds.
- **Phase 20 runs:** all five survive with 107, 100, 123, 190 and 95 people at year 101; with powers 186 and 233.
  No overlapping buildings in any run. A run taught everything at year 30 has every home a powered habitat, a water
  tower, an exchange, cold stores and the starship (18 people left: three groups sailed off to settle).
- **Phase 19 runs (the final code):** all five survive with 251, 41, 176, 77 and 161 people at year 101 (seed 2 lost three
  at sea early); with powers 218 and 167. No deaths from hunger or thirst in Eden. Every colony found the pods and
  ruins; trust in ORA ends at 89–96%. A run taught everything at year 30 builds the rover, the beacon and the starship.
- **Phase 18 runs** (before tuning the Hum): all five survive with 98–164 people; too many attuned and 2–12
  brownouts a century, so the Hum and the Free were tuned (see ROADMAP step 92).
- **Phase 17 runs:** all five survive with 56–168 people (seed 4, which died out in Phase 16, now 56); with powers
  197 and 218.
- **Phase 16 runs:** four of five survive with 38–122 people; seed 4 died out (fixed in Phase 17).
- **Phase 15 runs:** all five survive with 68–201 people at year 101, no deaths from hunger or thirst, 2 from cold (seed 4). With powers (seeds 1 and 2): 131 and 153 people, no deaths from hunger, thirst or cold. No brownouts: the tenders keep the reactor fed.

- **Phase 14 runs** (five seeds, 100 years): all five colonies survive with 65–122 people at year 101. Seed 1 had
  11 deaths from hunger, the other seeds none (Phase 13: none). See the open threads. With powers (`--powers 2`,
  as in Phase 13): all survive with 78–118 people, no deaths from hunger, thirst or cold.
- **Phase 13 runs** (five seeds, 100 years, with powers): all survive with 67–159 people, no deaths from hunger,
  thirst or cold. With pottery, mud brick, kiln and walls taught at year 50 (`--teach`): all survive with 49–175
  people, every home a tiled house, 2–5 wells, four villages walled.
- **Phase 12 runs** (five seeds, 100 years, with powers): all survive with 67–156 people; 2–5 work camps each;
  one hunger death in all five.
  A 135-year run (seed 1) brought 3,960 wood from timber camps after year 105; the forest stays full, the sheds
  still run low at times at 300–400 people.
- **Phase 10 runs** (five seeds, 100 years, the stand-in Lord also using the powers): all survive with 69–158
  people, no deaths from hunger, cold or thirst; 31–33 of 46 deeds reached.
- **100-year runs** (five seeds, with the stand-in Lord answering every 4 days):
  - every village survives with 233–300 people (seed 3: 233, was 51)
  - no thirst deaths (11 before), 2 cold deaths (7 before)
  - these runs were made before the brake on births. With it, five 130-year runs: 113–154 people at year 100
    and 289–409 at year 130, no famine, 264–298 of 300 trees with wood; over the whole 130 years 6 deaths
    from hunger, 6 from cold and 1 from thirst across all five villages
- **Sea age:**
  - Sail and galleys belong to era 3–4, so they normally arrive after the first century.
  - A test run that gave the village sail at year 35 reached 868 regions, 17 voyages, 10 finds, one colony
    and trade with it by year 106.

## Open threads and things to watch

- **Wood in the sheds** is low at the end of each winter in villages of 250+ (the forest itself stays full). Since
  Phase 12 timber camps bring wood from over the water, but at 300–400 people the sheds still run low at times.
  The five 100-year runs had 2 deaths from cold in all; it is the thing to watch.
- **Mud brick comes late.** In the five 100-year runs no village learns mud brick before year 100, so the new
  homes, wells and walls show in the second century (or sooner if the Lord teaches it). `--teach` in
  `tests/sim.mjs` tries them earlier.
- **The new eras come late.** In 100 years no colony gets past the Neolithic, so electricity, the archive's later
  steps, the rover, the beacon and the starship are for later centuries or an ORA that teaches. `--teach` in
  `tests/sim.mjs` tries them sooner; the unit tests cover each.
- **The Hum and the Free** were tuned once (Phase 18). Watch for brownouts in small colonies where the Free are many.
- **Stalker attacks** are 150–700 a century in big colonies; deaths from them are rare (0–3). Watch.
- **Thirst:** the Phase 20 runs had 3 deaths from thirst in five colonies (Phase 19: none). Two were in seed 4,
  which has no well. Watch it.
- **Settlers can empty a taught colony:** with galleys early, three groups of settlers left seed 3 with 18 people.
  Each trip takes at most a third, but trips repeat. Watch it, or cap settlers over a decade.
- **Trees planted before a building** can still stand in front of it (new trees keep off; old ones stay).
- **Next:** Phase 20 answered the owner's questions about buildings. Ask the owner what comes next.
- The live page runs the Phase 19 build (not yet Phase 20), titled "Eden - A New World" (published 2026-12-14 with the owner's yes).
  Ask the owner before publishing again.
