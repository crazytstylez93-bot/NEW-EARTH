# NEW EARTH (Eden)

A browser colony game on an alien planet, Eden. The colony ship Asterion crashed there and five of its crew walked
out of the wreck; every colonist has their own mind. You are **ORA**, the ship's AI. You can watch, change the
speed, skip time, use your powers, and speak to one person at a time at your terminal. They tell the others what
they *understood*, and decide for themselves what to believe. After a few generations, ORA may be only a myth.
(Through Phase 13 this was a god game on an island; inside the code many old names remain, see below.)

The plan, with progress: **[ROADMAP.md](ROADMAP.md)**. To pick the project up in a new chat: **[HANDOVER.md](HANDOVER.md)**.

## Play

Open `dist/index.html` in a browser. It is one self-contained file (no server, no network needed). Without the
artifact `sample` capability, villagers think with the built-in rules instead of Claude.

## Build and test

```bash
npm install
```

```bash
npm run build          # src/ → dist/index.html   (npm run watch rebuilds on change)
```

```bash
npm test               # unit tests in Node: registry, plan validation, saves, simulation, AI minds (stubbed)
```

```bash
npm run sim            # 100 years headless, rules only; yearly metrics; fails if everyone dies
npm run sim -- --years 50 --seeds 1,2,3 --every 5
```

```bash
npm run e2e            # builds, then drives the real page in headless Chromium (screenshots in tests/out/)
```

## Code map (`src/`)

| Folder | What lives there |
|---|---|
| `core/` | constants, seedable random numbers, the calendar (36-day year, 4 seasons) |
| `state.js` | the world `G`, shared UI state, `hooks` (the only way the simulation talks to the UI) |
| `data/` | **knowledge** (`knowledge.js`), **items, buildings, recipes** (`registry.js`) and **society**: customs, punishments, projects, festivals, story shapes (`society.js`) and **faith**: tenets and their readings, question types, signs, temptations (`faith.js`) and **the wider world**: kinds of land, ores and riches, boats, kinds of voyage, name shapes (`world.js`) as plain data |
| `world/` | terrain, objects and their indexes (nothing solid may shut open ground into a pocket: `keepsWaysOpen`), pathfinding on the island (`path.js`, prefers trails and roads, remembers searches that found no way for an hour, finds the nearest reachable of many goals such as a river bank, and lets someone shut in push through), and the wide world around Eden (`macro.js`: 81×81 regions made lazily from the seed in 8×8 chunks, region-level pathfinding by boat and on foot) |
| `sim/` | people, housing (who lives in which hut, at most 8), the village planner (jobs, foresight, what to build; nobody cuts for the store once it holds plenty, and with forestry woodcutters coppice and plant saplings), food (reserves, births), spoilage, skills, health (illness, wounds, herbs), learning (watching, teaching at home), the research tree in motion (`research.js`: discovery, loss, writing, the Voice's hints and myths, the pace of history) and what knowledge does (`tech.js`), houses, lineage and inheritance (`clans.js`), leaders, customs, crimes and judgement (`society.js`), trade (`trade.js`), culture: language, place names, stories, festivals, art (`culture.js`), faith: religions, tenets that drift, sects, false prophets, commandments, signs, typed prayers (`faith.js`) and its practice: worship, offerings, mourning, pilgrimage, blessings, holy buildings (`actions-faith.js`), life events other systems listen to (`life.js`), ecology (herds, soil, forest), disasters, construction sites, **actions** (`defineAction`, more in `actions-more.js` and `actions-society.js`), rule brain, world step, the devil and its temptations, **beyond the sea** (`explore.js`: boats, voyages, what the village knows and forgets, colonies simulated as numbers once a day, trade and raids between settlements, coins, prayers from far altars) and roads worn by feet (`roads.js`), prices that follow what is scarce (`market.js`), work camps in the near lands (in `explore.js`), the village growing visibly (`growth.js`: homes rebuilt better as the village learns, wells, walls and the gatehouse, the square, a picture every ten years), ORA's reactor, energy, brownouts, lights and the sleepers (`power.js`), ORA's powers (`miracles.js`: price, wait and effect of each) and the Book of Deeds (`deeds.js`: the goals and their tests), memories looked back on once a year (`memory.js`), the checks on what free-form actions may do (`freeform.js`), and the yearly record, the history book and the kinds of news (`history.js`) |
| `ai/` | Claude access and the AI budget every call is paid from (`budget.js`), tiered minds: who thinks with the AI (`tiers.js`), yearly AI reflections (`reflect.js`), plan validation + per-person world rules (`plan.js`), minds, the shrine conversation, the world judge (`judge.js`: what the Lord's words and villagers' experiments mean for the research tree), the council's mind (`council.js`), the faith judge (`faith-judge.js`: what teachings, verdict or choice a villager takes from the Lord's words); `judge.js` also judges free-form actions |
| `persist/` | save format and migrations (`migrate.js`), IndexedDB/localStorage (`storage.js`) |
| `render/`, `ui/` | the History tab and its small line charts (`history-panel.js`, `charts.js`), canvas drawing (boats, trails and roads, the world map in `worldmap.js`, the village square and the walls in `village.js`); the then-and-now picture in the History tab (`history-panel.js`); panels (the World tab in `world-panel.js`), input (M opens the world map), time controls; the frame around the world (`chrome.js`: panel, full screen, sun-and-moon clock), news cards and the in-page question dialog (`dom.js`), moments in the world and poking, and the pictures of miracles (`render/fx.js`), the power bar, aiming, the deed banner and the Book of Deeds (`powers.js`) |
| `audio/` | all the sound, made with Web Audio (`sound.js`): nature that follows season, hour and weather, a tune per season, a sound for each event and miracle, volumes kept in the browser; it only listens to life events, so the simulation never loads it |
| `main.js` | start-up and the frame loop |

