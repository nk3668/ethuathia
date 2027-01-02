# Ethuathia game design

The full game design and roadmap. The working rules (tech, conventions, backlog) are in
[`../CLAUDE.md`](../CLAUDE.md), the technical design is in [`ARCHITECTURE.md`](ARCHITECTURE.md) and the
look is in [`VISUAL-DESIGN.md`](VISUAL-DESIGN.md).

Section numbers are shared with `CLAUDE.md`: a reference to `CLAUDE.md` §1-8 or §10 means the
section here, and §9 and §11 are in `CLAUDE.md`. Don't renumber them. Sections marked
**(default)** are provisional choices: confirm them with the user before building on them heavily.

---
## 1. Goals

Roguathia's gaps, and our answers to them:

| Roguathia problem | Ethuathia answer |
|---|---|
| Upgrades are linear +N chains with no choices | Branching Town upgrade trees with capability unlocks alongside numeric upgrades, plus class talent trees with mutually exclusive **Choose one** picks and a 40-point budget |
| You only watch; the AI wanders for hours and hoards corpses | **Tactics** (named behaviors the player picks and swaps for the party and each adventurer) are the main progression system, on top of a competent built-in AI |
| Harder dungeons are a currency sink with no matching reward | **Omens**: opt-in difficulty modifiers that raise the reward multiplier |
| Dead adventurers vanish | **Lineage**: gravestones, heirlooms, retired veterans and descendants |
| No information about classes, races or monsters | A Codex, plus tooltips on everything and a trace showing why the AI did what it did |
| No offline progress | Offline catch-up simulation |

### Design principles
1. **Idle decisions matter.** The player's choices before and during a run change what happens in it. Watching is optional; planning is the game.
2. **Readable.** Every number has a tooltip, every AI action can be explained, and every death has a clear cause in the log.
3. **Risk is a choice.** Never force the player to make the game harder. Offer harder conditions and pay them for it.
4. **Attachment.** Adventurers have names, histories and consequences.
5. **Original content.** Take ideas from Roguathia and NetHack, but use our own names, lore and code (see §9).

---

## 2. Core loop

```
 TOWN (hub) ──► PREPARE ──► DESCEND (auto-run) ──► RUN ENDS ──► REWARDS ──► TOWN
   ▲  spend currencies   party, tactics,  adventurers act     death / victory /   currencies,
   │  on upgrade trees   patron, Omens    on their own        retreat             heirlooms, XP
   └──────────────────────────────────────────────────────────────────────────────┘
```

- **Waiting for the player is the default.** When a run ends, the game shows the run summary and waits. The player can spend currencies in town, then press **Descend** on the Prepare screen to start the next run.
- **Auto-restart** is a player toggle (off by default) in Options and on the run summary. When it is on, the next run starts after a short timer with the previous run's Prepare settings. Turning it off again takes effect at the end of the current run.
- Town upgrades can be bought at any time; most take effect at the **next run**.
- **Tactics can be swapped during a run.** This is the main way to interact mid-run.
- **Decision prompts** (ETH-226) are the other: at a few moments the game asks (§8). Nothing waits on them for long unless the player says so, and unanswered, the tactics decide.

### Starting a run (Prepare screen)
1. **Party:** pick 1–4 adventurers from the roster (party size is an upgrade). A named adventurer keeps their class, race, tactics and talents. Empty slots are filled with random recruits from the unlocked classes and races. A survivor stays in the slot they went in, and a fallen adventurer’s slot goes back to a recruit of the same class and race.
2. **Loadout:** assign traits and buffs bought in town, starting gear from the Smithy, and each adventurer's talent build (§4).
3. **Tactics:** the party's stance and formation, and each adventurer's role, range, focus and habits (§5.2), or a saved loadout.
4. **Patron deity:** optional. It grants a blessing and imposes a taboo (§6).
5. **Omens:** toggle difficulty modifiers. The total Omen level is shown as a reward multiplier.
6. **Dungeon:** pick a dungeon variant once more than one is unlocked (depth, floor size, theme).
   After the party reads a fork sign, Prepare offers a route preference. If an imported save
   favors a route type the party hasn't discovered, Prepare and the next run use **Follow the stance**
   until the party discovers that type or the player changes the preference.
7. **Contracts:** pick a main quest for each contract slot (one slot to start; the Guild Hall adds more). A building quest (§4) is one kind of contract. See §6.
8. **Bounties:** take up to one side quest from the bounty board, or none; the Guild Hall adds a second (§6).

### Ending a run
- **Victory:** complete **every** selected contract (§6), then walk back up and out of the dungeon. Each contract pays its own reward.
- **Retreat:** the *Fall back* stance or a manual command sends the party back up. The party keeps everything earned this run, and every survivor returns to the roster.
- **Wipe:** the whole party dies. Each death leaves a gravestone (§7), and **25%** of the currency earned this run is lost (§3).
- **Run summary screen:** cause of death, conducts kept, currency breakdown with the Omen multiplier, heirlooms dropped, and an epitaph. Its buttons are **Continue** (to town), **Start next run** and **Rematch**, which replays the same seed with the same Prepare settings. Auto-restart always rolls a new seed.

---

## 3. Currencies

Each currency rewards a different playstyle. No currency only buys "make it harder".

| Currency | Earned by | Spent on |
|---|---|---|
| **Renown** | Each floor from 2 pays `round(10 × depth^0.8)` in the Old Delve. The Underfold pays `round(30 × depth^0.8)` on each floor from 2. Each 50 turns adds 1. | Guild Hall (classes, races, party size, habit slots), Library |
| **Trophies** | Kills, weighted by monster difficulty; items and gold carried out of the dungeon | Smithy (starting gear, enchantments), Bestiary unlocks |
| **Favor** (per deity) | Victories, kept conducts, honoring your patron | Temple / devotion trees; the prestige layer |
| **Chart Fragments** | Reaching the deep strata of the Underfold (from the fourth), bringing its relic home, and claiming a bonus section (§6) in either dungeon. A mini-boss whose Lost Chart the guild already owns pays a little too | Cartographer (access charts for bonus sections, better floor finds, fork scouting (*Waymark Rubbings*, *Field Gazetteer*), later a third dungeon) |
| **Vigil Candles** (M7) | Victories: 100 in the Old Delve, 250 in the Underfold, plus 2% for each earlier victory every adventurer in the run survived, up to 10% each. A few bounties about the dead or about bringing everyone home pay some too, once the Ossuary is open | Ossuary (alone or together with Trophies) |

The Omen multiplier applies to all of them as they are earned in the run. Trophies converted on the way out (leftover gold and sold items, below) are not multiplied, so hoarding loot can't inflate an Omen run.

