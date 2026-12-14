# NEW EARTH – Roadmap

Goal: a self-developing world of individuals who survive on their own, learn, explore a vast world,
practise faith and found their own beliefs. Since Phase 14 Eden is an alien planet: five survivors of the crashed
colony ship Asterion start a colony, and the player is ORA, the ship's AI, which later generations may only know
as a myth. Through Phase 13 the player was The Lord and technology stopped at the classical era; from Phase 17 the
colony may work its way back up to rebuilding ships.

**Status:** ✅ done · 🔨 in progress · ⬜ not started · ★ essential

**Now working on:** nothing: the colony plan (Phases 14–19) is done. Phases 0–19 are done. Open threads are listed in
`HANDOVER.md`. The claude.ai page runs the Phase 19 build.

**How we work:** one full phase at a time, not step by step. Each phase ends with tests, 100-year runs, both builds
and a log entry, and every report says what is still left (phases and steps).

## Overview

| Phase | Theme | Status |
|---|---|---|
| 0 | Foundation (code structure, saves, tests) | ✅ |
| 1 | Survival without help | ✅ |
| 2 | Knowledge and research tree | ✅ |
| 3 | Society | ✅ |
| 4 | Faith as a system | ✅ |
| 5 | A vast world and exploration | ✅ |
| 6 | AI architecture at scale | ✅ |
| 7 | Following along (history, faith panel) | ✅ |
| 8 | Open threads: couples, wood, thirst, speed | ✅ |
| 9 | Play and feel: a livelier, funnier screen | ✅ |
| 10 | The Lord's hand: powers and the Book of Deeds | ✅ |
| 11 | Sound: ambience, music and effects | ✅ |
| 12 | Trade between areas | ✅ |
| 13 | The village grows visibly | ✅ |
| 14 | Landfall: the alien planet, five crew, ORA, the wreck | ✅ |
| 15 | Power: the bioreactor, energy and ORA's new powers | ✅ |
| 16 | The alien world: species, food, the encyclopedia, art and sound | ✅ |
| 17 | What we remember: knowledge up to rebuilding ships; Earth fading | ✅ |
| 18 | Trust in the machine: trust, factions, ORA as myth, the alien influence | ✅ |
| 19 | Beyond the landing zone: rovers, other drop pods, ruins, the beacon | ✅ |

Each phase ends with a playable build, a test run and a short "what changed" note in the log at the bottom.

---

## Phase 0 – Foundation ✅

Nothing changes in gameplay yet. This phase makes everything after it possible.

| Step | What | Status |
|---|---|---|
| 0.1 | Original v2 source committed (`legacy/`), baseline measured: rules-only, population 10 after 21 years | ✅ |
| 0.2 | ★ Split the 125 KB file into modules in `src/`, built by esbuild into one `dist/index.html` | ✅ |
| 0.3 | ★ One registry for items, buildings, recipes and actions; each entry has `requires: [knowledge]` | ✅ |
| 0.4 | ★ Every villager has a `know` list; the rules an AI mind sees are generated from what that person knows | ✅ |
| 0.5 | ★ Saves: version number, migrations (your v2 saves keep working), IndexedDB with localStorage fallback | ✅ |
| 0.6 | ★ Headless test harness: run 100 years without AI in Node, print yearly metrics, assert survival (`npm run sim`) | ✅ |
| 0.7 | Browser test of the built game: play, save, reload, continue, old v2 save, no-IndexedDB fallback, AI minds, shrine talk (`npm run e2e`, 9 checks) | ✅ |
| 0.8 | Publish the new build to the live artifact (`npm run release` → `release/index.html`) | ✅ |

**Done when:** the built game plays the same as v2, old saves load, and `npm test` plus `npm run sim` pass.

## Phase 1 – Survival without help ✅

### Found by the Phase 0 test harness (fix first)
The 100-year runs (`npm run sim -- --seeds 1,2,3`) show the population booming to ~100 and then crashing:
- ✅ **Starvation with full storage:** 190 of 224 deaths in one run were starvation while the sheds held 20,000+ food.
  Causes: fetching food went to the nearest shed with *anything* in it (often only wood and stone), and a starving,
  exhausted villager was sent to bed before reaching food, then woken by hunger, again and again. Fixed: fetch from a
  shed that has food, and food comes before sleep when both are critical (foraging if the sheds are empty).
  Once the sheds were really used, the village grew to ~400 and ate everything, so births now follow food
  (`src/sim/food.js`): mothers nurse 2 years between children, and fewer children are born when less than 3 years of
  food is put by or when harvests fall below what everyone eats. Result: 0 starvation deaths in 100 years on all three
  seeds, and 0 in 150 years on seeds 1 and 3 (was 150–350). The Village tab shows how long the food put by would last.
  To watch: at ~490 people a few die of thirst (34 in one decade of one run); not reproduced yet.
- ✅ **Runaway construction:** finished sites got re-created by people still carrying the old plan (246 fields,
  116 fire pits). Fixed: a finished site is never re-created, and a new site is only made when none of that kind is open.
  After 100 years: 52–70 fields, 11–17 storage sheds, 17–21 fire pits for 140–175 people.
- ✅ **One hut for everyone:** fixed by 1.1 housing.
- ✅ **Speed:** 100 years now takes 70–85 s headless (was 1–5 minutes and more). The cause was villagers searching
  every tick for a path to fields nobody could reach (fields built under huts, two on one tile, or walled in).
  Buildings now keep a path clear around fields, and an unreachable target is skipped for a while.

The old v2 build has the same problems, so they are not caused by the Phase 0 refactor: at year 61 it had 180 fields, 120 storage sheds, 32 fire pits and 1 hut for 94 people; by year 71 the population had fallen from 94 to 56, with 53 starvation deaths and 411 fields.

### 1.1 ★ Housing: a hut holds 1–8 people (your rule) ✅
- A hut belongs to a **household** and never holds more than **8**.
- A household is a couple (or a single adult) plus their children. Children always live with their parents
  until 16; adult children may stay until they find a partner, as long as there is room.
- A new couple needs their own hut; until it is built they stay with one of their families if there is room.
- Old people may move in with an adult child's household.
- Adults without family may share a hut with siblings or close friends (good relations), up to the limit.
- When a hut is full, the oldest child who is an adult moves out and a hut site is marked for them.
- The Village tab shows each hut with its people and free places.

How it works (`src/sim/housing.js`, tests in `tests/unit/housing.test.mjs`):
- Each hut has **owners** (a couple or a single adult); an owner's partner who lives there owns it too.
- When a hut is over 8, people leave in this order: non-family, couples waiting for their own hut, the oldest adult
  child, an old parent of the owners. Owners and children under 16 never have to leave.
- If a big family is still over 8 (children from earlier partners, orphans taken in), children go to live with
  relatives who have room: foster children first, then the oldest. They stay there.
- A woman does not become pregnant when her hut is full and nobody could make room.
- Couples and adults who need a home take an empty hut before a new one is built; a hut empty for a year falls into ruin.
- Each villager's AI prompt says where they live ("your own hut" or "the hut of X, 6 of 8 places taken").
- Checked: seeds 1–5, 100 years each, never more than 8 people in a hut at any moment.

### The rest of Phase 1
- ✅ 6. ★ Settlement planner replacing `genTasks()`: seasonal foresight, food quotas, job assignment.
  `src/sim/planner.js`, tests in `tests/unit/planner.test.mjs`. Every 3 hours the planner:
  - decides buildings: huts for households, fields when the harvest falls short (one per four people, up to one per
    two), none started in winter; storage; fire pits, but no new ones while there is not enough wood for those there are;
  - sets job quotas from the village's needs: builders for open sites (fewer when food is short), fire keepers (more
    when it is cold), woodcutters until there is wood for winter (30 per fire), and everyone else on food
    (farmers for the fields, hunters while there are animals, fishers, foragers); food always gets at least half;
  - gives each adult (16–64) a job, keeping people in jobs that are still needed and giving new ones to the most skilled.
  Villagers follow their job about three times in four; AI minds are told their job and what the village needs.
  The Village tab shows the jobs, the needs and the wood put by; the Villager tab shows the person's job.
  Result: all three seeds survive 100 years, 0 starvation deaths, 11–12 fires instead of 15.
  Found: wood runs short after ~90 years because trees regrow slowly (only 21 of 94 trees had wood left), and food
  piles up (50+ years). Both belong to step 10 (ecology) and step 7 (spoilage).
- ✅ 7. ★ Food preservation and storage. `src/sim/spoil.js`, `preserve` in `src/sim/actions-more.js`.
  - Every food spoils at its own daily rate (`ITEMS[k].spoil`): fish and meat in days, berries and fruit in weeks,
    grain over seasons; dried, smoked and salted food hardly at all. Winter cold halves it.
  - New knowledge: drying (sun, not at night or in winter), smoking (by a lit fire), salting (needs salt from the
    shore), pottery. Clay jars (2 clay + 1 wood) in a shed protect about 30 items each from 60% of the spoiling.
  - New items: herbs, clay, salt, jar, dried, smoked, salted. Clay from the river bank, salt from the sea shore.
  - Food keepers take raw food from the sheds and preserve it. The Village tab shows how much food has spoiled.
- ✅ 6b. The planner looks ahead: "winter is in N days: 14 days of food per person needed, Y that will keep"
  (counting what will spoil before then). If short, more people go to food and to food keeping.
- ✅ 8. ★ Professions and skills. `src/sim/skills.js`.
  - Twelve skills (foraging, woodcutting, stone work, farming, fishing, hunting, building, cooking, crafting,
    keeping food, healing, faith and lore). Every finished action practises its skill; learning slows as you get
    better, curious people learn faster. Skill makes work faster (up to 1.6×) and better (yield, hunting).
  - New jobs: food keeper, healer (kind people), priest (faith 0.5 or more; preaches at the shrine), crafter
    (curious people; jars). Jobs go to the most skilled, then by character.
  - The Villager tab shows each person's best skills (learning, skilled, master); AI minds are told them.
- ✅ 9. Health. `src/sim/health.js`.
  - Illnesses (fever, cough, belly flux) start now and then (more in winter, in crowded huts, for the weak, the very
    young and old), spread to people close by or in the same hut, and leave immunity for a while.
  - Injuries from hunting, building, cutting wood and stone: they drain health and slow walking until healed.
  - Herbal medicine (new knowledge, discovered while gathering berries): healers treat the sick and hurt with herbs.
    The sick rest at home or by a fire, which halves the harm.
  - Old age and lifespan: each child is born with more years of life the more the village knows (cooking,
    herbs, pottery, preserved food: up to +10 years).
- ✅ 10. Ecology. `src/sim/ecology.js`.
  - Deer and rabbits breed in spring and summer up to what the island can feed; over-hunted, they are gone until a
    few wander in from the edge of the island. Herds move north in summer and south in winter.
  - Trees cut again and again regrow slower (up to 15 days); forests spread by saplings each year, up to a limit.
    The planner says when the forest is thin and builds no new fire pits then.
  - Soil: each harvest wears a field out a little; farmers rest worn fields while others are fit, and fields
    recover when left empty and over winter.
- ✅ 11. Disasters. `src/sim/disasters.js`.
  - Spring floods (fields by the river washed out but more fertile, wet food in sheds by the river lost), summer
    droughts (crops grow slowly, people thirst faster, fruit regrows slower), wildfire during droughts (trees,
    bushes and sometimes huts), harsh winters (5 degrees colder), storms (fires blown out, crops flattened), famine.
  - People in a disaster pray three times as often, with prayers about it; the Village tab lists the hard times and
    AI minds are told about them.
- ✅ 12. Children and education. `src/sim/learning.js`.
  - People learn knowledge by watching someone use it nearby (children much faster than adults; faster from kin
    and elders, and for curious people). Children also pick up a little of the skill.
  - Families teach at home: each day a child may learn something a grown-up in the hut knows.
  - Children play at their parents' work ("Playing at fishing").
  - Discovery by doing: new knowledge can be worked out by doing related work (herbal medicine while gathering
    berries, drying while gathering fruit, smoking while cooking, pottery while tending fire, salting while
    fishing). It goes into the chronicle and the Village tab.

Results (rules only, 100 years, seeds 1–5): all survive; 66–270 people; 0 starvation deaths on four seeds and 1
on the fifth; cold deaths 0–7 (babies are now carried, small children shelter at home); faith settles at 0.06–0.8
depending on the village. 53 unit tests, 9 browser checks on both builds.

Found along the way and fixed:
- Empty huts built over and over (14 in one year on seed 1): someone who helped finish a hut kept an old order to
  build one, and the build action made a new site for them. A hut site is now only made for a household without one.
- Faith crept up to 1.0 everywhere: faith now fades slowly toward each person's inborn faith unless tended.
- Fires burned the same all year: they are now kept low in warm weather.
- Floods washed away stored wood and stone: now only food and seeds.

To watch in later phases: after ~90 years the biggest villages cut the forest faster than it grows (wood runs out in
4 of 5 seeds by year 100) and live close to their food limit. That is the pressure that should drive forestry,
better farming (Phase 2) and moving out to new land (Phase 5).