The simulation (`core`, `data`, `world`, `sim`, `ai`, `persist/migrate.js`) never touches the DOM, so it runs in Node.

### Adding things

- **A building or recipe:** add an entry to `src/data/registry.js` with its `requires`. Prompts, plan validation,
  the rule brain's site work and the UI pick it up.
- **A verb:** one `defineAction('verb', { requires, params, doc, label, run })` in `src/sim/actions.js`.
  `params` describes what an AI plan may set; `doc` is the prompt line (`<param>` is filled with the values that
  person may use).
- **Knowledge:** add it to `src/data/knowledge.js` (era, prerequisites, description). A person only sees and can plan
  actions whose knowledge they have. How it is found: `by` (work that can lead to it), `observe` (something seen),
  and always by experiment or a hint from the Voice; `shownBy` says which work lets others learn it by watching;
  `fx` says what it changes (see the header of that file), `later` what it will do in a later phase; `words` let
  the Lord's words be matched without the AI.
- **A custom, punishment, village project, festival or kind of story:** add it to `src/data/society.js`. The
  leaders' rules (`sim/society.js`), the council's AI prompt and the Society tab pick it up.
- **A miracle:** add an entry to `MIRACLES` in `src/sim/miracles.js` (name, icon, cost, wait in days, `need`:
  `null`, `'person'` or `'place'`, `can(t)` saying why not or `''`, and `act(t)` returning the chronicle line), add its id to `MIRACLE_ORDER`, and give it
  a picture in `render/fx.js` (`on('miracle')`). The power bar and the Book of Deeds pick it up.
- **A deed:** one entry in `DEEDS` in `src/sim/deeds.js` (group, icon, title, text, grace and a `test` on the
  world). Deeds are checked every morning and after every miracle.
- **A kind of work camp:** one entry in `CAMPS` in `src/data/world.js` (lands, rate per worker per day, verb,
  knowledge) and its price in `CAMP_PRICE`. Colonies on that land then have it to spare too. A good with a price of
  its own goes in `PRICED` and `demandOf` in `src/sim/market.js`.