**Banked vs. at-risk currency.** Currency earned during a run is tracked separately, as the run's *at-risk* total, and moves into the player's *banked* total only when the run ends. Banked currency is never at risk. On a victory or a retreat the whole at-risk total is banked. On a wipe, **25%** of each currency's at-risk total is lost and the rest is banked. The HUD shows banked and at-risk amounts separately, and the run summary shows the amount lost as its own line. One **goal line** in the HUD and the run summary names the Town upgrade being worked toward (ETH-227): the one the player pinned, or else the closest one; it counts banked currency only and shows what is at risk apart.

**Lost Charts** are named, one-time pieces that go with Chart Fragments: each Cartographer access chart needs its Lost Chart as well as a Fragment price. Each one is carried by one of the Underfold's mini-bosses and drops half the time (never one the guild already owns), at most 2 per run for now. Those found are kept on a victory or a retreat but lost on a wipe (design in ETH-292).

**Gold** is an in-run-only currency, spent at dungeon merchants. It is not at-risk currency. When the party leaves the dungeon, leftover gold converts into Trophies; on a wipe all gold is lost.

**Gear does not carry over.** Equipment found in a run is lost when the run ends; items the party carries out are sold for Trophies. The Smithy's starting kits are the gear progression, and there are two exceptions. Heirlooms (§7) carry over, and so do town supplies such as the Lorekeeper's Calling salt, which is bought in the Guild Hall and kept in the town pantry (up to 10), with at most one packed per run for now. On a victory or a retreat, unused packets return to the pantry up to its cap, and found ones beyond the cap sell for Trophies. Packed salt is lost on a wipe or with a fallen carrier. One deliberate exception to "a wipe loses what the party carries": with the Smithy's Quartermaster's Cache, the party stash (a shared container of gear and potions, outside every pack) is sold on a wipe at **half price** for Trophies, with no Omen multiplier and kit items never sold, while the packs are still lost (ETH-245, Nate, 2026-12-10). On a victory or a retreat the stash is sold like a pack, at full price.

Numbers should stay readable: use suffixes (1.2k, 3.4M), not scientific notation.

---

## 4. Upgrades between runs: the Town

The town is a set of buildings. Each building has its own upgrade tree, and each building is unlocked by finishing its own small quest.

### Building quests
- A **building quest** is a contract (§6) themed on what it unlocks, and it pays currency like any contract. It takes a contract slot, and only one building quest can be taken per run. Like every contract it lasts one run: failing it means taking it again on a later run.
- Building quests open in a chain, starting with the Smithy, so the player alternates between spending and questing. A new building's quest is offered once a set share of the nodes in the open buildings has been bought (the share is set by the pacing work in ETH-161). The Cartographer is the exception: its quest is offered as soon as the Underfold is open, and the building is in the game only once there is a bonus section to sell a chart of. Access charts don’t count towards that share, as each needs a Lost Chart; *Prospector’s Eye* does, like any ordinary node. Example quests: Smithy, bring an anvil back from floor 3; Library, recover a tome from a named foe; Cartographer, bring a surveyor's case back from floor 12 of the Underfold; Temple, pray at an altar; Ossuary, find a guild member’s grave and walk out. The Tavern has no quest: it opens by itself the first time an adventurer survives five runs.
- **Building tiers:** each building's tree also opens in tiers. Once **50% of all the building's available nodes** are bought (from any tiers), a harder quest in the same theme unlocks its next tier. Higher tiers hold stronger nodes. Two Tier II quests ask 45% instead, so a new Tier I node did not raise their count: *The Long Muster*, the Guild Hall's (6 of its 13, ETH-053), and *The Sealed Index*, the Library's (5 of its 11, ETH-031).
- Classes and races can be unlocked by building trees, by quests or by milestones (§7).

| Building | Tree contents |
|---|---|
| **Guild Hall** | Class and race unlocks (first random, then selectable, as in Roguathia), party size, contract slots and rewards. The roster is a flat 50 adventurers, not an upgrade. |
| **Library** | New **tactics** (stances, formations, roles, ranges, focuses and habits; *Bounty Ledgers* sells *Bounty hunter*) and more habit slots per adventurer |
| **Smithy** | Starting gear kits, starting enchantment, item identification knowledge |
| **Temple** | Deities, blessings, altar frequency in the dungeon |
| **Cartographer** | Access charts for bonus sections (each needs its Lost Chart and a Chart Fragment price), likelier magical floor loot (*Prospector’s Eye*, Fragments only), traps marked on arrival (*Tripwire Ledger*, Fragments only), fork scouting (*Waymark Rubbings* and *Field Gazetteer*, Fragments only), floor types, route forks, starting map knowledge, dungeon depth and size |
| **Ossuary** | Heirloom slots, ghost allies, epitaph perks (lineage system) |
| **Tavern** | Retired veterans assigned to jobs; recruit quality |

### Upgrade tree rules
- There are two kinds of tree:
  - **Foundations:** Guild Hall, Smithy, Cartographer, Temple, Ossuary and Tavern.
  - **Tactics:** the Library and the class talent trees. (The tactics themselves are not a tree: once unlocked, they are swapped freely, even mid-run.)
  - Both can be redone between runs (never during one). There is **no respec fee for now**; Foundations may get one later. Talent trees must always be free to redo.
- Trees are deep (roughly 15–25 nodes per building), with cheap early nodes and costs that grow by tier, so every run can buy something. Some numeric nodes have **ranks** (e.g. Hardy Recruits I–V); capability nodes have one rank.
- Trees are bounded: they can be finished. Adventurer levels and Mastery levels are endless.
- Town nodes branch by prerequisite without mutually exclusive picks: players can eventually buy every unlocked node in a building tree (Nate, 2026-12-23). A prerequisite gates a node's first rank only, so a node already owned can be ranked up even if a parent was added later.
- The Town trees, parent → children (an upgrade not listed stands alone; one rank of a parent is enough):
  - **Guild Hall I:** Second Berth → Contract Board, Marsh Envoy. Hardy Recruits → Field Rations, Field Instructors, Training Grounds. Field Rations → Extraction Drills.
  - **Guild Hall II:** Library Ties → Warding Charter, Mistcaller's Charter. Medic's Satchel → Guild Chronicles, Waymark Lanterns, Seasoned Constitution. Guild Chronicles → Second Contract Board, Habit Tutor. Seasoned Constitution → Mystery Crate.
  - **Guild Hall III:** Charter Premiums → Company Standards, Deep Seminars. Company Standards → Third Contract Board. Deep Seminars → Council of Habits.
  - **Library I:** Retreat Signals → Campaign Ledgers, Field Habits. Campaign Ledgers → Scout Manuals, Marching Charts. Open Ranks → Target Treatises, Battlefield Diagrams.
  - **Library II** includes Shock Doctrine → Warden's Compendium, Field Glossaries. Warden's Compendium → Expedition Charter. Skirmish Treatise → Disruption Drills, Nightwatch Notes, Rally Drills, Withdrawal Charts.
  - The **Smithy** branches from Fitted Straps and Smelting Pit (`src/content/town/smithy.ts`); the **Cartographer**'s map sections are independent, apart from *Waymark Rubbings* → *Field Gazetteer*. Class talent trees keep **Choose one** pairs (one pick per exclusive pair, free to redo between runs) alongside a 40-point build budget.