**Done when:** rules-only, the population survives 100 years in every test seed without a starvation crash, nobody lives in a hut with more than 8 people, and the number of buildings stays sensible.

## Phase 2 – Knowledge and research tree ✅
- ✅ 13. ★ Knowledge belongs to individuals. It spreads by teaching and is lost if all knowers die (until writing).
- ✅ 14. ★ Discovery by doing, by observation, by experiment (world-judge AI on `other` actions), by asking The Lord.
- ✅ 15. ★ Tech tree data table:
  - Wild: foraging, fire-keeping, stone knapping, shelter, language/storytelling, burial.
  - Stone Age: spear, net/hook fishing, hide clothing, rope/fibre, baskets, cooking, herbal lore, cave art, counting.
  - Neolithic: agriculture, domestication, pottery, weaving, preservation, mud brick, granary, quern/bread,
    fermentation, canoe, calendar/astronomy, megaliths.
  - Bronze: kiln, copper, bronze (tin via trade/exploration), wheel, plough/oxen, irrigation, sail,
    pictograms → writing, mathematics, written law, markets, weights and measures, walls.
  - Classical (cap): iron, coinage, alphabet, geometry, medicine, philosophy, stone temples, theatre,
    councils, schools/libraries, maps, roads, galleys.
- ✅ 16. ★ Research tree panel: discovered / rumoured / lost, discoverer and date, number of knowers, what is close.

What was built:
- **Knowledge lives in people.** 61 items in five eras (`src/data/knowledge.js`), each with prerequisites, how it is
  found (by which work, by seeing what in the world) and what it changes (`fx`). The village only has a technique
  while someone alive knows it. When the last knower dies the item is marked lost in the chronicle and the tree.
- **Teaching.** A new `teach` action (AI minds can choose it, routines use it too), parents teach at home, children
  watch. Knowing *language*, *schools* and the like makes teaching faster.
- **Discovery** four ways: by doing (work with a related tag), by observation (seeing fire after lightning, seeds
  sprouting, ore in rock…), by experiment (`experiment` action and free-form `other` actions, judged by an AI that may
  only grant something within reach) and by the Lord's words at the shrine. Later eras are much harder.
- **The Lord's hints.** After a shrine talk an AI reads what the villager understood. A hint within reach makes them
  ponder it (much faster discovery, sometimes at once). A hint too far ahead becomes a myth: a story the village keeps,
  which gives the first steps towards it a small push.
- **Writing keeps knowledge.** Once someone knows *writing* (or the *alphabet*), what is known gets written down; lost
  written knowledge can be read again by people who can read.
- **What knowledge does.** Cooking, herbalism, pottery and medicine add years of life; clothing cuts winter cold;
  granaries slow spoilage; the plough adds yield; irrigation keeps fields growing in droughts; forestry and crop
  rotation make forests and soil recover; mud brick makes huts cheaper; knowing a craft makes that work faster.
- **Knowledge tab** in the panel: the tree by era with known, written, lost, within reach, rumoured and far items,
  discoverer and date, number of knowers, myths, and a detail view. The Villager tab shows what someone is pondering.
- Saves move to version 6 (old saves rebuild the tree from what people know).
- Fixed along the way: a pathfinding memory and a cache that leaked from one world into the next (only visible when
  several worlds run in one process, like the test harness or "new game" without reloading); fertility in a very small
  band now follows the mother's own hunger, not the village average.

**Done when:** you can watch the tree fill in on its own, and knowledge can be lost when its last knower dies.

### The pace of history (after Phase 2, from your feedback)
The first build went from the Stone Age to the Classical era in four generations. Now:
- **Ideas take time to settle.** Before anyone can work out something of an era, everything it builds on must have
  been part of village life for a while: 15 years (Stone Age), 40 (Neolithic), 80 (Bronze Age), 120 (Classical).
  Someone the Voice has set thinking about it waits half as long: your hints are how you speed history up.
- **Later eras need a society.** Bronze Age ideas need a chief and at least 30 people; Classical ones a council
  and at least 60.