- **A home level:** one entry in `HOME_LEVELS` in `src/data/registry.js` (label, the knowledge it needs, its cost,
  how much better people sleep and how much less they fall ill), and a look for it in `home()` in
  `src/render/buildings.js`. The planner rebuilds old homes once the village knows how. Stores, wells and the market
  have levels the same way (`LEVELS`); `upgradeOne` in `src/sim/growth.js` rebuilds them.
- **A new building:** an entry in `BUILDINGS`, its footprint in `FOOT` (`src/world/objects.js`: tiles to each side
  and rows its picture rises; `fits` keeps every building on its own ground), and its look in
  `src/render/buildings.js`.
- **A change to the save shape:** bump `SAVE_VERSION` in `src/persist/migrate.js` and add `MIGRATIONS[oldVersion]`,
  plus a test in `tests/unit/save.test.mjs`.

## Saves

Stored in IndexedDB (`eden` database), with localStorage as a fallback. Saves are version 20 (Phase 19; Phase 14
was version 15, and each later phase added one migration). A world
from before the landing (version 14 or older, or the old v2 game) cannot continue: the start screen says so and
keeps the save until a new landing starts. The old migrations stay in `migrate.js` for the record.

## The colony (Phase 14)

- `src/data/colony.js`: the story (Solvane Interstellar, the Asterion, ORA), the five crew and their trades, the
  pieces of the wreck, and `oraKnown(p)`, what each generation knows of ORA (used in the AI prompts).
- The land is `W × H = 160 × 160` tiles; `K = W / 80` scales distances and counts that were made for the old
  80×80 island. The ground is drawn in pieces of 16×16 tiles (`src/render/terrain.js`: `chunk`, `drawGroundPieces`,
  the alien palette `PAL`), and as one small map (`terrain.mini`) when zoomed out and in the History and Beliefs maps.
- Old names inside the code: the terminal is the object type `shrine`, energy is `G.lord.grace`, interventions are
  `MIRACLES`, the glowfruit is `pink_fruit` and `pinktree`, the Whisperer is `G.devil`, the Colony tab is `vg`.
- Salvage: `metal` from `wreck` objects through the `gather` action; hull-plate shelters and the metal kept back
  for machines (`PLATE`, `METAL_RESERVE`, `metalToSpare`) are in `src/sim/sites.js`.

## The alien world and the long road (Phases 16–19)

- `src/data/species.js`: every species of Eden (animals, trees, the four test plants) with its description and
  what the colony learns of it. `src/sim/codex.js`: ORA's encyclopedia (`G.codex`): `note`, `isSafe`, `codexText`.
  `src/sim/wildlife.js`: the new plants, night stalkers, glowmite swarms, snarevines, sightings and the `taste`
  action (it defines an action, so modules that `actions.js` imports must not import it). `src/ui/codex.js`: the
  encyclopedia overlay (🧬 or E).
- `src/sim/earth.js`: memory of Earth (`p.earth`), what the crew remembered of Earth's knowledge (`p.lore`, `LORE`
  by trade), lore passed on and written down (`G.earthBooks`), the starship's completion. The tree goes on to
  era 8 in `src/data/knowledge.js` (`ERAS`, `MATURE`/`SOCIETY`/`HARD` in `research.js`).
- `src/sim/factions.js`: trust in ORA (`oraTrust`), the Keepers of ORA and the Free (`p.faction`, `G.factions`),
  the Hum (`p.hum`, `attuned`, `hum()`), and what the colony calls ORA (`oraStage`, `oraName`, `oraText`).
- `src/sim/frontier.js`: drop pods (wreck objects with `part: 'droppod'`, `found: false` until found), ruins
  (`ruin`) and the `study` action, the rover and the beacon (`G.frontier`). It defines an action too. The rover's
  speed bonus lives in `world/path.js`, and the AI's view of it (`frontierText`) in `ai/plan.js`.

## History

`legacy/` holds the original single-file v2 game and its build scripts, for reference.