- A numeric upgrade (e.g. +10% HP) shares its tier with an option that unlocks a capability (e.g. a new tactic).
- Show costs, effects and prerequisites in the tooltip. Locked nodes show what they need.

### Trophy Room (ETH-108)

The Guild Hall keeps one collectible for each unique foe, including Ethan. A credited party
kill reveals its trophy and inscription when the expedition settles, even if the party wipes.
The plaque keeps the lifetime kill count and the first defeat's floor, party, final outcome
and survivors. Older Codex kills receive weathered plaques with the available count.

The first trophy for each foe takes the first vacant Place of Honour, up to three. Between
expeditions the player can hang, move or remove owned trophies freely. The displayed
bonuses are fixed at the start of the next expedition. Some apply only on the return trip
or while an adventurer is fleeing.

### Class Mastery and talents
Adventurer levels reset to 1 every run. The lasting power of a class lives in its **Mastery**.
- **Mastery XP:** each class has one guild-wide Mastery level. Every adventurer of that class adds the XP they earned in the run, the fallen included, plus a run-end bonus that grows with depth reached and challenges completed (contracts, bounties). Beating a Trial Hall champion adds 75 more for each class in the party, kept through a wipe. In one run, the 1st to 4th adventurer of the same class contribute 100% / 75% / 50% / 25%. A temporary companion (§7) contributes 50%. Mastery XP is tracked from M2; the trees arrive in M4.
- **Mastery pacing (ETH-427 playtest).** At level L, the next talent point costs `round(400 × 1.05^L)` XP. The first five cost 2,210 XP total. A class earns up to **40 points across the three trees** at 48,320 XP. The trees hold about 80 points, so a build fills roughly one tree and part of another. Each further level grants +1 max HP. The first costs 2,816 XP, then the price rises by 15.6 per level, rounded. Existing classes keep their levels, builds and proportional progress to the nearest XP.
- **Talent points:** each Mastery level gives a point. **Every adventurer of the class gets the full budget** and spends it on their own build, so two adventurers of one class can play differently.
- **Three trees per class**, named to fit the class (e.g. a Vanguard damage tree and a tanking tree). Nodes are class skills and bonuses: a higher starting level, bonus damage, damage mitigation, a new starting weapon, and so on. Each tree holds 3–4 thematic **abilities** that the AI uses in the right situations; every class also starts each run with 1–2 abilities, including a minor heal. Every ability has a cooldown, and stronger spells also cost MP. Some nodes take several points (ranks). Mixing trees is allowed; deeper nodes need points in that tree, and each tree ends in a very valuable **capstone**.
- **Builds:** each adventurer keeps their build between runs. There are no class default builds (Nate, 2026-12-05). An adventurer the player sets up before a run starts with a blank build only when the class first goes into a slot. After that the build carries over from run to run while the slot keeps its class. New Mastery points are left unspent for the player to use. A random recruit filling an empty slot rolls a seeded random build that spends only the guild's Mastery points for the class: it races to one tree's capstone, deepest open row first, then starts another tree. Players can save named builds and apply them on the Prepare screen, alone or as part of a saved tactics loadout (§5.2). Rebuilding is free between runs.

---

## 5. The idle player (adventurer AI)

### 5.1 Simulation model
- The game runs in turns, with an energy/speed system: each actor gains energy every tick and acts when it reaches the threshold.
- Each turn, an adventurer:
  1. Updates their perception (field of view, known map, remembered items and monsters).
  2. Follows their **tactics** (§5.2). Internally each tactic is an ordered list of condition → action rules; the first rule whose condition is true *and* whose action is valid right now is executed.
  3. If no tactic rule fires, falls back to the **baseline behavior** (§5.3).
- Record which tactic and rule fired and why (the "trace") so the UI can show it.