- The Knowledge tab shows these as *not ready yet*, with what they wait for ("12 more years of cordage in village
  life", "a chief and at least 30 people"). "Era reached" now means the village knows at least half of that era.
- Without your help the Neolithic is reached after about 75 years, the Bronze Age takes several generations more
  and the Classical era centuries.

## Phase 3 – Society ✅
- ✅ 17. ★ Households, clans, lineage, inheritance.
- ✅ 18. ★ Emerging leadership: elders → chief → council; group decisions.
- ✅ 19. ★ Group AI minds (settlement council decides projects once a day).
- ✅ 20. Norms and laws, disputes, theft, punishment, reputation.
- ✅ 21. Trade: barter and market days. (Trade *between settlements* and coinage moved to Phase 5: there is one
  village until colonies exist, and coins need metal from ore found by exploring.)
- ✅ 22. Culture: myths, festivals, art, music, place names, stories that drift.
- ✅ 23. Conflict, kept tame: feuds between houses within the village. (Conflict *between settlements* moved to
  Phase 5, step 38.)

What was built:
- **Houses and lineage** (`sim/clans.js`). The children of Adam and Eva each found a house when they come of age;
  children belong to their father's house. A house of more than 30 living people splits: the elder with the most
  descendants founds a branch. Each house has a head (its eldest adult), a colour, a founder and a history.
  Everyone has a generation; grandparents are remembered after they die.
- **Inheritance.** What someone carried goes to their heir (partner, eldest child, eldest sibling); a hut with
  nobody left to own it goes to the heir. Shown on the Villager tab.
- **Reputation.** Teaching, healing, giving, building and discoveries raise it; theft, violence and punishments
  lower it. It decides who leads.
- **Leaders** (`sim/society.js`). A band is led by its eldest; at 12 adults the elders choose a chief (by
  standing: reputation, years, skill, friends, house); a new chief when the old one dies, grows too old or loses
  trust, and the old chief's children are favoured more as chiefs follow chiefs. With three houses of three adults
  and 30 adults, the heads of the houses sit in council (with the *councils* knowledge, the whole village chooses).
- **Group decisions, once a day.** Rulings on open cases, the village project (more food, ready for winter,
  homes for all, spare the forest, honour the Voice, teach the young, crafts and trade, a feast), a new custom, a
  festival, peace between feuding houses. The project shifts workers between jobs and changes what idle people do.
- **The council's own mind** (`ai/council.js`). With AI on, one call speaks for the leaders as those people would
  decide; the answer is checked (exile only for someone who offended again and again), and the rules fill in
  whatever it leaves out.
- **Customs and laws.** Customs come from the first wrong of a kind (do not steal, do not strike, trade fairly), from
  hunger (share), from having a chief (heed the elders) and from burial (remember the dead). Upheld, they grow
  stronger; ignored, they fade over decades; with *written law* they are written down and never fade. A strong
  custom makes people less likely to break it.
- **Crimes and judgement.** Hungry people with nothing to eat may steal food; the cold-hearted sometimes take tools;
  hot tempers may strike someone; cold traders may cheat. Witnesses and victims bring cases; unseen thefts stay
  hidden. Punishments go from a warning, giving back twice, three days' work for the village and public shame to
  being driven out (only after repeated offences).
- **Trade** (`sim/trade.js`). People who need something (a hunter without a spear, a healer without herbs, a
  hungry person) offer what they have to spare. Values are guessed roughly until people can count; with weights
  and measures they are exact and nobody can cheat. With *markets*, the fifth day of each season is market day.
- **Culture** (`sim/culture.js`). Each village has its own sounds for words. People who tell stories name the
  river, lake, pond, spring, fords, shores, the wood, the shrine, the fields and the graves (shown on the map),
  and the village gets its name when the first chief is chosen. Stories are made from what happens (how it began,
  the first death, floods, droughts, discoveries, the first chief, the driven out, words of the Voice), told by the
  fire in the evening, and they change as they are retold (names become "the first mother and father", numbers grow,
  places are forgotten) until they are written down; a story nobody alive knows is lost. Festivals (harvest,
  midwinter, sowing, the ancestors) are founded by the leaders and held every year: people gather, feast, sing
  (with the new *music* knowledge) and grudges between houses soften. People with *cave art* paint.
- **Society tab**: leaders and earlier chiefs, the project, customs and laws, cases and verdicts, houses and feuds,
  festivals, stories (now and as first told), places, paintings. The Villager tab shows house, generation,
  standing, role, grandparents, heir and the stories someone knows. AI minds are told all of this and can barter,
  steal, accuse, tell stories, paint and celebrate.
- Saves move to version 7.

## Phase 4 – Faith as a system ✅
- ✅ 24. ★ Typed questions to The Lord (discovery, dispute, grief, decision). Hints within reach speed up
  discovery; hints too advanced are misunderstood and become myth.
- ✅ 25. ★ Religions as entities: name, founder, holy site, tenets from the Lord's words as understood,
  rituals, taboos, followers. Doctrine drifts as it spreads.
- ✅ 26. ★ Sects and schisms that still address The Lord. (Sects *founding colonies* moved to Phase 5, step 38:
  there is nowhere to go until the world is larger.)
- ✅ 27. ★ Practice: daily prayer, offerings, seasonal festivals, burial rites, naming, taboos, pilgrimage, temples.
- ✅ 28. ★ Attribution: events are credited to (or blamed on) The Lord.
- ✅ 29. ★ Commandments become weighted norms; compliance depends on faith.
- ✅ 30. ★ Priests/prophets as representatives; holy texts once writing exists.
- ✅ 31. Altars away from the shrine. (Altars in *remote settlements* come with the settlements, Phase 5.)
- ✅ 32. A stronger devil: sects, false prophets, temptations tied to new technology.

What was built:
- **Typed prayers** (`sim/faith.js` typedPrayer). Besides everyday prayers, people now bring the Lord particular
  questions: grief (someone close has just died), a dispute (a wrong done to them that is still waiting for
  judgement), a decision (leaders asking which work the village should put first) and the world (something they
  almost understand). The inbox shows which kind with an icon, and where they prayed (at the shrine or an altar).
  When you call them, the conversation starts from what they asked.
- **What your words become** (`ai/faith-judge.js`). After each answer the villager takes teachings from it: with AI
  on, picked from a fixed list of fifteen teachings and put in their own words (and checked); without AI, by the
  words you used. Your answer to a dispute can settle it (forgive, warn, give back, work, shame, drive out) if the
  leaders are faithful enough to listen; your answer to a decision can change the village's work; an answer in
  grief comforts. Hints at knowledge still go through the research judge from Phase 2.
- **Religions** (`sim/faith.js`). Once three people have heard you (or one devout person has heard you twice), the
  one who heard you most gathers the faithful: a religion with a name in the village's own language, a founder, a
  high priest, a holy place and the teachings heard so far. Others join when they hear it preached and their faith
  is high enough; children follow their mother's faith; those whose faith runs out leave it. Someone who has heard
  you three times and believes is called a prophet.
- **Doctrine drift.** Each teaching has several readings (stricter, looser); preaching can shift it to another
  reading ("Be kind to one another" may become "Be kind to those of your own house"). The Faith tab shows each
  teaching now and as first heard. Once the village can write, the teachings are written down as a holy text and
  stop changing.
- **Sects and false prophets.** A large faith whose teachings have drifted, or who hears the shadow, may split over
  one reading: a hot-tempered or devout follower founds a sect with its own name and holy place, and their kin and
  friends follow. Someone the shadow has whispered to again and again, and who is cold-hearted, may claim the
  Voice spoke to them and found a false faith with a false teaching (the pink fruit is a gift; the strong may take
  what they need), drawing in others the shadow has touched. All of them still pray to you.
- **Commandments.** A teaching that matches a custom (do not steal, share, do not strike, pray each morning, bring
  offerings, do not eat the pink fruit, do not marry kin, rest on the ninth day, honour the dead, care for the
  land, teach the young, heed the elders) becomes a commandment of the village, held as strongly as its share of
  believers and their faith. Believers keep it more the more devout they are; others keep it less.
- **Practice** (`sim/actions-faith.js`). Morning worship, a rest day every ninth day, offerings at the shrine,
  sharing food with the hungry, mourning at a fresh grave (family and friends gather), priests blessing newborns,
  a yearly pilgrimage to the holy place. Eating the pink fruit where it is forbidden is sacrilege and can be judged.
  Marrying kin is avoided where it is forbidden, but only once there is someone else to marry.
- **Signs.** Disasters are taken as punishment by the devout (and commandments grow stronger) or as a reason for
  doubt by the faithless; good harvests, healings, children and rain after a prayer are taken as blessings;
  discoveries after your hint strengthen faith.
- **Holy places.** New buildings: an altar (at a sect's holy place), standing stones (with *megaliths*, 25 people)
  and a stone temple (with *temples*, 60 people). Prayers at a nearer altar reach you too.
- **A stronger shadow** (`sim/devil.js`). Each whisper now tempts towards something: greed (with storage), drink
  (with fermentation), pride (with writing), envy, sloth, the pink fruit, doubt. Someone with strong faith may
  resist; whoever gives in steals and cheats more (greed), works less (sloth), rages (drink), turns against the
  chief (pride) or someone richer (envy), loses faith (doubt) or goes for the pink fruit. AI whispers are told which
  temptation to use.
- **Faith tab**: faiths and sects with founder, high priest, prophets, holy place, followers, holy text and
  teachings (now and as first heard); commandments; signs; offerings, pilgrimages and holy buildings; your words
  and how they were understood. The Villager tab shows someone's faith, role, the commandments they keep, the
  shadow's whispers and any temptation. AI minds are told their faith and teachings and can worship, offer,
  mourn, go on pilgrimage and bless.
- **Lighter skin.** Villagers are drawn with light skin tones; old saves move each person to the matching new tone.
- Saves move to version 8. The test harness has a `--lord N` option: a stand-in for you answers a prayer every N
  days, so faith can be tested over 100 years without a player.

## Phase 5 – A vast world ✅
- ✅ 33. ★ Chunked procedural world around Eden: biomes, ores far away.
- ✅ 34. ★ Simulation level of detail: distant settlements simulated abstractly.
- ✅ 35. ★ Hierarchical pathfinding.
- ✅ 36. ★ Fog of war as knowledge; maps as technology.
- ✅ 37. ★ Sea travel gated by tech: raft → canoe → sail → ship.
- ✅ 38. ★ Expeditions and colonies (sects may found their own); trade and (tame) conflict between settlements;
  coinage once metal is found; altars in remote settlements.
- ✅ 39. Roads from foot traffic.

What was built:
- **The world around Eden** (`world/macro.js`, `data/world.js`). Eden is one region of a world 81 × 81 regions
  wide, each about the size of the island. It is made from the world's seed, 8 × 8 regions at a time and only when
  something looks at it: open and shallow sea, coast, grassland, forest, hills, mountains, marsh, dry steppe, desert
  and cold tundra (colder to the north and south). Eden is ringed by sea, with land a raft can reach. Ores are far
  away, because the island has none: obsidian from 3 regions out, copper 4, amber 5, tin 7, iron 9, gold 10.
- **Boats** (step 37). A raft needs cordage and fishing (new knowledge); the dugout canoe now builds on the raft;
  then sail and galleys. A raft carries 4 people over one stretch of shallow water, a canoe 6 over two, a sailing
  boat 12 across open sea, a galley 30 far away. Boats are built on the shore like any building, and the village
  builds a better one when it learns how.
- **Voyages** (step 38). Once a day the village decides whether to go: to see what lies beyond (the bold and
  curious go), to fetch ore it needs, to trade with a colony, or to found one when Eden is crowded. The crew walk to
  the boat and wait aboard, take food from the stores and sail out (you see the boat leave). While they are away
  they are not in the village: they travel region by region, may drown, be lost in a storm (winter is worse), be
  hurt or die in the wild, and grow old. They come home to the shore with what they saw, found and brought. The
  council can make "beyond the sea" the village's work.
- **Pathfinding at two levels** (step 35). Between regions the way is found on the region map (by boat or on foot,
  with each boat's reach); on the island, by tiles as before. Sea ways that are used often become known routes,
  then sea roads, and are quicker.
- **Knowledge of the world** (step 36). The village knows only what its living people have seen. When the last
  person who saw a land dies, it is forgotten, unless the village can draw maps: then what explorers saw is
  charted and kept. Lands are named in the village's language (the Noshiala Plain, Wutiael Bay).
- **Ore and metal.** Copper smelting, bronze and iron can only be worked out once their ore is in the village.
  With coinage, copper is struck into coins, paid on market day for work and taken in barter.
- **Colonies** (step 34). A colony is a whole village kept as short records and numbers and run once a day: food by
  its land and season, partners, children, old age and hunger, slow learning, goods from its land for trade. It
  raises an altar if it has a faith, and its people pray to you from there: you can answer them at once, from the
  shrine. A sect may leave Eden to found its own colony. Colonies may starve out, rule themselves, quarrel with
  Eden (raiders take food from the stores when it turns bitter; the leaders send gifts for peace) and with each
  other. Traders carry goods and knowledge both ways, can give short measure, and sometimes bring someone back.
- **Roads** (step 39, `sim/roads.js`). Every step wears the ground; ground walked every day becomes a trail, and
  with the roads knowledge the busiest trails are paved. Trails and roads are quicker and the pathfinder prefers
  them; trails no one walks grow over.
- **World map and World tab.** Press M (or 🗺 World) for the map of the world as Eden knows it: charted lands,
  remembered lands (faded), fog, colonies, boats at sea, finds and sea roads. The World tab lists boats, voyages,
  colonies and how they feel about Eden, finds, coins and roads. AI minds are told what they know of the world.
- Saves move to version 9. The test harness prints the best boat, regions known, voyages, finds, colonies and
  trails.

## Phase 6 – AI architecture ✅
- ✅ 40. ★ Tiered minds: AI for important people, routines for the rest.
- ✅ 41. ★ Structured long-term memory with importance and yearly reflection.
- ✅ 42. ★ World-judge AI for free-form actions, always validated.
- ✅ 43. AI budget scheduler.

What was built:
- **Tiered minds** (`ai/tiers.js`). Each game day, and whenever you pick someone, the village is ranked by how
  much each person matters right now: the one you speak to or watch, the chief and council, the high priest and
  prophets, those who have heard you, those praying to you, the accused, explorers about to sail, those the
  shadow works on, the family of the one you watch. The top few (Options: *Key minds*, 6 by default) are **key
  minds**: they think with the AI at the usual pace and reflect on their years with it. The next twelve are
  **aware**: the AI now and then (four times less often). Everyone else is **routine**: the rules, which already
  run work, love, prayer and grief for all. The Villager tab says which and why.
- **Memory with importance** (`state.js` remember, `sim/memory.js`). Every memory has an importance from 1 to 10
  (a death 10, the Voice 9, a birth or exile 8, love, judgement or a voyage 7, a wound or a whisper 6, something
  learned 5, everyday things 3). When there are too many, the least important and oldest go first, never the
  newest. Minds are shown the memories that matter most, not just the latest. Memories with weight are marked in
  the Villager tab.
- **Yearly reflection.** On the first morning of each year everyone looks back: the year's weightiest memories
  become a line of their life story ("In year 31: Ana died; and I was judged for stealing"), and the small things
  of the year are let go. Key people may then reflect with the AI: one or two sentences in their own words and a
  lesson they now hold, checked before it is kept. Minds are told their life so far; the Villager tab shows it.
- **The world judge for free-form actions** (`ai/judge.js`, `sim/freeform.js`). When a mind tries something of
  its own ("carve a flute", "tell a joke", "hide food"), the AI judge says what comes of it, but only as effects
  from a fixed menu, and every one is checked before it happens: mood ±10; feelings towards someone actually
  nearby ±15 (they feel half); energy or company ±20 (effort may cost food and water, never give it); items only
  lost if carried, gained only if a source is right there (at most 2) or a known recipe can make them from what
  they carry; practice in a skill; a small hurt; knowledge only through the research tree when within reach. At
  most four effects; anything else is dropped. Without the AI, the rules give a memory and a little mood.
- **The AI budget** (`ai/budget.js`). Every AI call is paid for from one bucket that refills at a set number of
  calls a minute (Options: *AI budget*, 4 to 40, 12 by default), with priorities: your words at the shrine always
  go through; the leaders and the judges come next; whispers and key minds only spend while a reserve is left;
  aware minds and yearly reflections only from what is left over. A refused call falls back to the rules, as with
  the AI off, and a rate-limit from the service pauses the low-priority calls. Options shows how many people are
  key, aware and routine, and how the calls of the last ten minutes were spent.
- Minds are now told that boats can cross the sea (Phase 5). Saves move to version 10 (old memories get an
  importance; everyone starts a life story). The test harness prints key/aware/routine, memories per person and
  years of life story.

## Phase 7 – Following along ✅
- ✅ 44. ★ History book / timeline and graphs.
- ✅ 45. ★ Faith panel: a first Faith tab exists since Phase 4; this step adds a family tree of faiths, followers
  over time and a map of holy places.
- ✅ 46. Filterable notifications.

What was built:
- **A record of every year** (`sim/history.js`). At the start of each year the village is written down: people,
  births and deaths that year, knowledge held, the era, food put by, health, faith, the followers of each faith,
  and the world beyond the sea. It is kept for the whole game.
- **The history book.** Firsts, faith, disasters, new eras and the deaths of those who led or prophesied are kept
  in a book for the whole game (the chronicle only keeps its latest 500 lines). Old saves start the book from
  their chronicle.
- **History tab** (`ui/history-panel.js`, `ui/charts.js`). Graphs of people, births and deaths, knowledge, food
  put by, faith and (once there are colonies) people beyond the sea: one measure per graph, thin lines, the latest
  value at the end of each line, a legend when there are two, a crosshair that reads out every line at the year
  under the pointer, and a table of the numbers under each graph. Below, the history book year by year, with a
  filter by kind.
- **Faith tab** additions: the family of faiths (which sect broke from which, when, how many follow it now, those
  gone and those that left over the sea), followers of each faith over the years, and a map of the island with the
  shrine, altars (in their faith's colour), standing stones, temples and each faith's holy place. Faiths now take
  their colours from a fixed order checked for colour-blind readers.
- **Filterable news.** Every line of news has a kind: births, love and deaths; faith and the Voice; leaders,
  houses and law; discoveries; beyond the sea and roads; disasters. In Options you choose which kinds pop up at the
  bottom of the screen; the Chronicle and the history book can be filtered by kind.
- Saves move to version 11.

## Phase 8 – Open threads ✅
The four things left open after Phase 7, taken as one phase.
- ✅ 47. Seed 3 grew slowly: found and fixed (it was not chance).
- ✅ 48. ★ Wood: the forest lasts in big villages.
- ✅ 49. ★ Thirst: nobody dies of thirst next to a river.
- ✅ 50. Speed: big villages run about twice as fast.

What was found and built:
- **Seed 3 (47).** Two causes. First, single adults stopped courting: in the rule brain, looking for a partner
  came after "carry fewer than three food → go gathering", and a village that puts every bit of food in its sheds
  never got past that line. At year 100 seed 3 had fifteen women and over twenty men aged 17–36 who liked each
  other a great deal and never paired. Courtship now comes before the everyday chores, and people court the one
  they are fondest of instead of whoever is nearest, so liking grows into a bond. Second, seed 3's first
  generation was mostly sons (four women to eleven men at year 45): in a village under 60 people the next child
  now leans gently toward the sex that is short (before, only when there were none at all). Also: the only woman
  who can still bear children is ten times less likely to die in childbirth, so one unlucky birth cannot end the
  island in its first years (it did once in testing: Eva died in year 1 and only men were left).
  With everyone able to pair, a woman could have a child every two and a half years from 16 to 42, and a big
  village grew children faster than hands to feed them (seed 2 at year 115: 286 children to 267 working adults,
  then 228 starved within two years). Now a mother with several small children is less likely to conceive again,
  fewer children come after 35, and when children begin to outnumber the working adults the village has fewer.
- **Wood (48).** Villages cut far more than they used (10,000–16,000 wood in the sheds by year 60–80, against a
  need of 40–60), wore every tree down (trees cut 200+ times regrew as slowly as possible) and then ran short as
  they grew: 14,000 wood at year 81 fell to 10 by year 101. Now nobody cuts for the store once it holds plenty
  (twice what is needed plus a stock per person); idle builders and spare hands forage instead. With forestry,
  woodcutters coppice (take what a tree can spare and leave it standing to grow again, moving on to the next tree
  to fill a load) and plant saplings by the forest, away from houses, fields and the shrine; a tended forest can
  hold twice as many trees (was 30% more). Old cuts heal by half each year (was one a year). Fires: one for every
  ten people up to 150, then one for every 25 more (737 people had 74 fires, more than the forest could feed);
  from autumn, and whenever a cold night is near, they are kept going; in the warm weeks only about one for every
  25 people is kept lit for cooking.
- **Thirst (49).** Reproduced in a village of 812 (from an old-code run to year 130): 6 thirst deaths in one year.
  Causes and fixes: people walked to the river bank nearest in a straight line, and when there was no way there
  (across the river, or walled in) tried it again and again; now they look for the nearest bank they can actually
  reach. Trees spreading on their own could shut someone into a pocket of ground with no way out; now nothing
  solid (a tree, a sapling, a building) may be put where it would close a pocket, and anyone already shut in
  pushes through. Dangerous thirst (or hunger) now breaks off whatever someone is doing; before, they finished a
  long walk for wood first. A small child with no family left is taken in by someone from their hut or a woman of
  the village. Building sites nobody can reach are given up after 40 tries and their materials go to the shed.
  After the fixes: no thirst deaths in a year of the same 812-person village.
- **Speed (50).** Same 812-person village, one game year: 98 s before, 55 s now (1.8×). A search that found no way
  is remembered for an hour (one walled-in site cost a full search for everyone, every tick); a short stroll uses a
  short search; who is near and who can watch whom are looked up in 8 × 8 cells instead of across the village;
  current disasters, reputation and who needs a healer are worked out once per moment; what a person's knowledge
  adds up to is kept until they learn something; feelings fade every sixth day in one go (same pace); illness
  spreads only to people near or under the same roof; the nearest object no longer sorts the whole list.
- Tests: 15 new unit tests (`tests/unit/phase8.test.mjs`). The test harness can save the world at chosen years
  (`--saveat 100,120`), to continue or profile from, and prints the trees (with wood / all).

---

## Phase 9 – Play and feel ✅
Asked for after Phase 8: restarting showed a pop-up in the corner of the viewer instead of a question, there was
no way to play full screen, and the screen should be better, funnier and more animated.
- ✅ 51. ★ Nothing on the page may stop the game: questions are asked in the page, one bad frame no longer stops it.
- ✅ 52. Full screen, and the whole screen for the world.
- ✅ 53. A livelier screen: start screen, top bar, panel, news.
- ✅ 54. Big moments show in the world, and villagers react when you poke them.

What was found and built:
- **Questions in the page (51).** The viewer runs the page in a sandbox that refuses the browser's own question
  boxes, so "Delete save and restart" only showed a notice in the corner and did nothing. Every question is now a
  dialog inside the page (Esc or a click outside says no), and starting over goes back to the start screen without
  reloading. Two more faults turned up: the night lighting used a name that did not exist (`INHUT`), so on the first
  night after a hut was built the frame loop stopped for good and the world froze; and on narrow screens the world
  was centred behind the lower panel. Both are fixed, and the frame loop now reports an error once and keeps going.
  The canvas also checks its size every frame, for viewers that open the page before it has a size.
- **Full screen (52).** A full-screen button (Shift+F). If the viewer refuses full screen, the panel is hidden
  instead. The panel button (H) slides the panel away and gives the world the whole screen; the choice is
  remembered.
- **A livelier screen (53).** An animated start screen (drifting clouds, a breathing sun, two little villagers
  walking past, butterflies, the title dropping in letter by letter, a changing joke line under it). The top bar
  has a small sky that shows the sun or the moon moving with the hour, a season badge, the temperature in colour,
  and a population counter that bumps and shows +1 or −1. Buttons squish when pressed; the speed in use glows.
  The tabs have icons, a sliding marker and a little wiggle; their content fades in. The villager card has a
  moving portrait, a face for their mood, and need bars that glide and pulse when low. The shrine has a candle
  that flickers, and unanswered prayers glow. News comes as cards that slide in, stack up to four, carry the icon
  and colour of their kind, and show how long they will stay; click one to send it away. Time skipping has a
  striped progress bar. Rounded fonts (Fredoka and Nunito) where the viewer can load them.
- **Moments in the world (54).** Hearts when two become partners, a burst and "Welcome!" at a birth, a small
  ghost that drifts up when someone dies, a light bulb (and confetti for a first discovery) over a new idea, dust
  and confetti when a building stands, a shake when disaster strikes. People in a bad way show a sign over their
  head (thirsty, hungry, ill, worn out, lonely). Speech bubbles pop in. Click a villager to poke them: they hop and
  say something that depends on how they are (asleep, a child, thirsty, poked too often…). Double-click follows
  someone; zoom glides toward the pointer (wheel, + and −). All of this is drawing only: the seeded world is the
  same as before (checked over 30 years), and it all stops for people who ask their system for less motion.
- Tests: the restart check now answers the dialog in the page and makes sure no browser box appears; a new
  browser check plays three years, runs a night with huts, hides and shows the panel and pokes a villager.

## Phase 10 – The Lord's hand ✅
Asked for after Phase 9 (ideas 1 and 2 of the list): The Lord should be able to do something besides speak, at a
price, and the game should have goals to reach.
- ✅ 55. ★ Grace: what the village's faith gives The Lord to spend.
- ✅ 56. ★ Eight miracles, each with a price and a wait.
- ✅ 57. The Book of Deeds: 46 goals that reward grace.

What was built:
- **Grace (55).** Once the shrine stands, The Lord gains grace every morning: 1, plus a quarter of the faith of
  everyone aged 10 or more. It is kept up to a ceiling that grows with the village (100 plus half a point per
  person, at most 300). The orb in the top bar shows how full it is, with the number beside it.
- **Miracles (56).** A row of buttons above the world; each shows its price, a ring that fills while it waits,
  and why it cannot be used yet (no shrine, waiting, not enough grace):

  | Miracle | Grace | Wait | What it does |
  |---|---|---|---|
  | Rain | 20 | 9 days | ends a drought; fields grow, bushes and fruit trees fill |
  | Blessing | 25 | 18 days | fields richer and further on, all fruit and bushes full |
  | Healing | 12 | 1 day | heals one villager (the one selected, or click one) |
  | Manna | 30 | 18 days | dried food appears in the store, two portions per person (10 to 400) |
  | Calm | 18 | 9 days | ends a storm, a hard winter, a flood or a wildfire; every fire flares up |
  | A sign | 15 | 6 days | a rainbow over the island; everyone's faith rises |
  | Forest | 25 | 18 days | every tree full of wood again, and up to 12 new ones (never on paths) |
  | Lightning | 10 | 1 day | aim it: it drives off the dark whisperer for 9 days, splits a tree for wood, frightens anyone near |

  People see what happened and remember it; the effect on their faith is smaller each time if miracles come
  often (after one miracle in the last 9 days a new one has two thirds of the effect, after three only 40%). Every miracle is written in the chronicle. Each has
  its own picture in the world: rain and a rainbow over the screen, rays of sun, a beam of light, sparkles,
  falling manna, leaves, a flash and a bolt.
- **The Book of Deeds (57).** 46 deeds in eight groups (Beginnings, People, Knowledge, Faith, Society, The world,
  The Lord, Endurance): from the first hut and the first child to a council, a colony, a hundred people or a
  hundred years. Each gives grace when reached and is announced with a banner. The book (B, or the orb in the
  top bar) shows what is done and what is not, and the last 12 miracles. Old saves have their deeds counted
  silently when loaded, so they do not set off dozens of banners.
- Saves are now version 12 (The Lord's grace and the deeds).
- Tests: 9 new unit tests (`tests/unit/phase10.test.mjs`) and a browser check that fills the grace, works a
  sign, aims lightning and opens the book. The test harness has a stand-in Lord who uses the powers
  (`--powers 2`: rain in a drought, healing, calm, manna when food runs out, forest when it thins, lightning on
  the whisperer, and a sign at most once a year).
- **100-year runs with the powers** (five seeds, `--lord 4 --powers 2`): every village survives, with 69, 158,
  105, 138 and 120 people at year 100 (113–154 without powers; seed 1 had only 2 births between years 21 and 41,
  while seeds 2 and 4 grew faster than before). No deaths from hunger, cold or thirst in any of them. The Lord
  worked 161–185 miracles per village (mostly calm and signs) and reached 31–33 of the 46 deeds.

## Phase 11 – Sound ✅
Asked for after Phase 9 (idea 3 of the list). Everything is made in the browser while you play (Web Audio), so
the page stays one file with no sound files in it.
- ✅ 58. ★ The island sounds alive: birds, crickets, wind, the river, rain and fire.
- ✅ 59. A quiet tune for each season.
- ✅ 60. A sound for every big moment, every miracle and every button, with volume and a mute.

What was built:
- **Nature (58).** Birds sing by day (often in spring, now and then in summer and autumn, rarely in winter) and
  never at night or in a storm. Crickets chirp on summer and autumn nights. The wind rises in winter, more in a
  hard winter and most in a storm. The river murmurs, quieter under winter ice and when you zoom out. Rain is
  heard in a storm and after the rain miracle, and a wildfire crackles.
- **Music (59).** A slow tune that wanders over a five-note scale, with a soft chord every few bars. Each season
  has its own key and pace: spring is lively and bright, summer warm and slower, autumn and winter in a minor key,
  winter the slowest and sparsest. At night it slows down and leaves more silence.
- **Moments (60).** A rising chime at a birth, a low note at a death, two bells when two become partners, a bright
  ding for a first discovery, knocks and a "ta-da" when a building stands, a rumble for a disaster, a small
  fanfare for a deed, a bell for a prayer at the shrine, a boing when you poke a villager (higher for a child),
  soft clicks for buttons and tabs, and a "no" when a power cannot be used. Each miracle has its own sound
  (rain, sparkles, a warm chord, a thunderclap…). The same sound is not repeated within a moment, so a busy
  village at ×16 does not turn into noise, and nothing plays while skipping time.
- **Control.** A speaker button in the top bar and the V key turn sound off and on. Options has a volume for all
  of it, the music, nature and the effects. These are kept in this browser, not in the save, because they belong
  to whoever is playing. Browsers allow sound only after a click, so it starts with the first click or key.
  It works inside the claude.ai viewer (checked in its sandbox).
- The simulation is unchanged: the sound only listens to what happens.
- Tests: 6 new unit tests (`tests/unit/phase11.test.mjs`: what the island sounds like by season, hour and weather,
  one tune per season, a sound for every miracle, nothing breaks without audio) and a browser check that starts
  the sound with a click, plays every sound, mutes with V and keeps the Options levels. Measured in the browser:
  real sound comes out, and the loudest effect (lightning) stays well below clipping.

## Phase 12 – Trade between areas ✅
Asked for after Phase 9 (idea 5 of the list): areas with more wood (and other things) than the village has,
that trade with it.
- ✅ 61. ★ Work camps in the near lands: crews sail over, work for a few days and bring a boatload home.
- ✅ 62. ★ Colonies live off their land and ship what they have to spare.
- ✅ 63. Prices that follow what is scarce, and the marketplace.
- ✅ 64. Seeing it: the Trade section, camps on the world map, trade deeds.

What was built:
- **Prices (63).** Every morning the village weighs what it has of food, wood, stone, salt, herbs, furs and clay
  against what it needs (wood for fires and building sites, stone for sites, salt once it salts, herbs for the
  sick, food for half a year). A good it is short of becomes dear (up to ×3), a full shed makes it cheap (down to
  about ×0.35). Prices move a third of the way each day, so one big delivery does not swing them. Barter between
  villagers follows them partly (the square root: habit counts most). Tools and jars keep their worth.
- **Work camps (61).** Once the village has a boat, when it is short of something (price ×1.25 or more, or wood
  while the island's forest is thin) and knows a land within reach that has it, a crew of 3–6 fit adults (not the
  healers or priests) sails there, works six days and brings home what the boat holds (raft 60, canoe 100,
  sailing boat 250, galley 600):

  | Camp | Land | Per worker per day | Needs |
  |---|---|---|---|
  | timber camp | forest | 5 wood | – |
  | quarry | hills, mountains | 3 stone | – |
  | salt pans | coast, desert | 1.2 salt | salting |
  | fishing camp | coast | 2.5 dried fish | drying |
  | wild grain | grassland | 3 grain | farming |
  | herb gardens | marsh | 1 herbs | herbalism |
  | trapping camp | steppe, tundra, forest | 0.4 furs | hunting |

  A camp that is used again grows: every third trip it brings a quarter more, and after nine trips it is an
  outpost. Crews prefer a camp they know. The sea and the wild are as dangerous as on any voyage. A village with
  camps builds a second boat.
- **Colonies (62).** A colony now has more of what its land gives than it needs: a forest colony timber, a hill
  colony stone, a coast colony salt and dried fish. Traders bring home what Eden is shortest of first, as much as
  the boat holds; colonies give more the more they like Eden, and like it a little less if Eden takes far more than
  it brings. When a colony has what Eden is short of, traders go much more often (every half year or so).
- **The marketplace (63).** With the knowledge of markets and 30 people the village builds a marketplace (stalls
  with striped awnings, a flag on market day). Prices are called out there, so guesses in barter are half as rough.
- **Seeing it (64).** The Village tab has a Trade section: the prices against normal (red when short, green when
  plentiful, arrows for the last season), the camps (trips, what they brought, when a crew was last there), and
  what came home from camps, colonies and ore trips. The world map shows each camp with its sign and a dotted line
  home. Five new deeds in a new group, Trade: Over the Water for Wood, Home Away from Home (an outpost), Special
  Delivery (a colony's goods), Import Business (a thousand goods) and Market Day. The villagers know about the
  camps (the AI minds are told).
- Saves are now version 13 (camps; prices are worked out again when a world loads).
- Tests: 7 new unit tests (`tests/unit/phase12.test.mjs`) and a browser check for the Trade section and the map.
  The barter test now sets prices to normal (a world with no food yet makes food dear).
- **100-year runs** (five seeds, `--lord 4 --powers 2`): every village survives, with 67, 154, 96, 156 and 114
  people at year 100 (Phase 10: 69–158). Camps start once a boat is built (years 70–90): 2–5 camps per village,
  for salt, stone, furs and, in seed 2, wood (4 trips, 400 wood); a colony in seed 2 sent 129 stone home. In the
  first century the island's forest stays full, so wood is mostly cheap (×0.6–1.3) and timber camps are rare.
  Deaths: one from hunger in all five runs; one raft crew of four was lost at sea (seed 3).
- **A longer run** (seed 1, 135 years, without powers, to compare with Phase 8 where wood ran short): timber camps
  start at year 105 when wood gets dear and make 42 trips by year 136, bringing 3,960 wood; a colony sends 779
  grain. The island's forest stays fuller (294–297 of 300 trees with wood at years 121–136; Phase 8: 264 at 131).
  The sheds still run low at times in a village this size (78 of 240 wanted at year 131; Phase 8: 68 of 250),
  because the village keeps growing (408 people at year 136). Deaths over 135 years: 2 from cold, none from hunger.

## Phase 13 – The village grows visibly ✅
Asked for after Phase 9 (idea 6 of the list): the village visibly ages, from huts to houses, stone, walls.
- ✅ 65. ★ Homes that improve with what the village knows: hut → mud-brick cottage → tiled house.
- ✅ 66. Wells among the houses, walls with a gatehouse, a village square.
- ✅ 67. Seeing it: new looks for homes, gardens, chimney smoke, fences round the fields, the square and the walls.
- ✅ 68. Then and now: a picture of the village every ten years in the History tab; six deeds.

What was built:
- **Better homes (65).** Once the village knows mud brick, the family that has lived longest in a plain hut gets
  a cottage (6 clay, 4 wood, 2 stone) built beside the old one; with the kiln it becomes a house of fired brick
  with a tiled roof (10 clay, 4 wood, 6 stone). When it stands the family moves in, the old hut is pulled down and
  the chronicle says so. A cottage rests people 15% better and keeps illness away 20% better; a tiled house 30%
  and 40%. It is still a home for at most 8 people. Builders rebuild one home at a time (one per 50 people), never
  while anyone has no home, and only when someone who can build also can get every material (clay needs pottery).
  A new household's first home is built as well as the village can, not as a hut that is rebuilt at once.
- **Wells, walls, the square (66).** With mud brick and 20 people a well (8 stone, 2 wood) is dug among the houses,
  one per 40 people; people drink from it as from the river bank. With the knowledge of town walls and 80 people
  the village builds a gatehouse (30 stone, 10 wood) and a ring wall around the houses, and raids from bitter
  colonies become rare (a third as likely). Once there is a chief or council and 30 people the ground around the
  shrine is paved as a square.
- **Seeing it (67).** Cottages of mud brick with thatch, houses of red brick with tiles, windows that glow at night,
  smoke from the chimneys when it is cold or dark, small gardens beside the homes, fences round the fields once
  animals are kept, the paved square and a ring of stone wall with a gap at the gate (it does not cross the river).
- **Then and now (68).** Every ten years (and in year 1) the village is remembered as it stood: homes and their
  kind, sheds, fires, fields, the shrine and temple, wells, the gate, the market, the walls and the square. The
  History tab draws it on the island map with a slider from the first picture to now, and a line such as "Year 41
  · 32 people · 7 homes (1 hut, 6 tiled houses) · walled". Six deeds in a new group, The village: Moving Up, Roof
  over Our Heads, Well, Well, Well, Meet Me in the Square, Good Fences (walls) and No More Mud Huts (ten homes or
  more, all of brick).
- **Two fixes found on the way** (in test runs that taught the village mud brick early):
  - A building site that waits for something nobody can get (clay, when nobody knows pottery) drew people who
    walked there and gave up again, over and over, until the village stopped farming and starved. Now nobody
    picks a site they cannot supply, and the planner does not mark one.
  - Nothing solid may be put where it shuts open ground in. The old test only asked that the ground around still
    led to 24 tiles, and a new house closed a ring of buildings round exactly 24: ten people inside died of
    thirst. Now every open tile round a new building, tree or rock must still reach every other one. Someone who is
    shut in anyway (in fewer than 400 tiles) pushes through when no way is found.
- Saves are now version 14 (the pictures, `G.snaps`). `tests/sim.mjs` has a `homes` column (huts/cottages/tiled
  houses, wells, W for walls, M for a market) and `--teach k1,k2@Y` to give every adult some knowledge at year Y.
- Tests: 7 new unit tests (`tests/unit/phase13.test.mjs`) and a browser check for the new looks and then-and-now.
- **100-year runs** (five seeds, `--lord 4 --powers 2`): every village survives, with 67, 159, 96, 144 and 117
  people at year 100 (Phase 12: 67–156), and nobody died of hunger, thirst or cold. No village learns mud brick in
  its first century, so these runs look as before; the new homes come in the second century, or sooner when the
  Lord teaches mud brick.
- **The same runs with pottery, mud brick, the kiln and town walls taught at year 50** (`--teach`): every village
  survives, with 49, 175, 110, 163 and 120 people at year 100. All homes are tiled houses within ten years (14, 45,
  26, 39 and 29 of them at year 100), with 2–5 wells, and four of the five villages are walled by year 81–101. No
  deaths from hunger, thirst or cold, and no shut-in pockets of ground on any of the five maps at year 100 (before
  the fixes: ten thirst deaths in seed 3, and a village without pottery that starved).

## The colony plan (Phases 14–19)
Asked for on 2026-12-14: "can we build this game to a space ship drop on an alien (breathable planet) instead?"
Five colonists land on a patch of land four times as large as the old island; instead of a shrine there is the
ship's AI, connected to an energy source that runs on biofuel. The owner's choices:
- **Keep Eden, make it alien:** the same game and page, with an alien look in the style of the owner's painting
  (teal and sea-green sky and water, magenta, crimson and violet plants, dark violet trunks, pink-red ground).
- **Technology:** as far as rebuilding ships.
- **Species:** enough of them, predators and others, and flora, each with an entry in an encyclopedia the colony
  writes, so people remember what is safe and what hunts them.
- **The AI:** made by a powerful company to assist space travel; over the generations it may become a myth.
  All names are made up: the company Solvane Interstellar, the ship Asterion, the AI ORA (Onboard Resource
  Assistant). The planet and the colony keep the name Eden.
- "Ideas to make it fun: I love them all": they are spread over Phases 15–19 below.

| Phase | What it brings |
|---|---|
| 14 | A land 4× as large, drawn in pieces; five crew with trades; the crash site with ORA's core in place of the shrine; salvage from the wreck; all text rewritten; the alien look |
| 15 | Power: a bioreactor fed with biofuel; energy replaces grace; new powers for ORA (scan, analyse a sample, med bay, storm warning, grow lamps, fabricate, drone, defence, wake the sleepers); lights at night; brownouts |
| 16 | The alien world: many species (grazers, predators, swarms, plants that help or harm), untested food, the encyclopedia, art and sound |
| 17 | What we remember: a new knowledge tree up to rebuilding ships; what the crew knew of Earth fades over the generations |
| 18 | Trust in the machine: trust and factions, worship and myth of ORA, an alien influence in place of the devil |
| 19 | Beyond the landing zone: rovers, other drop pods, ruins and the beacon |

## Phase 14 – Landfall ✅
- ✅ 69. ★ A land four times as large (160×160 tiles), drawn in pieces as you look around.
- ✅ 70. ★ Landfall: five crew of the Asterion with trades, the wreck strewn round ORA's core, which works from day one.
- ✅ 71. ★ ORA: the player is the ship's AI; every text, the start screen and the AI minds' prompts tell the colony story.
- ✅ 72. Salvage: hull metal and ship parts from the wreck; hull-plate shelters.
- ✅ 73. The alien look: trees, ground, water, plants, animals, the wreck, the core, flight suits, night glow, the start screen.

What was built:
- **A land 4× as large (69).** The landing zone is 160×160 tiles (was 80×80), with the river, a creek from the west,
  two lakes and two ponds, and fords so that every piece of land can be walked to (checked by a test). The ground is
  drawn in pieces of 16×16 tiles as they come into view (at most 72 kept, six new ones a frame), and as a small map
  when zoomed out (you can now zoom out to a fifth). Twice as far to walk, so trees, fruit, bushes, rocks and animals
  are four times as many, and the map, landmarks, strays and paths were scaled to match.
- **Landfall (70).** Jonah (engineer, 38), Ilse (medic, 35), Tomas (botanist, 31), Aiko (pilot, 29) and Nadia
  (geologist, 26) walk out of the wreck. Each trade gives a head start in a few skills and a little knowledge; Jonah
  and Ilse, and Tomas and Aiko, are couples. They wear Solvane flight suits with a stripe; children do not. They all
  remember the Asterion, the company and ORA. Seven pieces of the ship lie round the core: two hull sections, the
  engine, a wing, debris and a sleeper pod. The terminal works from the start, so the old shrine-raising is gone.
- **ORA (71).** The Lord is now ORA: the Voice, the shrine, prayers, grace and miracles became ORA, the terminal,
  messages, energy and interventions, and the powers have new names (cloud seeding, grow lamps, medical bay, ration
  drop, storm shield, sky lights, seed drones, arc strike). The tabs say Colonist, Colony and Beliefs. The pink fruit
  is the glowfruit and the dark shadow is the Whisperer, something native to the planet. What a person knows of ORA
  depends on their generation: the crew know the machine and Solvane Interstellar; their children know it from
  them; after three generations it is "a machine from Earth, some say", and after that nobody alive remembers what
  it is. The AI minds are told this, and the faiths' stories now begin with the five who came down from the stars.
- **Salvage (72).** Hull metal is gathered from the wreck like stone from a rock; now and then a ship part comes
  loose. While the wreck has more metal than the 100 kept back for machines, a new home is a shelter of hull plates
  (6 metal and 2 wood, instead of 10 wood and 2 stone). Better homes (Phase 13) are still built of brick. The Colony
  tab shows what is left in the wreck. Ship parts are only collected for now: they are for the machines of Phase 15.
- **The alien look (73).** Spire trees with crimson blades, weepers with teal crowns and fan trees with a glowing
  heart; lantern trees with amber pods; coral bushes with cyan berries; a six-legged grazer with a frill and a
  hopping puff; a glowfruit tree that glows from inside; teal ground and water with pink shores, coloured smoothly
  rather than tile by tile; the wreck, the ship's nose with the terminal and the reactor, hull-plate shelters with a
  blinking light; teal spores in spring, crimson leaves in autumn, glowing moths; at night the plants and shelters
  glow. The start screen has a teal sky with two moons over violet hills.
- **Old saves.** A world from before the landing cannot continue (saves are now version 15). The start screen says
  so and keeps the old save until a new landing is started.
- Tests: 6 new unit tests (`tests/unit/phase14.test.mjs`); tests that loaded saves from older versions now only
  check that the current version survives a save. The browser checks were updated for the new story.
- **100-year runs** (five seeds, `--lord 4`): every colony survives, with 117, 97, 122, 65 and 94 people at year
  101 (32, 25, 30, 19 and 27 homes). Seed 1 had 11 deaths from hunger (Phase 13: none in any seed); the other seeds had none. Open thread for Phase 15: why seed 1 went hungry on the larger land (answered in Phase 15: they were colonists in a far colony, not in Eden, and babies who died there were wrongly counted as hunger).
- **The same with the stand-in ORA using its powers** (`--lord 4 --powers 2`, as the Phase 13 runs): every colony
  survives, with 78, 118, 112, 86 and 115 people at year 101 (Phase 13: 67–159 at year 100), and nobody died of
  hunger, thirst or cold.

## Phase 15 – Power ✅
- ✅ 74. ★ The bioreactor: colonists cut biomass from the alien grass and feed it in; it burns fuel into energy.
- ✅ 75. ★ Energy comes from the reactor, not from faith; brownouts when it runs dry; reactor tenders.
- ✅ 76. ★ ORA's new powers: scan, analyse a sample, storm warning, fabricate tools, survey drone, defence field,
  wake a sleeper.
- ✅ 77. Electric light in the homes near the wreck; the reactor panel; biofuel.
- ✅ 78. The hunger thread from Phase 14.

What was built:
- **The reactor (74).** ORA's core in the wreck runs on a bioreactor (`src/sim/power.js`). Anyone can cut biomass
  from the alien grass (`gather biomass`) and carry it to the reactor (`fuel_reactor`). It holds 120 fuel and starts
  with 40. Every day it burns 3 fuel (one more for every 15 colonists) at 1.5 energy each, and the hull's solar skin
  adds 1. The first feed is written in the chronicle.
- **Energy and brownouts (75).** Energy (the old grace) now comes only from the reactor: faith no longer gives it.
  The terminal costs 1 a day and every lit home 0.2 a night. When both the fuel and ORA's cells are empty, there is a
  **brownout**: the terminal goes dark (nobody can be called), every power stops, the lights go out and everyone
  remembers it. Ten fuel or ten energy bring the power back. The village planner gives the job **reactor tender**
  to one person while the reactor is less than two-thirds full (more in a big colony) and to two in a brownout.
- **ORA's new powers (76).** Seven machine powers join the bar (15 in all):

  | Power | Energy | Wait | What it does |
  |---|---|---|---|
  | Scan | 8 | 2 days | counts what grows, lives and can be taken round a place; shown on the map for 4 days |
  | Analyse sample | 6 | 1 day | names what ails a colonist; an illness passes twice as fast |
  | Storm warning | 10 | 9 days | for 9 days storms mostly spare fires and homes, floods spare ripe fields and stores, wildfires spare homes |
  | Fabricate tools | 20 | 9 days | 4 hull metal + 2 ship parts → a set of tools: all work 5% faster per set (at most 25%), for 3 years |
  | Survey drone | 20 | 18 days | charts every region within 3 of Eden, marks the riches there, names a new land |
  | Defence field | 25 | 18 days | for 18 days raiders turn back and the Whisperer cannot come near |
  | Wake a sleeper | 60 | 36 days | 3 ship parts: one of six sleepers in the cryo pod wakes (teacher, carpenter, biologist, farmer, navigator, mechanic) |

  The older powers kept their effects and were given machine words (cloud seeding, grow lamps, medical bay and so
  on). Each new power has its own sound; a woken sleeper gets a frosty welcome on screen.
- **Lights, panel and biofuel (77).** Homes within 24 tiles of the wreck get electric light at night: a brighter,
  cooler glow than the shelters' own. ORA's terminal in the side panel shows a **reactor line**: a fuel bar, energy made
  per day and a switch for the lights; the terminal looks dark in a brownout. **Biofuel** (era 1, found by feeding
  the reactor) doubles what biomass gives and what the reactor holds. Seven deeds for the Book of Deeds (the first
  feed, the first light, biofuel, tools, a sleeper woken, a drone flight, ten years without a brownout).
- **The hunger thread (78).** The 11 hunger deaths in seed 1 of the Phase 14 runs were not in Eden: they were
  colonists in a far colony, simulated as numbers, and the babies who died there were counted as hunger. Deaths
  in colonies are now named old age, hunger or illness correctly, and the run report keeps them apart
  ("colony: …"). Eden's own stores stayed full throughout.
- **Fixed on the way:** the dark terminal turns people away; the AI minds are told about the reactor and see a
  dark terminal in a brownout. A news card fading out still caught clicks meant for the world (it made
  a browser check fail now and then); now it lets them through. The run report shows fuel fed, brownouts and
  sleepers woken.
- Saves are version 16: older Phase 14 saves gain a reactor with 40 fuel and six sleepers.
- Tests: 15 new unit tests (`tests/unit/phase15.test.mjs`); the grace test now checks that faith no longer gives
  energy. 168 unit tests pass, and 18 browser checks on both builds.
- **100-year runs** (five seeds, `--lord 4`): every colony survives, with 68, 85, 134, 201 and 82 people at year 101 (Phase 14: 117, 97, 122, 65, 94; 570 in all against 495). Nobody died of hunger or thirst (Phase 14: 11 "hunger" deaths in seed 1, see step 78); 2 died of cold in seed 4, the biggest colony. The reactor was kept fed without help: a 40-year check of seed 4 had 4,656 fuel fed in and no brownout.
- **With the stand-in ORA using its powers** (`--lord 4 --powers 2`, seeds 1 and 2): both survive, with 131 and 153 people at year 101 (Phase 14: 78 and 118), and nobody died of hunger, thirst or cold. The stand-in woke 4 and 6 sleepers, fabricated 9–10 sets of tools and flew 10 drones; it gives the storm warning whenever it can (356 times), which is more than a player would. No brownouts (40-year check of seed 1: none). The run report now shows fuel fed, brownouts and sleepers woken.

## Phase 16 – The alien world ✅
- ✅ 79. ★ Species: shellbacks and night stalkers join the frillbacks and puffhops; four new plants.
- ✅ 80. ★ Untested food: sweetroot, ashpod and bloodcap must be tasted (or scanned by ORA) before anyone knows
  whether they feed, poison or heal.
- ✅ 81. ★ ORA's encyclopedia: every species met, who saw it first and what the colony learned.
- ✅ 82. Dangers: night stalkers, glowmite swarms and snarevines.
- ✅ 83. Art and sound for all of it.

What was built:
- **Species (79).** Every living thing of Eden is described in `src/data/species.js`: the frillback (the old deer)
  and the puffhop (the old rabbit), the **shellback** (a slow grazer under a violet shell: 10 meat, but harder to
  bring down, and its tail can break a hunter's leg) and the **night stalker** (a predator); the spire trees, lantern
  trees, coral bushes and glowfruit of Phase 14; and four new plants: **sweetroot**, **ashpod**, **bloodcap** and
  **snarevine**. The animals breed up to what the land carries, and come back from the wild parts when hunted out;
  a plant that is gone comes back the same way.
- **Untested food (80).** Nobody knows what the new plants do until somebody tastes one (the new action `taste`;
  the AI minds can choose it, a curious colonist now and then tries one, and a hungry one with nothing to eat
  tries one sooner). Sweetroot is filling and keeps for weeks: once it is known, foragers dig it (`gather roots`).
  Ashpod is poison: a few days of belly flux and a fifth of one's health. Bloodcap is a bitter medicine: once
  known, it is gathered as healing herbs. ORA's **scan** now also reads the plants it covers and says which are
  safe, so the player can spare someone the poison.
- **ORA's encyclopedia (81).** `G.codex` (`src/sim/codex.js`): a species goes in when somebody first sees it (with
  their name and the year), and its entry grows as people hunt it, taste it, are bitten or attacked, or watch ORA
  scan it. ORA keeps it, so it is not forgotten when those who learned it die. The AI minds are told what it holds
  (`colonyKnows`: safe to eat, poison, dangerous, never tasted). The **🧬 button** (or E) opens it: every species
  drawn as it looks in the world, with tags (safe to eat, poison, medicine, dangerous, never tasted) and notes;
  species nobody has seen are shadows.
- **Dangers (82).** **Night stalkers** hunt the grazers (about four a year each) and, at night, anyone alone in
  the dark: not inside, not near a lit fire, not in the electric light round the wreck. An attack wounds; a badly
  hurt victim can die. With a spear one may be killed instead (5 meat). Once the colony knows them, people are more
  wary. ORA's defence field drives them out of the colony and the arc strike kills one. **Glowmite swarms** rise
  from the water on summer evenings, drift to the food stores and eat fruit, berries, roots and dried food, and
  bite; smoke from a fire drives them off. **Snarevines** cut the legs of those who walk through them, much less
  often once the colony knows.
- **Art and sound (83).** Drawn in the style of Phase 14: the shellback's domed shell, the stalker's red eyes (they
  glow at night), the four plants, glowing clouds of glowmites. Sounds for a stalker's attack, a far howl at
  night, tasting (good or bad) and a new encyclopedia entry. Five deeds (Nature).
- **Fixed on the way:** the AI rules were cached by what a person knows, so a plant learned safe did not reach
  the prompts; a browser check read the save time after the save had finished, while the game ran on.
- Saves are version 17: older saves gain the encyclopedia, and their land gets the new plants.
- Tests: 11 new unit tests (`tests/unit/phase16.test.mjs`); a browser check opens the encyclopedia. 179 unit tests
  and 18 browser checks pass on both builds.
- **100-year runs** (five seeds, `--lord 4`): four survive, with 91, 122, 53 and 38 people at year 101; **seed 4
  died out** in year 100 (see Phase 17, step 88: the only young man had partnered a crew woman 29 years older, so no
  children were born after year 20; fixed). Nobody died of hunger or thirst. The encyclopedia filled to 13 of 13
  species in every run, and 3 plants were tasted. Stalkers attacked 25–373 times a century (after halving the
  chance once), killing nobody; colonists killed 10–23 stalkers; glowmites ate 4,600–11,400 food.
- **With the stand-in ORA using its powers** (`--lord 4 --powers 2`, seeds 1 and 2): both survive, with 141 and 135
  people at year 101, and one death from thirst in seed 2. Sleepers woken: 4.

## Phase 17 – What we remember ✅
- ✅ 84. ★ A knowledge tree up to rebuilding ships: four new eras (Machine Age, Electric Age, Space Age,
  Starfaring) and fourteen new things to learn, ending with the starship.
- ✅ 85. ★ What the crew knew of Earth: memory and lore that fade over the generations.
- ✅ 86. ORA's archive: a new power that reads the next step to the colony's best learners.
- ✅ 87. The shipyard: when the colony knows how, it builds a starship beside the wreck.
- ✅ 88. Fixed: nobody courts someone fifteen or more years older or younger.

What was built:
- **The tree (84).** `src/data/knowledge.js` goes on past the Classical age: **Machine Age** (forging, mechanics,
  printing, chemistry, steam), **Electric Age** (electricity, vaccines, engines, radio), **Space Age** (computing,
  alloys, rocketry) and **Starfaring** (star charts, the starship). Each era needs longer to mature (`MATURE` in
  `research.js`: 140 to 200 years from its prerequisites, half with a hint), a bigger society (a council and 80 to
  150 people: `SOCIETY`) and is harder to work out (`HARD`). New effects: printing teaches faster, chemistry and
  vaccines cut spoilage and illness, **electricity** doubles the reach of the lights and the energy from each unit
  of fuel, **computing** makes ORA's powers a quarter cheaper (`costOf()` in `miracles.js`).
- **Memory of Earth (85).** `src/sim/earth.js`. The crew (and every sleeper ORA wakes) were born on Earth
  (`p.earth = 1`); a child knows it from its parents (×.6), so the grandchildren know it from stories and the
  great-grandchildren as a legend. The colony's memory passes through five stages (remembered, told, stories,
  legend, forgotten), each in the chronicle, and shows at the head of the Knowledge tab. Each crew member also
  remembers what Earth knew of their trade (`LORE`: the engineer steam, electricity, engines; the pilot rocketry and
  star charts...). Lore cannot build what the colony has no ground for, but it works like half a hint from ORA:
  whoever holds it works the thing out sooner. Once a year parents tell their children what they remember (×.6,
  forgotten below .15); once the colony can write, the literate write it down (`G.earthBooks`) and readers keep
  some of it (more once there is printing). When nobody holds a piece of lore and it was never written down, the
  chronicle says it is lost (`G.loreLost`). The AI minds are told what each person knows of Earth and what they
  remember of its knowledge.
- **ORA's archive (86).** A sixteenth power (📚, 30 energy, every 18 days): the three most curious colonists hear
  what the ship's archive says of the next thing the colony could learn; they may work it out at once or keep it
  as a hint.
- **The shipyard (87).** Once someone knows how to build a starship, and the colony has 120 hull metal, 20 ship
  parts, 60 stone and 60 wood (ship parts can now be taken from the wreck on purpose, once the colony knows
  mechanics), a shipyard is laid out beside the wreck (`growth.js`). When it stands, the chronicle says that a new
  starship stands beside the Asterion (`G.firsts.starship`), and whether anyone still knows where Earth is.
- **Fixed (88).** Seed 4 of the Phase 16 runs died out: the crew had five children, only one of them a boy; at 18
  he partnered Nadia of the crew, then 47, and no child was born after year 20. Courting now looks only at people
  less than fifteen years apart (as the colonies over the sea already did), and `court` refuses a gap of twenty.
  Seed 4 now ends with 56 people.
- Five deeds (The long road): the Machine Age, electricity, the archive opened, lore written down, the starship.
  A sound for the archive. The run report shows the memory of Earth, lore held, written and lost, and the era.
- Saves are version 18: older saves learn of Earth (the crew remember it and their trade's lore; others by
  generation).
- Tests: 11 new unit tests (`tests/unit/phase17.test.mjs`); the knowledge-tree test now allows nine eras and the
  power tests sixteen powers. 190 unit tests and 18 browser checks pass on both builds.
- **100-year runs** (five seeds, `--lord 4`): every colony survives, with 168, 146, 127, 56 and 129 people at year
  101 (Phase 16: 91, 122, 53, died out, 38). No deaths from hunger or thirst; 2 from cold. At year 101 Earth is
  "told" or "stories" (the grandchildren of the crew are alive), 12 pieces of lore are still held and 3 are lost;
  nobody has learned writing yet, so nothing is written down. No colony gets past the Neolithic in a century: the
  new eras are for later centuries, or for an ORA that teaches.
- **With the stand-in ORA using its powers** (`--lord 4 --powers 2`, seeds 1 and 2): both survive, with 197 and
  218 people at year 101 (Phase 16: 141 and 135); one death from thirst and two from cold in seed 2, no brownouts;
  3 and 4 sleepers woken. (The stand-in did not open the archive yet; it does from Phase 18 on.)

## Phase 18 – Trust in the machine ✅
- ✅ 89. ★ Trust in ORA: the colony's trust, and two factions: the Keepers of ORA and the Free.
- ✅ 90. ★ The Hum of Eden: the alien influence the Whisperer speaks for, in place of a devil.
- ✅ 91. ★ ORA as a myth: what the colony calls ORA as those who knew it die.
- ✅ 92. The Beliefs tab, the Colonist tab, the AI minds, deeds and sounds.

What was built (`src/sim/factions.js`):
- **Trust and factions (89).** A colonist's faith is how far they trust ORA; ORA's standing is the mean of all
  over 14 (shown as "trusted by nearly all" ... "scorned"). Those who trust it most (.65 and up) are the **Keepers of
  ORA**; those who have turned from it and listen to the land (faith .2 or less with some of the Hum, or .35 or
  less and attuned) are **the Free**. Each is founded, with a leader, once it has three members and the colony
  twelve people. The Free will not tend the reactor (unless it is in a brownout: they need light too), and now and
  then a Free colonist and a Keeper quarrel. ORA can win trust back: its help (heal, rain, manna, calm, the
  fabricator, the archive...) raises the trust of the Free who see it.
- **The Hum (90).** The Whisperer is now the voice of the **Hum**, the slow mind of Eden itself (`p.hum`, 0–1). It
  grows in those who give in to a whisper, eat the glowfruit or live by the glowfruit trees, and fades away from
  them. At .5 a colonist is **attuned**: the chronicle says they hear the Hum of Eden; night stalkers pass them by
  and snarevines let them through; but their trust in ORA wanes day by day. The AI minds hear it as part of who
  they are, and the Whisperer's prompt speaks for the Hum.
- **ORA as a myth (91).** While any of the crew lives, ORA is "the ship's AI"; then "the machine of the first five";
  once Earth is only the grandparents' stories, "the Voice in the wreck"; when Earth is a legend, "Mother ORA, of
  the old stories". Each change is in the chronicle; the AI minds are told what each person thinks ORA is.
- **Interface (92).** The Beliefs tab opens with *Trust in ORA*: what the colony calls you, how far it trusts you,
  how many hear the Hum, the two factions with their leaders and quarrels. The Colonist tab shows a person's faction
  and whether they hear the Hum. Five deeds (Trust); sounds for a faction founded, the Hum and the myth.
- **Tuned with the runs:** at first the Hum grew too fast (half of each colony was attuned by year 100) and in a
  small colony most were Free, so nobody fed the reactor (8–12 brownouts a century). The Hum now grows a quarter as
  fast near the glowfruit and fades faster; joining the Free takes more; and the Free help in a brownout.
- Saves are version 19 (older saves gain the factions; they are sorted at the next dawn).
- Tests: 7 new unit tests (`tests/unit/phase18.test.mjs`); a browser check opens the Beliefs tab (197 unit tests).
- **100-year runs** (five seeds, `--lord 4`, before the tuning): all survive with 164, 152, 101, 122 and 98 people;
  trust in ORA 85–96%; 26–66 Keepers, 0–8 Free, but 48–66 attuned (too many: tuned, see above) and 2–12 brownouts.
  After the tuning seed 3 ends with 185 people. The final runs are with Phase 19 below.

## Phase 19 – Beyond the landing zone ✅
- ✅ 93. ★ The Asterion's lost drop pods: one with a living sleeper, one with the flight recorder, one with supplies.
- ✅ 94. ★ Ruins of Eden's first people, to be found and studied.
- ✅ 95. The rover (with engines).
- ✅ 96. ★ The beacon (with radio), and an answer from beyond the sky.
- ✅ 97. Art, sound and deeds; the shipyard of Phase 17 is drawn too.

What was built (`src/sim/frontier.js`):
- **Drop pods (93).** Three pods lie far out on the land (38+ tiles from the wreck), hidden until found: by someone
  who comes within eight tiles, by ORA's **survey drone** (it now finds them all), by a rover trip or by the beacon.
  One holds a **sleeper still alive** (Oskar the mechanic or Selin the navigator, who joins the colony with Earth's
  lore); one holds the **flight recorder**, which shows where the ruins are and gives its finder an idea of the next
  step; one holds extra metal and parts. Found pods are salvaged like the wreck; hidden ones are not counted.
- **Ruins (94).** Two sets of worn stone shapes, older than any tree: someone lived on Eden before. Once found, a
  curious colonist now and then goes to **study** them (a new action the AI minds can choose too; three times for
  each ruin): they come back with a hint of the next thing to learn, and with a little of the Hum.
- **The rover (95).** Once the colony knows engines (era 6) it builds a rover shed by the wreck (30 metal, 6 parts,
  10 wood). Colonists more than 25 tiles from the wreck move half again as fast, and now and then a rover trip finds
  a pod or ruin nobody has walked to.
- **The beacon (96).** With radio, a beacon mast (40 metal, 12 parts, 20 stone). When it stands the lost pods answer
  (all are found); 5–12 years later something answers from beyond the sky in Solvane's old code, and a supply pod
  (40 metal, 20 parts) comes down near the colony.
- **Art and sound (97).** Drawn: the drop pods (the sleeper's window glows until it is found), the ruins (they
  shimmer violet once found), the rover shed, the beacon's blinking mast, and the shipyard with its starship.
  Sounds for a find and for the signal. Seven deeds (Beyond). The run report shows pods and ruins found and studies.
- Saves are version 20 (an older world gets its pods and ruins when it is loaded).
- **Fixed on the way**, found with a run taught everything at year 30 (`--teach`): a sect could sail away with 28
  of 32 people on a galley and leave Eden almost empty; settlers are now never more than a third of the village
  (at least six). And once a village had galleys, the search for a far ore deposit ran on every check and took
  most of the run time (236 s for 55 years); it now runs only when a trip is due (50 s). The taught run builds the
  rover, the beacon and the starship: seed 1 taught everything at year 30
  has a rover, a beacon (answered from the sky), the starship in its shipyard and 16 pieces of Earth's lore
  written down, and 69 people at year 101.
- Tests: 8 new unit tests (`tests/unit/phase19.test.mjs`); a browser check counts the ruins. 205 unit tests and 18
  browser checks pass on both builds.
- **100-year runs** (five seeds, `--lord 4`): every colony survives, with 251, 41, 176, 77 and 161 people at year 101
  (seed 2 lost three colonists at sea in its first decades and grew slowly after). No deaths from hunger or thirst
  in Eden; 1 from cold. Every colony found its three pods (seed 2: two) and both ruins, and studied each ruin three
  times; the pod sleeper joined each. Trust in ORA 89–96%; 21–150 Keepers, 0–2 Free, 8–23 attuned; brownouts 0–8
  a century (short: the Free help, and the tenders are back within days). Stalkers attacked 245–452 times and
  killed nobody; colonists killed 15–34 stalkers.
- **With the stand-in ORA using its powers** (`--lord 4 --powers 2`, seeds 1 and 2): both survive, with 218 and 167 people at year 101; no deaths
  from hunger, thirst or cold in Eden. The stand-in opened the archive 179–199 times, woke 2 sleepers each; 0 and 7
  brownouts.

## Phase 20 – The colony's buildings ✅
The owner asked: do all the buildings look like a space colony, do they keep out of each other's way, and do they
have upgrades that look different? Before this phase the answer was no to all three: most buildings were drawn as
on Earth (straw and tiled cottages, a Greek temple, a castle gate, a stone well); every building took one tile while
its picture was two or three tiles wide, so pictures overlapped (7–51 overlapping pairs in grown colonies), and
trees and graves grew into yards; and only homes were rebuilt better.
- ✅ 98. ★ Every building keeps its own ground.
- ✅ 99. ★ Homes in five levels; stores, wells and the market rebuilt better too, each level with its own use.
- ✅ 100. ★ Every building and level drawn as a colony on an alien world.

What was built:
- **Ground (98, `src/world/objects.js`).** Each kind of building has a footprint (`FOOT`): how many tiles it is
  wide and how many rows its picture rises over. A new building (`fits`) needs open ground under it, a tile of
  open ground round it (fields may lie side by side, but keep a path from houses), and its picture may not cover
  another building or a tree or rock. The shipyard, rover shed, beacon and gate find their own place this way
  too. Trees no longer spread or get planted next to a building or field (`nearBuilt`), a grave is dug on open
  ground beside a house rather than under it, and the colony fence leaves a gap where a building stands.
- **Upgrades (99, `src/data/registry.js` LEVELS, `src/sim/growth.js`).** Homes: landing shelter → mud dome (mud
  brick) → brick habitat (kiln) → sealed habitat under glass (chemistry) → powered habitat (electricity); each
  rests people better and keeps more illness away, and none costs metal (the wreck's metal is kept for the
  machines and the starship). Stores: supply depot of cargo crates → silo store (granary, 15% less spoiling) →
  cold store (electricity, 40% less). Water: well with a dew catcher → pump with a wind wheel (mechanics: drinking
  places all round, serves 50 people) → water tower (electricity, serves 70). Market: stalls → trading hall
  (coinage) → exchange with ORA's price board (computing), each calling out truer prices. They are rebuilt like
  homes, one at a time: the new one goes up beside the old, what was kept in it is carried over, the old one comes
  down. A new building is built at the best level the colony knows. The Colony tab lists what stands at which level.
- **The look (100, `src/render/buildings.js`).** Shelters of the ship's cloth or hull plate, mud domes with
  salvaged airlock doors, brick habitats with sun panels, glass domes with gardens inside, white powered habitats
  with a dish; cargo-crate depots, a clay silo, a cold store; a dew catcher, a wind pump, a water tower; awnings
  over cargo crates, a curved trading hall, a domed exchange; a fire ring of hull scrap; ORA's relay posts with a
  glowing eye instead of altars, dark signal stones with glowing glyphs, a white temple dome with ORA's eye, a
  gatehouse of two pylons and a sliding door, a fence of hull plate with a humming wire, raised beds in metal
  frames, grave markers of hull metal. Three new deeds (Under Glass, Plugged In, New and Improved).
- Tests: 7 new unit tests (`tests/unit/phase20.test.mjs`), among them forty buildings marked round a village that
  never stand on or against each other. The run report counts overlapping buildings and shows each level.
- Tests: 212 unit tests and 18 browser checks pass on both builds. Saves stay version 20 (an old world keeps its
  buildings where they stand; the levels are new fields that start at 0).
- **100-year runs** (five seeds, `--lord 4`): every colony survives, with 107, 100, 123, 190 and 95 people at year
  101 (Phase 19: 251, 41, 176, 77, 161; any change reshuffles chance, so single seeds swing; the five together are
  615 against 706). **No overlapping buildings in any run** (the report now counts them; before this phase grown
  colonies had 7–51 pairs). No deaths from hunger in Eden; 3 from thirst in all five (one in seed 1, two in seed 4,
  which has no well yet), 1 from cold. Seeds 1 and 3 learned mud brick: every home there is a mud dome; in the
  other three the homes are still shelters. The higher levels come with knowledge.
- **With the stand-in ORA using its powers** (`--powers 2`, seeds 1 and 2): both survive, with 186 and 233 people;
  every store is a silo store, homes are brick habitats, 5–6 wells; no overlapping buildings.
- **Taught everything at year 30** (`--teach`, seed 3): every home a powered habitat, a water tower, an exchange,
  cold stores, the rover, the beacon (answered) and the starship, no overlapping buildings. Only 18 people stay at
  year 101 (54 born, 15 died): three groups sailed off on galleys to found settlements, as in Phase 19.

## Log
- **2026-12-14** – Phase 20 done (steps 98–100 as one piece), from the owner's three questions about buildings.
  Every building has its own ground (a footprint as wide as its picture, a path round it, trees and graves kept
  off); homes in five levels (shelter, mud dome, brick habitat, sealed habitat, powered habitat) and stores, wells
  and the market in three, each with a use; every building redrawn as a colony on an alien world. 100-year runs:
  all five survive (107, 100, 123, 190, 95 people), with powers 186 and 233, and no overlapping buildings in any.
  212 unit tests and 18 browser checks pass on both builds. Published to the claude.ai page with the owner's yes.
- **2026-12-14** – Phases 17, 18 and 19 done, finishing the colony plan. **17 (steps 84–88):** the knowledge tree goes
  on to the starship (four new eras), the crew's memory of Earth and their trade's lore fade over the generations
  and can be written down, ORA's archive (a 16th power), the shipyard; fixed: courting within fifteen years of age
  (seed 4 had died out). **18 (89–92):** trust in ORA, the Keepers of ORA and the Free, the Hum of Eden as the alien
  influence the Whisperer speaks for, ORA becoming a myth; tuned once with the runs. **19 (93–97):** three lost drop
  pods (a living sleeper, the flight recorder, supplies), ruins to study, the rover, the beacon and an answer from
  the sky; fixed: settlers never more than a third of the village, and the far-ore search no longer slows a run
  with galleys. Saves are version 20. 100-year runs: all five survive (251, 41, 176, 77, 161 people); with powers
  218 and 167. 205 unit tests and 18 browser checks pass on both builds. Published to the claude.ai page ("Eden - A
  New World") with the owner's yes, with a new search description.
- **2026-12-14** – Phase 16 done (steps 79–83 as one piece): the alien world. Shellbacks and night stalkers;
  sweetroot, ashpod, bloodcap and snarevine; plants nobody has eaten must be tasted (or scanned) first; ORA's
  encyclopedia records every species and what the colony learned, with pictures; night stalkers, glowmite swarms and
  snarevines are dangers; art, sounds and five deeds. Saves are version 17. 100-year runs: four of five survive
  (91, 122, 53, 38 people); seed 4 died out, fixed in Phase 17 (step 88).
  Tests: 179 unit tests and 18 browser checks pass on both builds. Not published yet.
- **2026-12-14** – Phase 15 done (steps 74–78 as one piece): Power. ORA runs on a bioreactor fed with biomass
  from the alien grass; energy comes from the reactor instead of faith; brownouts darken the terminal until it is
  fed again; reactor tenders; electric light near the wreck; seven new powers (scan, analyse, storm warning,
  fabricate tools, survey drone, defence field, wake a sleeper) and six sleepers in the cryo pod; biofuel; seven
  deeds. The Phase 14 hunger deaths were in a far colony (now reported apart). Saves are version 16. Five 100-year runs all survive (68–201 people, no deaths from hunger or thirst; with powers 131 and 153) and no brownouts.
  Tests: 168 unit tests and 18 browser checks pass on both builds. Not published yet: waiting for the owner's yes.
- **2026-12-14** – Phase 14 done (steps 69–73 as one piece): Landfall. Eden is now an alien planet. The land is
  four times as large and drawn in pieces; five crew of the Asterion walk out of the wreck; the player is ORA, the
  ship's AI, at a terminal that works from day one; every text and AI prompt tells the colony story, and what a
  person knows of ORA fades over the generations. Hull metal is salvaged from the wreck for hull-plate shelters.
  Alien trees, plants, animals, ground, water and night glow, and a new start screen. Saves are version 15; worlds
  from before the landing are kept but cannot continue. Five 100-year runs all survive (65–122 people; with powers 78–118 and no deaths from hunger, thirst or cold).
  Tests: 153 unit tests and 18 browser checks pass on both builds. Published to the live page, renamed "Eden - A New World", with the owner's yes.
- **2026-12-14** – Phase 13 done (steps 65–68 as one piece): the village grows visibly. Homes are rebuilt as
  mud-brick cottages and tiled houses as the village learns, and rest people better; wells, walls with a gatehouse
  and a square; gardens, chimney smoke and fences; a picture every ten years in the History tab; six deeds. A site
  nobody can supply no longer traps people, and no building may shut a pocket of ground. Saves are version 14.
  Five 100-year runs all survive (67–159 people) with no deaths from hunger, thirst or cold; with the knowledge
  taught at year 50 every home is a tiled house within ten years. Tests: 149 unit tests and 18 browser checks pass
  on both builds. Published to the live page (Phases 9–13) with the owner's yes.
- **2026-12-14** – Phase 12 done (steps 61–64 as one piece): trade between areas. Prices follow what is scarce;
  crews sail to work camps in the near lands (timber, quarries, salt pans, fishing, grain, herbs, furs) when the
  village is short and bring home a boatload; camps grow into outposts; colonies ship what their land gives;
  a marketplace with the knowledge of markets; a Trade section, camps on the world map, five trade deeds. Saves
  are version 13. Five 100-year runs all survive (67–156 people), with camps for salt, stone, furs and wood. Tests: 142 unit tests and 17 browser checks pass on both builds.
- **2026-12-14** – Phase 11 done (steps 58–60 as one piece): sound, all made in the browser. Birds, crickets,
  wind, the river, rain and fire follow the season, the hour and the weather; a quiet tune changes with the seasons;
  births, deaths, couples, discoveries, buildings, disasters, deeds, prayers, pokes, buttons and every miracle have
  their own sound. Speaker button and V to mute, four volumes in Options, kept in the browser. The simulation is
  unchanged (the 100-year runs match Phase 10 exactly). Tests: 135 unit tests and 16 browser checks pass on both
  builds.
- **2026-12-14** – Phase 10 done (steps 55–57 as one piece): the Lord's hand. Faith now gives grace once the
  shrine stands, and grace pays for eight miracles (rain, blessing, healing, manna, calm, a sign, forest,
  lightning), each with a price, a wait and its own picture. People remember them, and miracles that come too
  often impress less. The Book of Deeds has 46 goals that give grace. Saves are version 12. Five 100-year runs
  with a stand-in Lord using the powers all survive (69–158 people), with no deaths from hunger, cold or thirst.
  Tests: 129 unit tests and 15 browser checks pass on both builds.
- **2026-12-14** – Phase 9 done (steps 51–54 as one piece): play and feel. Questions are asked inside the page (the
  viewer refuses browser pop-ups, so restarting did nothing), restarting goes back to the start screen, the world
  no longer freezes on the first night after a hut is built, and on narrow screens it is no longer hidden behind
  the panel. Full screen and a panel that slides away (H). A livelier screen throughout: animated start screen,
  sun-and-moon clock, season badge, population counter, news cards, tab icons, a living portrait and gliding need
  bars, a flickering candle. Hearts, births, ghosts, bulbs, confetti and dust in the world; villagers hop and
  answer when poked. The simulation is unchanged. Tests: 120 unit tests and 14 browser checks pass on both builds.
- **2026-12-14** – Phase 8 done (steps 47–50 as one piece): the four open threads. Seed 3 was not chance: single
  adults never courted while they carried no food, and its first generation was mostly sons; courtship now comes
  first, small villages lean toward the sex that is short, and the only possible mother rarely dies in childbirth.
  Wood: no cutting for the store once it holds plenty, coppicing and planting with forestry, over-cut trees
  recover, fewer fires lit in the warm weeks. Thirst: the nearest reachable river bank, no pockets of ground shut
  in by trees or buildings, dangerous thirst breaks off work, orphaned toddlers taken in, unreachable building
  sites given up. Speed: 1.8× faster at 800+ people. Tests: 120 unit tests and 13 browser checks pass on both
  builds. 100-year runs, five seeds, stand-in Lord every 4 days: all survive with 233–300 people (before:
  51–274; seed 3 233, was 51), health 80–98, no thirst deaths (11 before), 2 cold deaths (7 before), one
  starvation; 211–240 of 240 trees carry wood at year 101. That run was made before the brake on births; with it, five
  130-year runs all survive and grow steadily (113–154 people at year 100, 289–409 at year 130), no famine (food
  stores 0.7–4.8 years at the end), 264–298 of 300 trees with wood, and over the whole 130 years 6 deaths from
  hunger, 6 from cold and 1 from thirst across all five villages.
- **2026-12-14** – Phase 7 done (steps 44–46 as one piece): a yearly record and a history book kept for the whole
  game, a History tab with graphs (hover readout, table view) and the book filtered by kind, the family of faiths,
  followers over time and a map of holy places in the Faith tab, and pop-up news you can filter by kind. Tests: 105
  unit tests and 13 browser checks pass on both builds. All eight phases of the roadmap are done.
- **2026-12-14** – Phase 6 done (steps 40–43 as one piece): tiered minds (key, aware, routine), memories with
  importance and a yearly look back that writes each person's life story (with the AI for key people), the world
  judge for free-form actions with every effect checked, and one AI budget with priorities for every call.
  Tests: 101 unit tests and 12 browser checks pass on both builds. 100-year runs, five seeds, stand-in Lord every
  4 days: all survive, 51–274 people, health 85–97, 30–32 of 63 known, 6 key and 12 aware minds, 24 memories and
  6–10 years of life story per person. Seed 3 stayed small this time (51); it differs from Phase 5 from year 40 on
  (chance, not a fault found).
- **2026-12-14** – Phase 5 done (steps 33–39 as one piece): a world of 81 × 81 regions around Eden made from the
  seed, boats from raft to galley, voyages that explore, fetch ore, trade and found colonies, two-level
  pathfinding with sea roads, knowledge of far lands that dies with those who saw it unless charted on maps, ore
  that unlocks metal, coins, colonies run as numbers once a day (with altars, prayers from afar, quarrels, raids and
  independence), sects leaving to found their own, roads worn by feet, a world map (M) and a World tab. Tests: 96
  unit tests and 11 browser checks pass on both builds. 100-year runs, five seeds, stand-in Lord every 4 days: all
  survive with 196–274 people, health 85–97, 30–33 of 63 known; every village learns the raft (two the canoe) and
  makes 2–10 voyages, knowing 45–126 regions; seed 3 founds a small colony by canoe. Sail and galleys are late
  (era 3–4), so the full sea age comes after the first century: a test run that hands the village sail at year 35
  reaches 868 regions, 17 voyages, 10 finds (tin, amber), a colony and trade with it by year 106. Next: Phase 6.
- **2026-12-14** – Phase 4 done (steps 24–32 as one piece): typed prayers, religions from the Lord's words as
  understood, teachings that drift until written, sects and false prophets, commandments kept by faith, practice
  (worship, offerings, mourning, pilgrimage, blessings, rest days), signs, altars, standing stones and temples, a
  shadow that tempts by what the village knows, a Faith tab. Villagers now have light skin (your request). Also
  fixed along the way: a village whose first children were all one sex died out (the next child now leans the other
  way), the kin taboo no longer stops a family with no one else to marry, and the side-panel tabs wrap. Tests:
  87 unit tests and 10 browser checks pass on both builds. 100-year runs, five seeds: with a stand-in Lord answering
  every 4 days, all survive with 224–337 people, health 85–98, one or two faiths each (at most one sect), and
  29–34 of 62 known (Neolithic). Without the Lord, 19–322 people; seed 3's village stays small because its first
  generation was almost all daughters. Next: Phase 5.
- **2026-12-14** – Phase 3 done (steps 17–23 as one piece), plus a slower pace of history (your feedback on
  Phase 2). Houses and lineage, inheritance, reputation, elders → chief → council deciding once a day (with an AI
  council mind), customs and written laws, theft, violence and cheating judged up to exile, barter and market days,
  feuds between houses, and culture: a village language, place names on the map, stories that drift, festivals,
  music and paintings. Society tab. 76 unit tests, 9 browser checks on both builds. 100-year runs, rules only: all
  five seeds survive (216–295 people); a chief around year 50–60, a council around year 70–80, 9–17 houses, 2–4
  customs, up to 38 cases and 29–61 trades; the Stone Age around year 40, the Neolithic around year 80–100,
  31–32 of 62 known at year 100, no Bronze Age yet. Next: Phase 4.
- **2026-12-14** – Phase 2 done (steps 13–16 as one piece): knowledge belongs to people and is taught, lost and
  written down; discovery by doing, observation, experiment and the Lord's hints (too advanced → myth); 61-item tree
  from Wild to Classical with real effects; Knowledge tab. 63 unit tests, 9 browser checks on both builds.
  100-year runs, rules only: all five seeds survive (43–333 people); Neolithic in the first ~60 years, Bronze Age by
  year ~75, a first Classical item in 3 of 5 seeds by year 100 (32–41 of 61 known), nothing lost yet. Wood still runs
  short in the biggest villages. Next: Phase 3.
- **2026-12-14** – Phase 1 done (steps 7–12 as one piece): food spoils and is dried, smoked and salted and kept in jars;
  skills grow with practice and new jobs (food keeper, healer, priest, crafter); illness spreads, injuries heal,
  herbs help; animals breed and migrate, forests and fields wear out and recover; floods, droughts, wildfires,
  harsh winters, storms and famine; children learn by watching, at home and by play, and adults discover new
  knowledge by working. 53 unit tests, 9 browser checks, five seeds survive 100 years. Next: Phase 2.
- **2026-12-14** – Step 6 done: the settlement planner gives every adult a job (farmer, forager, fisher, hunter,
  woodcutter, builder, fire keeper) from what the village needs, puts wood by before winter and adds fields when the
  harvest falls short. 40 unit tests, 9 browser checks. Next: step 7, food preservation.
- **2026-12-14** – Starvation with full storage fixed (see above). Births now follow the food: the village grows while
  harvests outpace eating and slows down before the stores run out. 33 unit tests, 9 browser checks. Next: step 6,
  the settlement planner.
- **2026-12-14** – 1.1 Housing done: at most 8 per hut, households with owners, couples moving out, old parents moving in
  with their children, children fostered by relatives when a family is too big, empty huts reused or falling into ruin.
  Village tab lists every home. Also fixed runaway building and a 50× slowdown (paths to fields nobody could reach).
  All three test seeds now survive 100 years (139–174 people). Saves are now version 4 (older saves still load).
  Next: starvation while the storage is full.
- **2026-12-13** – New build published to the live artifact (v3). Phase 0 done. Started Phase 1 with housing.
- **2026-12-13** – Phase 0 tests: 15 unit tests, 9 browser checks, and a 100-year simulation harness. The harness found the starvation crash, runaway building and hut overcrowding listed under Phase 1. Housing rule from you: 1–8 people per hut.
- **2026-12-13** – Game split into modules (`src/`), built into `dist/index.html`. Actions, buildings and recipes now live in one registry; each villager has a knowledge list (shown in the Villager tab) and AI prompts are built from it. The simulation now also runs in Node without a browser (5 game years in 0.4 s).
- **2026-12-13** – Original v2 source committed. Baseline (old build, rules only): population 2 → 10 in about 21 years, 2 huts.