### 5.2 Tactics (the main progression system)
The player never writes if-then logic. They pick from **named tactics** that we design, for the party and for each adventurer, and swap them whenever they like, mid-run included (the change applies on the adventurer's next decision). Tactics change **only when the player selects them**: there are no automatic switches.

**Party (pick one of each):**
- **Stance:** how the party approaches a floor. *Steady* (the default), *Cautious* (retreat early, stick close), *Reckless* (push deeper, fight everything), *Delve* (head down once the stairs are known), *Plunder* (clear floors and loot everything), *Fall back* (head home now). Delve vs Plunder replaces the old clear-floors-or-stairs doctrine. *Reckless* and *Delve* go back to a resting ally before heading down.
- **Formation** controls when followers regroup and how close they return. *Spread out* starts unlocked (30/12 tiles). Open Ranks grants *Loose* (14/6). Skirmish Treatise costs 1,200 Renown and grants *Stick together* (8/3) and *Keep away*. It leads to Rally Drills for 1,800 Renown, which grants *Rally on bosses*. Campaign Ledgers no longer grants Rally. Ongoing runs retain their picks. Before a slay hunt, allies regroup within three tiles of a resting member, closer if their formation requires it.

**Each adventurer (pick one per axis):**
- **Role:** *Tank* (holds the front, draws and protects), *Healer* (heals and buffs first), *Damage* (kills things), *Controller* (disables the biggest threat: stun, slow, blind), *Scout* (ranges ahead, avoids fights).
- **Range:** *Front line*, *Close support*, *Back line*, *Keep away* (preferred engagement distance).
- **Focus:** *Nearest*, *Weakest*, *Strongest*, *Casters*, *Melee*, *Ranged*, *Protect allies* (foes threatening another adventurer first, then foes threatening a Grove keeper in sight).
  *Casters* includes enemies that hatch reinforcements. The Husk nurse qualifies for Hush, Null Circle and Overpower even though she has no ranged attack.
- **Habits** (several at once, limited by **habit slots**: 1 to start, up to 4 through upgrades, the fourth from the Guild Hall's Council of Habits (Nate, 2026-12-17)): e.g. *Avoids combat*, *Treasure hunter* (detours for visible or remembered items), *Finisher*, *Bodyguard* (stays near the healer), *Softens targets* (debuff before attacking), *Sparing with potions* / *Quick to quaff*, *Curious* (tests unknown items), *Bounty hunter* (walks up to 30 steps to what a bounty asks for, against the usual 8; §6). Habits that contradict each other are an exclusive pair; only one of the pair can be picked.

**Rules for the design:**
- **Grouped by axis**, so any combination is valid and the AI never resolves a conflict.
- **Options name ability tags, never a specific class, spell or item.** Every ability, consumable and wand declares tags (`heal`, `buff`, `damage`, `debuff`, `control`, `ranged`, `area`, `escape`, …), and an option uses "the best `heal` I have". A new class only declares its abilities' tags to work with every option. With nothing of the tag, the option falls back to its general intent and says so ("Controller: no control abilities, fighting normally").
- **Options are content** (`src/content/`), with optional `requires` and `favors` fields: from M4 some options can be class-only or give a bonus to a good fit, and talent nodes can unlock options. Until then, any adventurer can take any option.
- **Class default builds:** each class has a default pick on every axis (e.g. Vanguard: Tank · Front line · Protect allies). Random recruits use it, so a party plays sensibly with no setup.
- **Unlocks:** a small starter set is free; the Library unlocks the rest and more habit slots (§4).
- **Saved loadouts:** a named loadout holds the party's stance and formation and each adventurer's picks, and from M4 their talent build too (§4). Loadouts are applied on the Prepare screen.
- **Readable:** the party card shows "Mira · Healer · Back line: mending Bram (30% HP)", and every AI log line names the option that caused it.
- **A decision prompt (§8) answers one moment**, over the stance's own choice, until that moment has passed. It changes no tactic, and never overrides a safety rule such as the HP the party flees at.
- Options that need missing mechanics arrive with them: *Ambusher* with sleeping monsters and stealth (M5), *Secret seeker* with secret doors and chests (M8).

### 5.3 Baseline behavior (must be competent with no tactics chosen)
Roguathia's wandering was its biggest complaint, so the baseline must not wander:
- **Exploration:** frontier-based. Path to the nearest reachable unexplored tile using Dijkstra maps, never revisit explored dead ends, and open doors.
- **Leave a floor** once exploration is complete or exploration value runs out, with a turn cap per floor as a safety net.
- **Combat:** fight adjacent enemies, and flee at very low HP when an escape route exists. When another foe comes into view, the adventurer still avoids the unseen last known positions of other threats while those memories are fresh (ETH-436). An adventurer who gives up on an unshakeable faster pursuer keeps fleeing other threats. The flight ends if none remain (ETH-425). After two consecutive turns holding position, if an enemy the adventurer gave up fleeing can still attack from range, the adventurer turns to fight all the threats it remembers. A new threat can still prompt another flight (ETH-444).
- **Under fire (ETH-336).** Rush and flight recognize a visible, unsilenced caster whose damaging patch can cover the adventurer, including the edge of the patch. Count cooldowns while the caster can pay again. Keep the usual range checks for bolts, blasts and hexes. When rushing a patch caster, prefer a detour and use the existing bounded wait at dangerous ground.
- **Inventory:** never pick up corpses or junk by default, auto-equip clear upgrades, and, when overloaded, drop what is worth least for its weight (nothing that would still fit).
- **Food:** there is no hunger meter and no starvation. Food is an optional consumable that grants a short-term buff when eaten. Buffs of different effect types stack; eating food with an effect type that's already active refreshes that buff instead of stacking it. Before a tough foe is next to them (one well above the floor's Danger, marked, named or far beefier), an adventurer eats the best buff meal they carry (ETH-054), unless that buff is already running with time to spare.
- **Repeated flights (ETH-373):** Changing floors clears the blocked area, flight count and recovery rest. A party already escorting someone home stays together across stairs until recovery, separation or another flight.
- **Stuck detection:** if position or explore percentage hasn't changed in N turns, change goals and log it.

### 5.4 Manual control
- **Possess** any adventurer to play them directly with full roguelike controls (move, attack, use, pick up, stairs). Releasing them hands control back to the AI.
- Pause, plus speed steps of 1× / 2× / 4× / 8× / max.

### 5.5 Time-away progress
"Offline progress" in this doc means progress made while the game is **closed**. It is
unrelated to the offline-only constraint.
- On load, simulate the time away headlessly at max speed, capped at **8h**, which Tavern upgrades raise.
- If full simulation is too slow, fall back to a statistical estimate from the player's recent run averages, and say so in the summary.
- Show a "While you were away" summary.
- If auto-restart (§2) is off, the time-away simulation finishes only the current run and then stops, the same way the game does while open.

---

**Companions.** Summons, pets, ghosts, over-cap recruits and escorts can fight on the party’s side for a
run. They attack adjacent enemies, can close on visible foes near their leader, and following companions
return to within two tiles of that adventurer. When the leader falls, they turn to the nearest living
adventurer on that floor, with ties broken by entity id. A following companion within two tiles accompanies
its leader through stairs. Adventurers descend or leave as soon as their own group is ready. Companions
leave on expiry or dungeon exit, and a party with no living members wipes. Grove keepers stay in their
clearing and ring under their own rules.

## 6. Run modifiers and goals

### Quests
- **Contracts** are main quests, picked on the Prepare screen. Types: *Recover the relic* (bottom floor; the relic, like a building quest’s item, drops where its bearer falls and is fetched again, on the way home after the contracts were done with the same care as Gather goods; on any other retreat nobody makes a detour, but one standing on it picks it up, ETH-431), *Slay a named foe* (a unique with its own guard on some floor of a named stratum, never its last; offered once the party has seen that stratum; any death counts, and a contract whose stratum a fork has closed off can’t be completed that run, ETH-026), *Gather* (bring out N goods, one lying on each floor of a range, so there are spares; a fallen bearer’s goods drop where they fell, and a party that turned for home with its contracts done picks up any goods it has seen on its way, though only while nobody has gone on up ahead, and never on a retreat for another reason), *Delve* (reach depth N and walk out), *Building quests* that open a town building or its next tier (§4), and later *Rescue* (a lost adventurer or a fallen one's heirloom, §7). Contracts last one run; a failed contract can be taken again on a later run.
- The player starts with one contract slot; the Guild Hall adds more. **Victory needs every selected contract complete, and the party then has to walk back out.** Prepare shows the fixed price for the chosen dungeon including Guild upgrades. A wipe can still cost a share of completed contracts. Returning victorious with two, three or four contracts pays an extra 10%, 20% or 30% respectively on their combined Guild-adjusted Renown and Trophies. Round down once per currency before applying Omens. Bounties, exploration and Chart Fragments do not count toward this bonus.
- **Contract prices (ETH-141).** The Old Delve and Underfold relics pay 150 and 1,200 Renown respectively, with 15 extra Chart Fragments in the Underfold. Gather and Delve each pay 120 in the Old Delve and 900 in the Underfold. Wardlamps and Waystones weigh nothing but still drop on death. Slaying Nan Tallowmere, Captain Morrowless and Brother Halite pays 175, 200 and 800 Renown respectively. Drinking from two fountains pays 50 Renown on the Old Delve board and 200 on the Underfold board. Other Underfold board rewards include 100 Renown for finding three traps or reaching floor 9, and 150 for crossing a specified branch or route. Underfold requests discovered during a run pay 75 Renown for a non-kill objective.
- **The return trip:** floors already explored are crossed quickly along known paths, but some monsters respawn, so the stance and retreat behavior still matter. On any retreat, when the last survivor climbs away from a known dropped relic or building-quest item, the log warns once that the contract can’t be completed. The status clears if a survivor picks it up again.
- **Bounties** are side quests ("kill 9 gloam rats", "drink from 2 fountains"). They come from a bounty board on the Prepare screen and from encounters in the dungeon. A bounty never ends the run, never sends the party home and never counts for victory. Its reward joins the run's at-risk total the moment it is done, so the Omen multiplier applies and a wipe loses 25% of it like any other earnings (§3); the Guild's contract bonus does not reach it.
- **The board** (ETH-029, ETH-462) shows 3 bounties for the chosen dungeon, at most one kill bounty and one route bounty, and is drawn again after each finished run; reloading can't reroll it. The player takes 1, or none (the Guild Hall's *Second Posting* makes it 2), and a Rematch keeps the last run's. It never names a monster, stratum or way the player hasn't met, and one the chosen Omens rule out (fountains under Dry Wells 2) says so. Kinds: kill a common monster, a stratum mini-boss or a non-boss elite; collect gold on 3 different floors; drink from 2 different fountains; find 3 traps; reach a floor; and **route bounties** (a side of a fork, or a named way), paid on reaching the floor where the two sides meet again. The new generic notices appear after meeting a mini-boss in that dungeon, an elite template or gold respectively. A run whose forks don't offer the way just fails it, at no cost.
- **Found bounties** (ETH-030, ETH-462) come on top of the board’s and use no slot. Three things hand one out when used, a caged captive, a leaning shrine and a dead delver’s last letter, and the party takes it on at once, with only what happens from then on counting. About half of runs have one in the Old Delve (floors 2–7); the Underfold has two separate chances of one (floors 2–8 and 9–16); never on a stratum’s last floor, and a run never gets the same giver twice. About three in four are **kill bounties**, usually for creatures common on the floors of the stratum (the captive’s always is, naming its captors, who it may be the first the player hears of); the shrine may ask for a non-boss elite. The shrine may instead ask for a drink from 1 more fountain or 2 hidden traps found (neither where the run has none), and the letter may ask to be carried 3 new floors deeper or for gold collected on 2 different floors after acceptance. A kill pays 10 Trophies (Underfold 35), the others 15 Renown (75). The captive leaves on its own and never joins the party. Otherwise a found bounty is a bounty like any other; a Rematch doesn’t copy it, and the Codex lists it once the party has taken it on.
- The baseline AI weighs contract targets heavily and bounty targets lightly (ETH-031). It makes short detours only: a strike on a sleeping kill target within 12 tiles (under the same limits as a walk, so none with *Avoids combat*), a drink from a new fountain within 8 steps when calm, and the fork a route bounty asks for when the route preference is “by stance”. The *Bounty hunter* habit walks up to 30 steps to a fountain, or to a kill target that is asleep, or awake and in sight. Trap and reach-a-floor bounties have nothing to walk to. No detour while fleeing, below half HP, overloaded, heading home, rallying, past the floor’s turn limit or with a more urgent errand, contract work included; with an awake enemy that can hurt the party in sight, or seen a moment ago (a sleeping one does not count), only the habit’s walk to an awake target. That walk is not for an adventurer whose picks keep it back: a range option that stands off, or a role that hangs back or scouts (Healer, Scout and the roles built on them). With *Avoids combat* the habit walks to no monster at all, awake or asleep; fountains still count. The walk also gives way to an ability ready to use and a shot, and stays out of opened bonus sections. An unused giver the party has seen is walked to like a new fountain (8 steps, or 30 with *Bounty hunter*), under the same limits, and nothing reads what it holds. A bounty never delays turning for home or holds the party on a floor, and nothing reads a monster, fountain or sign the party hasn’t seen.

### Elites and mini-bosses
Elite monsters can appear on any floor, with a name prefix and 1–2 traits (e.g. *Venomous*, *Swift*). A dungeon is built from **strata**: themed bands of 3–4 floors (monster families, floor type, flavor). A themed mini-boss guards the stairs down on the last floor of each stratum. Elites and mini-bosses drop magic items from a better loot table (more affixes, higher rolls, more enchantment, a chance of an artifact).

Some of the dungeons’ own artifacts are **legendaries**, three in the Old Delve and twelve in the Underfold (ETH-351, ETH-461): each does something ordinary gear does not (a fork of a blow to a second foe, a ward for allies on a kill, one save from death in a run, traps that do nothing to the wearer, ground that burns where a foe fell). The effect shows once the item is identified, and the party’s gear picks count it. The two that improve healing count only for someone with a cast ability that heals an ally.

### Gear worth keeping cursed (ETH-463)

From floor 4 in either dungeon, one in four ordinary cursed melee weapons and body armors found on the floor without a special enchantment carry a bargain. Two dungeon-exclusive artifacts also start with one. The bargain replaces the usual curse penalties. It locks the slot until cleansed.

| Gear | While locked | After uncursing |
|---|---|---|
| Wild Swing melee weapon | +4 damage, −3 accuracy | +1 damage |
| Ironbound body armor | +4 armor, 10% slower | +1 armor |
| Bellringer’s Debt (mace, Old Delve 5–9) | +6 damage, −2 armor | +2 damage |
| Borrowed Hour (ring, Underfold 13–18) | 20% faster, −3 evasion | 8% faster |

A Scroll of Uncursing cleanses worn gear. A blessed scroll also reaches the pack. **Keep for the run** protects a cursed bargain from all scrolls and automatic tempering, even at low HP. Ordinary curses still lift. If only protected bargains would be known targets, the game refuses the order and saves the scroll. Untick the box or choose **Let the AI decide** to restore normal cleansing. Tempering you choose yourself can cleanse a kept bargain before enhancing it. The smaller bonus stays with the item even after a swap. These finds give no extra run reward.

Bucket Brigade can pass a known bargain to an ally who would safely equip it. The AI will spend a scroll to free an unprotected weapon slot for an identified weapon its Range pick prefers, even if that weapon scores lower.

### Omens (opt-in difficulty)
Each Omen has ranks, and each rank adds to the reward multiplier. Examples:
- *Gloom*: the party sees less far. Monsters see as far as ever.
- *Ravenous* (+5% or +10%, Guild Hall): meals last half as long at rank 1 and a quarter as long at rank 2, where no meal is double strength (ETH-053). Buff meals run 30 or 15 turns instead of 60, a field ration regenerates for 5 or 3 turns instead of 10, a honey cake for 4 turns, or 2 at 1 HP a turn, instead of 8, and a trail biscuit heals 1 HP. Potions, fountains, class heals and other Regenerating sources are untouched, the party waits for a shortened meal to run down further before eating again and never renews one with half its length or more still to run, and food stays optional: there is no hunger.
- *Thriving Dark*: hurt monsters heal over time, unless they are burning.
- *Dry Wells*: at most one fountain a floor, then none.
- *Stalker's Ledger*: elite monsters appear more often.
- *Cursed Hoards*: more cursed items, and fewer items on each floor.
- *Short Leash*: a time limit on each visit to a floor, after which hunting packs come. It never ends or retreats the run.
- *Unquiet Halls*: floors don’t stay cleared. Up to 1–3 groups arrive out of sight while the party is on a floor, and new creatures move into a floor left for 50 turns or more, on the way out too. Count from the turn the last living party member leaves the floor or dies there. These creatures pay XP and Trophies like any monster.

Omens start locked. Town-tree nodes unlock most of them (each building has a few themed ones, e.g. the Smithy's *Cursed Hoards* and *Armed Warbands*), and winning a run with Omens worth +30% or more unlocks more (*Thriving Dark* and *Short Leash*; cosmetics may follow). A tree node never turns on extra danger by itself and never pays its own risk bonus: all opt-in risk goes through an Omen and its one reward multiplier. The exceptions are places in the dungeon, Reaches and route forks, which pay for their own risk in what is found there.

**Cursed modifiers found in the dungeon** (ETH-105): rare opt-in encounters placed in windowed depths (Old Delve floors 2–6; Underfold floors 2–8 and 9–16, 45% per window, never floor 1 or the bottom floor). On sight, a decision prompt names the exact bargain and reward bonus: accept for the rest of the run, or leave it alone (unanswered, **Reckless** always accepts, **Plunder** accepts at 70% party HP or more, and **Steady**, **Cautious** and **Delve** refuse).
- *Black well* (uncommon, 55%): raises one rolled non-maxed Omen by up to 2 ranks for the rest of the run.
- *Glass Pact* (Cracked mirror, rare, +35%): everyone (party and monsters) has −30% Max HP and +50% Damage.
- *One-Way Door* (Latching arch, rare, +35%): silent while descending; once the party turns back, every monster gains +25% Max HP, +20 Speed and +2 Damage.
- *Death’s Wake* (Mourning censer, rare, +30%): slain monsters make kin within 3 tiles Hasted (3t) and Emboldened (4t), and lash adjacent adventurers for 15% of Max HP (2–10 dmg).
- *Gilded Yoke* (Gilded scales, rare, +30%): gold finds yield +50% more gold, and every 30 gold carried slows every adventurer by −1 Speed (up to −25).
- *Flickering Dark* (Snuffed lantern, ultra-rare, +40%): cycles 12 turns bright / 12 turns Eclipse (party −4 Sight; monsters +3 Accuracy and +2 Damage).
- *Blood-Roused Dark* (Rusted handbell, ultra-rare, +40%): every monster dropping below 50% HP triggers a one-time enrage (Hasted 4t, Fortified 4t, Warded 6 for 5t).

All mid-run curses feed the single reward multiplier and appear in the live status pill, Run Summary and Run History. Prepare Omens alone still count toward *win with Omens* unlock milestones.

### Conducts
Planned for M8, with deities and Favor (ETH-429).

Tracked automatically each run (pacifist, never wore armor, never changed gear, no prayers, and so on). Keeping a conduct grants Favor. Some deities **require** certain conducts as taboos.

### Deities
The patron is chosen before the run. Each deity has:
- A **blessing**: a passive effect.
- A **taboo**: break it and you lose Favor or provoke divine anger.
- A **devotion tree**: the prestige layer.

The dungeon also contains altars: pray at them, sacrifice there, or convert them to your patron.

### Floor variety and routing
Floor types include caves, mines, flooded floors, fortresses, swamps, lava fields, towns and a single big room.

**Spore beds** (ETH-325): the Mycelial Warren, the Underfold’s first three floors, has soft patches of fungal floor over about a tenth of its open ground. A step onto one takes half again as long, and stepping on from firm ground (walked, swapped, shoved or pulled) makes the walker Drowsy for 3 turns, which status resistance can shorten. Fungi and Mossfolk live on them and feel neither. They do no harm, sight and shots cross them, and a firm route always joins the stairs, so the party takes a short way round and crosses when the way round is long.

**Route forks** (M5.7, designed in ETH-377; the Old Delve’s fork is live from ETH-298; click-to-choose from ETH-418; the Underfold’s forks from ETH-416; scouting from ETH-417): below some mini-bosses the party picks one of two staircases, each to a different stratum of the same length and depth. The choice is final, because the other staircase collapses, and the party climbs home the way it came. Each branch rolls a **route type** (Quiet, Laden, Blooded, Wakeful or Provisioned Way) with one risk and one reward, named on a sign at its stairs. Once the party knows one of the fork’s staircases (seen, or drawn on a map) and has read the signs, the player can order a staircase by clicking it or with the strip over the map (again to take it back), which outranks the route preference and the stance and only picks the route; leading a possessed member down settles it either way. Without a direct order, a slay contract takes priority when its foe is on one branch. Otherwise a route preference you set on Prepare decides; left at “by stance”, an unfinished route bounty picks its side (the first taken, if two disagree), else the stance does. Like a Reach, a route pays for its risk with loot on the route and never changes the Omen reward multiplier. The Cartographer’s *Waymark Rubbings* reads both signs as soon as the party enters the stratum above the fork, and *Field Gazetteer* adds each branch’s monster families and mini-boss; neither shows a length, a floor number or the depth. Design: [`design/m57-route-forks.html`](design/m57-route-forks.html).

**Traps** (ETH-046): from floor 2, 1 to 3 traps a floor, each working once and hidden until found. They are setbacks more than killers: a Dart slit, a Snare, a Clatter line (noise), a Firepot and a Numbing needle, the last two only at higher Danger. Adventurers notice them by Wits as they walk and search after one turns up and before a guarded cache; the party walks round a found one and, where it blocks the only way, its best Finesse hand tries to disarm it. Monsters set one off only when shoved or pulled onto it, and a monster it kills counts for whoever did that. The Cartographer’s *Tripwire Ledger* marks some on arrival. The player chooses nothing about them in a run.

**Bonus sections** (also called **Reaches**, the name players see; the two terms mean the same thing) are optional, dangerous areas that extend selected floors beyond their usual bounds (for example a Treasure Vault, an Elder Grove or a Trial Hall). They are generated from the run seed whether or not they can be entered; a sealed gate keeps the party out until the player buys that type's chart at the Cartographer. Each of the seven types has its own 40% chance to be in a run (ETH-406; about 2.8 Reaches a run, sometimes none), whatever the guild owns. The player reads that chance in each access chart's description, and is never told whether this run has a given type. Each type appears at most once per dungeon per run, and each reward, plus its Chart Fragments, is claimed once. The party stance decides whether the AI goes in: once the stairs down are known (on the bottom floor, once it is explored) the party gathers at the open gate and goes in together, and leaves when the section is explored, the floor’s turn limit runs out or it turns for home. A fleeing member who gets out gives the section up for the run. Design: ETH-293.

**Reach populations** (ETH-432) are extra. The main floor keeps its full monster budget even when a Reach appears. Larger Reaches hold more enemies in proportion to their area. Guards and ambushes get 1.25× their original counts and patrolling enemies get 1.5×, rounded once after scaling for area. A small Treasure Vault now has eight sentries and three enemies on one patrol. The Cold Crucible still has one Guardian and at most four tenders. The Trial Hall keeps its scripted fight. Danger, reward rules and the return surge stay the same.

---

The Elder Grove's chart opens a predator ring around a sheltered clearing. Two or three friendly keepers venture into the ring when the first living adventurer enters. They fight predators and can withdraw behind the willow curtain. The party can help them and cannot hurt them. Greet any adjacent survivor to fully heal living party members on the floor and receive two mending draughts, two foods and five Chart Fragments once. If the keepers all fall before the greeting, the offer is lost. Their kills do not count toward party kill rewards or kill bounties (ETH-310).

## 7. Lineage

- **Roster:** named adventurers with history (runs, deepest floor, peak level, kills), traits, titles, tactics and a talent build. Survivors come back with these, but **levels reset to 1** each run (§4, Class Mastery). A title is earned by surviving a fifth run. The dead leave the roster for the graveyard. The roster holds 50: past that, the adventurer with the fewest survived runs who is in no party slot and not marked to keep leaves (at most 46 can be kept), and the run summary says who. The player may also dismiss one between runs. A survivor whose class or race isn't bought yet joins the roster but can't go until it is. The Lorekeeper's healing-tree capstone can resurrect a fallen party member during a run, at a high cost (a reagent bought in town or found in the dungeon).
- **Gravestones:** a fallen adventurer leaves a grave on the floor where they died, holding one **heirloom** (their best item). Later runs can find it. Whoever takes it keeps it and wears it on every run until they die, when it goes to their grave, or retire, when they pass it on. Each adventurer can have one. Some graves raise a **ghost**, either hostile or an ally if the Ossuary is upgraded. The party can **pay respects** at a grave: read the epitaph, take minor loot from that adventurer's last run, and receive a short boon from the fallen adventurer's patron deity.
- **Quirks:** adventurers gain traits from what happens to them, at most three, each purely good or purely bad.
- **Retirement:** veterans can retire to a Tavern job for a permanent passive bonus (smith → better starting gear, cartographer → map knowledge, and so on).
- **Descendants:** new recruits can be kin of a fallen adventurer and inherit one trait.
- **Found in the dungeon:** very rarely the party meets a lost adventurer who joins them for the rest of the run, at a lower level than the party's best, even beyond the party cap. They can be of a class the guild hasn't unlocked yet. They come with one random talent tree filled, capstone included, whatever the guild's Mastery. They earn 50% Mastery XP for their class, and leave after the run unless their class is unlocked during that run, in which case they join the roster with a line of backstory.
- **Graveyard tab:** a memorial list with epitaphs and the best item each was wearing, starting kit aside. It is cosmetic, but it gives the game personality.

---

## 8. UI

A desktop app (§9) with a dark theme. The dungeon uses colored monospace ASCII glyphs; a tileset is a possible later option. It should still be usable at tablet width.

### Layout (in-run)
```
┌──────────────────────────────────────────────────────────────────────┐
│ Renown 12.4k  Trophies 3.1k  Favor 40 │ Floor 7/20 · Turn 4,812 │ ⏸ 1× 2× 4× 8× │
├───────────────┬──────────────────────────────────────┬───────────────┤
│ PARTY         │                                      │ TABS          │
│ ┌───────────┐ │          DUNGEON MAP                 │ Tactics       │
│ │@ Mira  Val│ │     (glyph grid, fog of war,         │ Town          │
│ │HP ████░ MP│ │      follow selected / whole floor)  │ Codex         │
│ │→ exploring│ │                                      │ Graveyard     │
│ │  (Scout)  │ │                                      │ Stats         │
│ └───────────┘ │                                      │ Options       │
│  ...          │                                      │               │
├───────────────┴──────────────────────────────────────┴───────────────┤
│ LOG [All][Combat][Loot][Discovery][AI]   Mira quaffs a potion (Quick to quaff) │
└──────────────────────────────────────────────────────────────────────┘
```

- **Party cards** show HP/MP bars, status effects, the adventurer's role, the current **intent** in plain language, and which tactic produced it.
- **Map:** hover a tile to inspect it. Click an adventurer to select and follow them; double-click to possess.
- **Log:** filterable, with color-coded entries. AI log entries explain each decision.
- **Tactics panel:** the party's stance and formation, then one row per adventurer with a picker per axis (role, range, focus) and their habit slots. Locked options show a padlock and the Library node that unlocks them. Every option has a tooltip with what it does and a hit count for this run. Loadouts can be saved and applied.
- **Town:** one panel per building, with its upgrade tree drawn as a node graph.
- **Codex:** every class, race, monster, item and Omen, filled in as it is discovered.
- **Run summary** modal and **While you were away** modal.
- **Decision prompts** (ETH-226, ETH-105) offer two choices over the map at five moments — a route fork, entering a Reach, a Reach's reward (the challenge stone or the anvil), a guarded cache and a mid-run cursed modifier bargain. The panel marks the choice the tactics would take and explains why. The run waits for the time set in Options (0 to 20 seconds, 10 by default, or until answered). At Max speed it never pauses. Each kind can be left to the tactics. You can change a choice until the moment has passed. If a possessed adventurer settles the last pending decision, the prompt pause ends too.
- **Keyboard:** `Space` pause, `1–5` speed, `P` possess or release, `Q` / `E` or `[` / `]` cycle adventurers (not `Tab`, which moves focus). While possessed, WASD plus Q/E/Z/C (or the numpad) move, so Q/E become diagonals and only `[` / `]` cycle.
- **Codex:** a wide two-pane modal (list and search on the left, the entry on the right). Undiscovered entries show their glyph and a hint; monster entries reveal more at 1, 10 and 50 kills.
- Every number and icon has a tooltip. Respect `prefers-reduced-motion`, and never use color alone to convey meaning.

---
## 10. Roadmap

The milestones are broken down into work items in the backlog (§11). Every milestone ends with a balance check item that also covers its major content additions (`docs/DIFFICULTY_PHILOSOPHY.md` §9.1).

1. **M0 – Skeleton:** scaffold the project; sim core with one floor, one adventurer, baseline exploration and canvas map; pause and speed controls.
2. **M1 – A full run:** multiple floors, stairs, combat, items, death, run summary, auto-restart; the Recover-relic contract and the return trip; attributes, leveling, monster roles, equipment slots, enchantment and identification.
3. **M1.5 – Living Dungeon & Balance:** extensible Danger scale and hidden variable dungeon depth, expanded starter bestiary and templates across Danger bands, threat-budget room encounters with group engagement and corridor patrols, return-trip deep surge, and the systemic balance pass (`ETH-080`, see `docs/DIFFICULTY_PHILOSOPHY.md`).
4. **M1.6 – Review follow-ups:** fixes found while reviewing merged items. Identification secrecy and curse safety for the idle player (`ETH-142`), a content check that every discoverable def can appear in a run (`ETH-143`), and per-monster Codex kill tiers (`ETH-144`).
From M2 on, each milestone is one theme, so a milestone delivers one capability the player can feel. Work is ordered by that capability, not by which epic it touches. (The shared foundations, such as the objective engine, run-wide modifiers, monster templates, the chronicle and the Codex, were built early and are already done.)

5. **M2 – Meta loop:** a run's earnings buy choices in town that change the next run. deeper Guild Hall and Smithy trees with ranked nodes, Foundations vs. Tactics, a starter set of classes and races to unlock, building and building-tier quests, gold and carried items to Trophies, persistent adventurer records, Class Mastery XP tracking, desktop packaging with file saves; economy pacing capstone. Its remaining work runs in two stages before the capstone:
   - **M2.1 – Town trees:** the Guild Hall and Smithy trees (Tiers I–II) from the approved town-tree page ([`docs/design/town-trees.html`](design/town-trees.html)), including the nodes that need new mechanics.
   - **M2.2 – Minimal Omens:** Omen ranks, the one reward multiplier and the Prepare toggle, plus the first four Omens that the Guild Hall and Smithy unlock. The rest of the Omens stay in M6; conducts moved to M8.
6. **M3 – Tactics and AI:** ability tags, the tactics engine and panel (party stance and formation; each adventurer's role, range, focus and habits), class default builds, the Controller role with the first stun and debuff sources, the Library and its quest, saved loadouts, smarter baseline escapes; tactics balance capstone.
7. **M4 – Classes and roles:** proficiencies and aptitudes, class abilities (an ability engine with MP and cooldowns, 1–2 starting abilities per class, 3–4 per talent tree) and the statuses they need, class fit for tactics (class-only options and bonuses for a good fit), the talent tree engine (three trees per class, per-adventurer builds), a fifth class (an elemental caster with heal-over-time, fire and water trees), resurrection as the Lorekeeper's healing capstone, a corpse-eating woodland race; composition and tactics balance capstone (with M3's deferred tactics pass).
8. **M5 – Foes and loot:** monster abilities on the ability engine (finite MP and cooldowns), dungeon strata with themed mini-bosses (the Old Delve becomes 3 strata, about 9–12 floors), monster families and new casters, uniques, elites, sleeping monsters, affixes and artifacts, more enchantments, food buffs, identify polish, party-scaled return surge. Its balance capstone runs at the end of M5.5 (below).
   - **M5.1 – Miscellaneous:** changes held until after M5 (equip from the pack without possessing, a shared-inventory unlock).
   - **M5.4 – Review fixes:** queued transfers, stack weight, sleeping monster wake checks and throw-order hints (ETH-256 through ETH-260).
   - **M5.4.1 – Merge review follow-ups** covers ground zones, status and Barbed kill credit, saved talent edits, area effects and thrown flasks on sleepers, stale and cross-floor Give orders, stash validation and identify secrecy, aura-loss vital clamping, possession on death, boss rally fixes, and damage and healing breakdowns (ETH-261 through ETH-265, ETH-270, ETH-272 through ETH-278, and ETH-282).
   - **M5.5 – The second dungeon.** The Underfold has seven strata and 21–25 hidden floors. It opens after the first Old Delve victory, starts at Danger 4 (harder than the Old Delve, which starts at 1) and grows much harder. Add a difficulty preview and unique gear exclusive to each dungeon, gated by depth in the Underfold. ETH-166 tunes the Old Delve and then the Underfold.
   - **M5.5.1 – M5.5 review follow-ups.** [ETH-332 through ETH-348](../backlog/M5.5-REVIEW.md) cover flooded revivals, AI decisions and saves, dungeon discovery, gear and contract guidance, reporting and backlog accuracy.
   - **M5.6 – Cartographer and bonus sections.** Dungeon encounters (ETH-116, pulled from M6), Chart Fragments, the Cartographer and its access charts, seeded bonus sections in both dungeons (Treasure Vault, Elder Grove, Silent Bellfoundry, Collapsed Survey, Trial Hall, Ember Glassworks, Cold Crucible). Closed 2026-12-24 without a balance pass; ETH-299 holds that for later.
   - **M5.7 – Route forks.** Forks in both dungeons between a stratum and an alternate one ([design](design/m57-route-forks.html), ETH-377): five route types, three new strata, route preferences, click-to-choose and Cartographer scouting. Closed 2026-12-25 with a milestone review (ETH-424, [deck](design/m57-review.html)) and no balance pass; ETH-378 holds that for later.
9. **M6 – Quests and risk:** everything the player opts into on the Prepare screen: more contract types, the bounty board and bounty encounters, more Omens and cursed modifiers taken mid-run, decision prompts, traps, living Grove keepers and unique legendaries. Closed 2026-12-28 with a milestone review (ETH-428, [deck](design/m6-review.html)) and no balance pass; ETH-167 holds that for later, and *One more floor?* (ETH-225) is on hold.
   - **M6.1 – Deferred review follow-ups:** follow-ups from the M5.5, M5.6 and M5.7 reviews: AI loops, hidden things that leak, and UI and tooling faults. From the M5.7 review ([`backlog/M5.7-REVIEW.md`](../backlog/M5.7-REVIEW.md)) come save recovery races, the unseen-pull secrecy leak, Husk nurse and hatch caster classification, fork config validation, Lost Chart names for the alternate strata and docs parity for route forks (ETH-440 to ETH-450); its polish items (ETH-451 to ETH-458) wait in `later`. Closed 2026-12-30 with a [written summary](../backlog/M6.1-SUMMARY.md) (ETH-464).
   - **M6.2 – M6 content expansion:** more unique-effect legendaries (including the Old Delve), wider bounty objective types, and tempting cursed items with trade-off effects (ETH-461 to ETH-463), plus the known problems left from M6.1: AI loops and one display leak (ETH-465 to ETH-469, ETH-472 and ETH-473). Closed 2027-01-01 with a [written summary](../backlog/M6.2-SUMMARY.md) (ETH-475).
10. **M7 – Lineage:** roster and graveyard, gravestones and heirlooms, retirement and the Tavern, allied creatures and ghosts, quirks, descendants, dungeon recruits, nemeses, the Rescue contract, ballads and a trophy room, with two-tier Ossuary and Tavern trees. It closes with a milestone review (ETH-488) and no balance pass; ETH-168 holds that for later.
11. **M8 – Gods and world:** deities and altars, conducts, grave boons, themed dungeons, merchants, vaults, floor events, time-away catch-up; capstone.
12. **Later:** tileset, more content, achievements, cosmetics, pets, balance passes.
