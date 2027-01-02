# Ethuathia visual design

How the game looks. The game design is in [`GAME-DESIGN.md`](GAME-DESIGN.md) (§8 for UI
requirements) and the technical design is in [`ARCHITECTURE.md`](ARCHITECTURE.md).

**Direction: modern dark panels around a monospace glyph map.** The interface is calm and
dense, set in a sans-serif. Monospace is used only where alignment matters: the dungeon map
and the log. Panels stay quiet so the colored map is the most vivid thing on screen.

The hex values below are the ones in `src/ui/tokens.css`. `test/ui/tokens.test.ts` checks
that the two agree and that every text color has at least 4.5:1 contrast on the surfaces it is
used on (§2.6).

---

## 1. Principles

1. **The map is the picture.** Saturated color belongs to the dungeon. Panels use greys, with
   color only for meaning (HP, currencies, log categories) and one accent.
2. **Never color alone.** Every state that color signals also has an icon, a label or a
   border style.
3. **Everything explains itself.** Any number, glyph, icon or content name can be hovered.
4. **Dense but ordered.** Small type and tight spacing are fine; alignment and consistent
   spacing keep it readable.
5. **Quiet motion.** Short fades and one brief hit flash. All of it off under
   `prefers-reduced-motion`.

---

## 2. Tokens

Defined once as CSS custom properties in `src/ui/tokens.css`. Components never use raw values.

### 2.1 Surfaces and text

| Token | Value | Use |
|---|---|---|
| `--bg-app` | `#0e1116` | Window background, map background |
| `--bg-panel` | `#151a21` | Panels |
| `--bg-raised` | `#1c232c` | Cards, inputs, tree nodes |
| `--bg-hover` | `#242d38` | Hover and pressed states |
| `--border` | `#2a333f` | Panel and card borders |
| `--border-strong` | `#3a4656` | Hover borders, tooltip borders, dividers that need weight |
| `--text` | `#e3e8ee` | Primary text |
| `--text-muted` | `#97a3b3` | Labels, secondary text |
| `--text-faint` | `#7e8a99` | Disabled text, placeholders |
| `--accent` | `#e8a33d` | Selection, primary buttons, possession |
| `--on-accent` | `#1a1204` | Text on accent fills |

### 2.2 Meaning

| Token | Value | Use | Also shown as |
|---|---|---|---|
| `--hp` | `#e0726f` | Health | "HP" label, heart icon |
| `--mp` | `#5a96db` | Mana | "MP" label, drop icon |
| `--xp` | `#6fbf73` | Experience | "XP" label |
| `--renown` | `#e6c35c` | Renown | laurel icon |
| `--trophies` | `#d8d2c4` | Trophies | skull icon |
| `--fragments` | `#7cc8c0` | Chart Fragments | ◈ icon |
| `--favor` | `#a886e0` | Favor | flame icon |
| `--good` | `#6fbf73` | Positive change | `+` sign, up arrow |
| `--warn` | `#e0a84a` | Caution | triangle icon |
| `--danger` | `#e3706b` | Harm, death | cross icon |

### 2.3 Log categories

| Token | Color | Category | Prefix |
|---|---|---|---|
| `--log-combat` | `#e3706b` (same as `--danger`) | Combat | `⚔` |
| `--log-loot` | `#e6c35c` (same as `--renown`) | Loot | `◆` |
| `--log-discovery` | `#5cc2c7` | Discovery | `✦` |
| `--log-ai` | `#a886e0` (same as `--favor`) | AI | `➤` |
| `--log-system` | `--text-muted` | System | `·` |

### 2.4 Type

| Role | Font | Size / line | Tokens | Notes |
|---|---|---|---|---|
| UI text | Inter 400 | 13 / 18 | `--font-ui`, `--font-size-body`, `--line-height-body` | |
| Small labels | Inter | 11 / 14 | `--font-size-label`, `--line-height-label`, `--letter-spacing-label` | Uppercase, +4% letter spacing, `--text-muted` |
| Headings | Inter 600 | 15 / 20 | `--font-size-heading`, `--line-height-heading`, `--font-weight-heading` | Panel titles |
| Buttons, tabs | Inter 500 | 13 / 18 | `--font-weight-medium` | |
| Numbers | Inter, tabular figures | as context | `font-variant-numeric: tabular-nums` | Columns of numbers line up |
| Map and log | JetBrains Mono 400, 700 | map: fitted; log: 12 / 17 | `--font-mono`, `--font-size-log`, `--line-height-log` | 700 for bold glyphs such as stairs |

No fonts load from the network; both families ship in the app bundle. They come from the
`@fontsource/inter` and `@fontsource/jetbrains-mono` npm packages. `src/ui/fonts.css` has its
own `@font-face` rules that point at the packages' `.woff2` files for the **Latin** and **Latin
Extended** subsets (Latin Extended covers accented names) and, for JetBrains Mono at 400 and
700, the **Greek** subset (ETH-254, §4.6). Vite copies just those 12 files into the build. No
`.woff` fallbacks ship, since the webview reads `.woff2`. Characters outside those subsets
(Cyrillic, symbols such as `⚔` or `≈`) fall back to the next font in the stack, so map glyphs
must come from the bundled subsets (§4.6). Add a subset there if content starts using another
script.
Both families are under the SIL Open Font License 1.1, and the build writes the two license
texts to `dist/licenses/`.

### 2.5 Shape and spacing

- Spacing scale on a 4px grid: 4, 8, 12, 16, 24 (`--space-1` to `--space-5`).
- Radius: 8px for cards and panels (`--radius-card`), 6px for buttons and chips
  (`--radius-control`), 999px for pills (`--radius-pill`).
- Borders: 1px (`--border-width`) `--border`. No drop shadows except on tooltips and modals
  (`--shadow-overlay`).
- Focus: 2px `--accent` outline with 2px offset (`--focus-width`, `--focus-offset`), on every
  interactive element. Set once in `base.css` with `:focus-visible`.
- Component sizes: `--control-height` 28px (buttons, tabs), `--bar-height` 6px,
  `--tooltip-max-width` 280px.
- Layout sizes (§3): `--topbar-height` 44px, `--party-width` 260px (`--party-width-compact`
  200px at narrow widths), `--side-width` 360px, `--drawer-width` 360px and `--log-max-height`
  60vh. The log's own height is not a token: the shell sets it from `uiStore` as an inline
  custom property.
- Motion: `--duration-fast` 120ms for fades and bar changes. It is 0 under
  `prefers-reduced-motion`, where `base.css` also turns off every transition and animation.

### 2.6 Contrast

Every text color has at least 4.5:1 contrast on each surface it is used on: `--text`,
`--text-muted`, `--accent`, the meaning colors and the log colors on all four `--bg-*`
surfaces; `--text-faint` on `--bg-app`, `--bg-panel` and `--bg-raised` (disabled controls never
show the hover fill); and `--on-accent` on `--accent`.

ETH-011 raised four starting values to meet this: `--text-faint` (`#64707f` → `#7e8a99`),
`--hp` (`#d9534f` → `#e0726f`), `--mp` (`#4f8fd9` → `#5a96db`) and `--danger` with the combat
log color (`#e0625c` → `#e3706b`). Each kept its hue and only gained lightness.

### 2.7 Kit

The first kit components (`src/ui/kit/`, see `ARCHITECTURE.md` §8.1) and how each shows its
state without relying on color:

| Component | States | Second signal |
|---|---|---|
| `Button` | primary, secondary, ghost, disabled, pressed (toggle) | pressed: accent fill and `aria-pressed`, or on a ghost button a `--bg-hover` fill and an `--accent` underline; disabled: faint text, `not-allowed` cursor |
| `Tabs` | selected, disabled | selected: accent underline, heavier text, `aria-selected` |
| `Card` | default, selected | selected border is twice as thick |
| `Panel` | with or without a title and actions | |
| `Tooltip` | opens on hover (250ms delay) and on focus; Escape closes it; `suppressed` keeps it closed while its trigger’s menu is open (auto-pause, Menu, the map’s Legend) | linked with `aria-describedby` |
| `Bar` | any value from empty to full | visible label ("HP") and `value / max` text; `role="meter"` |

A pressed `ghost` button (log, Codex and Stats filters, map Legend, auto-pause) stays quieter
than a primary button (ETH-401): a `--bg-hover` fill, a `--border-strong` border, `--text` and a
2px `--accent` underline. The underline is the mark that doesn't depend on color. It sits inside
the button, apart from the focus outline around it, takes no space, is at least 3:1 against the
fill, and is a border so it survives forced-colors mode. Hover brightens the border to
`--text-muted`. Pressed and disabled uses `--bg-raised` with a faint label and underline.

In dev mode, `?kit` on the dev server URL opens a gallery of every component and state.

### 2.8 Adventurer colors

Each party slot has one color (ETH-380), defined once in `src/ui/partyColors.ts`. It belongs to
the slot, not to the adventurer, and a fifth slot and beyond would reuse the four in order.

| Slot | Color |
|---|---|
| 1 | `#fff0a0` |
| 2 | `#5fa8ff` |
| 3 | `#e86fc0` |
| 4 | `#8edb5a` |

Where it shows:

- **Map:** the `@` and the off-screen edge marker (§4.1). A low-HP marker is `--danger` instead.
- **Slot badge** (`shell/SlotBadge`): the slot number in `--bg-app` on the color, beside the name on
  party cards (full and compact), the right panel (the party view's lines and a hero's details), the possessed strip, the map's follow chip
  (§4.4), This run stats and the run summary's party. The badge is hidden from screen readers, which hear the name.
- **Names** in log lines, highlights, the Chronicle toast and the run summary's Moments: the name
  in the color, a little bolder: 700 in the monospaced log (JetBrains Mono has only 400 and 700,
  with one advance width, so lines don't shift), 500 in the Inter places. A past run uses its recorded party's order. A name two members
  share stays plain where the sim wrote it into a sentence, since it could be either. So does a
  name inside a longer content name (the Marrow of "Marrow pie").

The color is never the only sign (§7): the number or the name is always there. It is not used for
selection, possession, low HP or death, which keep their own signs. Every color is at least
4.5:1 on all four `--bg-*` surfaces, the four stay apart under protan, deutan and tritan vision,
and none repeats a token (`test/ui/partyColors.test.tsx`).

On the Prepare screen the party, tactics and talent panels show the badge for each open slot (ETH-392).
A locked slot keeps a plain muted number.

---

## 3. In-run layout

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ ♛ 12.4k ☠ 3.1k      Floor 7 / 20 · Turn 4,812  Stance ▾  ⇡    ⏸ 1× 2× 4× 8×  ≡ Menu │
├──────────────┬────────────────────────────────────────────┬──────────────────────┤
│ PARTY    ‹ › │                                            │ TACTICS            » │
│ ╭──────────╮ │      ##########          #########         │ Loadout [ Careful ▾] │
│ │1 Mira  Lv│ │      #........#          #.......#         │ ╭─ Party ──────────╮ │
│ │HP ▓▓▓░ 41│ │      #..@.....+##########+...g...#         │ │ Stance  Formation│ │
│ │MP ▓▓░░ 12│ │      #........#          #.......#         │ ╰──────────────────╯ │
│ │➤ explore │ │      ####+#####          #####.###         │ [1 Mira           ›] │
│ ╰──────────╯ │         #.#                  #.#           │ [2 Bram           ›] │
│   2, 3, 4    │         #.....>.....                       │ [3 …              ›] │
│              │                           [follow] [floor] │ Reset to defaults    │
├──────────────┴────────────────────────────────────────────┴──────────────────────┤
│ Log   [All] [★ Highlights] [⚔ Combat] …                                           │  ~160px
└──────────────────────────────────────────────────────────────────────────────────┘
     ~260px                      flexible                          ~360px
```

The run screen has one job per column (ETH-395). The **left** column shows every hero at once and
never changes with selection. The **right** panel shows either the party view or one hero's
details. Town, Codex, Graveyard, Stats and Options are windows over the run, opened from the top
bar's **Menu**.

- CSS grid with named areas: `topbar`, `party`, `map`, `tabs`, `log`.
- The log strip can be dragged taller; its height is remembered.
- **Tablet width (under about 1000px):** the right panel becomes a slide-over drawer opened from
  a button in the top bar, and party cards shrink to one line each (number, name, HP bar).

As built (ETH-012), in `src/ui/shell/`:

- `AppShell` is a two-row grid (top bar, then `main`), and `main` is the grid with the `party`,
  `map`, `tabs` and `log` areas. The narrow breakpoint is `NARROW_QUERY` (`max-width: 999px`) in
  `useMediaQuery.ts`; the shell sets `data-layout="wide" | "narrow"` from it and the stylesheets
  follow that attribute, so the breakpoint is defined once.
- The log strip's top edge is a `role="separator"` handle: drag it, or use the arrow keys
  (Shift for bigger steps), Page Up / Page Down and Home / End. The height runs from 80px to
  600px (never more than 60% of the window) and is remembered in `localStorage` along with the
  other view preferences. These are per-machine conveniences, not part of the save. (The side
  tab remembered before ETH-395 is ignored; which window or details view is open is not kept.)
- The drawer is a modal dialog: everything behind it is `inert`, Escape, the backdrop and its
  Close button close it, focus starts on Close and returns to the top-bar button.
- Party cards: the name is a toggle button (`aria-pressed`) that selects the adventurer, and a
  click anywhere else on the card does the same. Selecting opens the hero's details in the right
  panel (§3.3); selecting again, or **Back to party**, closes them. At wide widths a card click
  also opens a collapsed side panel; `Q` / `E`, `[` / `]`, the map and the follow chip leave it
  collapsed, so a hero can be followed without it. A dead member's card has a dashed border and
  reads "✝ Dead".
- The Party heading has a `group` named "Cycle adventurers" with two small ghost buttons, `‹`
  (Previous adventurer) and `›` (Next adventurer), shown once the party has members (ETH-020).
  They select the previous or next living member, wrapping and skipping the dead, so the
  selected card and the map's follow camera move with them. Their keys, `[` and `]`, come from
  the keymap and are in their tooltips and `aria-keyshortcuts`. ETH-090 adds `Q` / `E`, which
  are diagonals instead while an adventurer is possessed. `Tab` is not used for this: it
  stays the key that moves focus (§7).
- The map area's `map-canvas` and `map-controls` slots hold the map and its camera toggle
  (ETH-013, §4). The top bar's speed control filled its slot in ETH-014 (§3.1).

### 3.1 Top bar

Currencies on the left, each an icon and a `NumberText` whose tooltip shows this run's earnings
and the Omen multiplier.

The top bar and run summary show only the Old Delve Renown formula and examples until the
Underfold opens. Both then add the Underfold formula, deep bonus and examples.

With Short Leash active, the floor position shows turns left on this visit. At zero it reads
“Time is up: hunters are coming”. The tooltip explains the visit limit, the interval between
packs and the reset on returning. An elite hunter keeps its underline and elite label. Its map
tooltip says hunters pay no XP, Trophies or loot.

As built (ETH-023): the list is named "Currencies". Each shows the banked total and, while a run
goes on, this run's at-risk earnings beside it in `--text-muted` with a `+` (`♛ 156 +111`), so it
never rests on color; screen readers hear ", at risk: +111". It disappears once the run ends (the
profile has banked it). The tooltip reads "Renown: 156 banked, +111 at risk", the currency's
blurb, then what banked and at-risk mean, including that a wipe loses 25% (rounded in the
player's disfavor), with the Renown formula on Renown and the exit gold conversion rate on
Trophies (ETH-083). Run position in the centre. Pause and speed on the right as a
segmented control; the active speed is filled with `--accent` and also marked `aria-pressed`.

As built (ETH-227): the **goal line** sits under the currencies, in the same column, in camp and
during a run: the upgrade the player is working toward. A mark (⚑ pinned, ◎ picked
automatically), its name with the numeral of the next rank, `60/240` and the currency's icon,
`+100 at risk` in `--text-muted`, and a 3px bar with banked solid and at-risk hatched. With two
currencies in a price it shows the one furthest from it. An affordable goal reads
"✓ Ready to buy"; a locked one adds a padlock and why. Its tooltip (the line is focusable) has
the exact numbers for every currency, the percentage, the effect, how it was chosen and how to
pin, what locks it, and that at-risk currency isn't spendable until banked. In a narrow column
the line shortens to the mark, name, padlock and percentage, then to the mark and percentage (the
name stays for screen readers). It takes the currencies' width, with a floor where the window has
room (`TopBar.module.css`), so it never pushes into the run position.

As built (ETH-413, ETH-417): the run position, "Floor 3/10 · The Chandlery · Turn 4,812", names the shown
floor's stratum and is focusable. Its tooltip gives the floor, the stratum's name and description, and, on a
branch floor, the route type's name with its risk and reward. **Fork scouting:** with the Cartographer's *Waymark
Rubbings*, while the shown floor is in the stratum above a fork whose route is still open, the tooltip adds "Below
this stratum the stairs part:" and a line for each way ("The Chandlery, by the Laden Way."). With *Field Gazetteer* each
line is followed by "Lives here:" (the monster families of that stratum) and "Guards the end:" (its mini-boss), the
last only while the route is open. It is all words, shown once the party enters that stratum (`forkAhead`,
`inhabitantLines`). It gives no length, floor number or depth, and nothing is shown for a fork already taken.

As built (ETH-014): `SpeedControls`, a `group` named "Sim speed" of kit `Button`s with shared
borders and rounded ends: Pause (two drawn bars rather than a ⏸ character, which some systems
render as a color emoji, plus a screen-reader label), `1×`, `2×`, `4×`, `8×` and `Max`. While
paused only Pause is pressed; pressing it again resumes at the last speed. A new run always starts at 1×
(ETH-397). Each button's
tooltip says what it does (turns a second at each speed) and its key from the keymap, which is
also in `aria-keyshortcuts`.

Sim errors (ETH-021): when the host stops the run on an error, Pause shows pressed and every
speed button is marked `aria-disabled` (kit `Button` styles it like `disabled`, but a pressed
toggle keeps its fill). `aria-disabled` rather than `disabled` keeps the tooltips reachable;
they say "The run stopped on an error and can’t be resumed." A `SimErrorBanner` (`role="alert"`)
lies across the top of the map: a `--danger` border, a cross icon, a heading, a plain-language
sentence, the error text in mono and a **Start a new run** button (ETH-064: a fresh run from the
remembered Prepare choices).

### 3.2 Party card

```
╭───────────────────────────╮
│ 1  Mira            Lv 6   │   number badge in the slot's color (§2.8)
│    Warden · Lorekeeper    │   role and class, muted
│ HP ▓▓▓▓▓▓▓░░░   41 / 58   │   a ward shows over the bar
│ MP ▓▓▓░░░░░░░   12 / 40   │   only for a class with MP
│ [⚠ Low HP] [! Poisoned 4] │   marks and statuses, two rows kept
│ ➤ exploring · baseline    │   current action, two lines kept
╰───────────────────────────╯
```

Four cards fit the column without scrolling (ETH-395), so every row has a set height and nothing
on a card opens or grows with selection. When the column is shorter than about 710px (a 768px
window, or a tall log), a container query puts name, role and floor on one row, keeps one row for
marks and one for the action, and shows each status as its glyph and turns (the name stays in the
tooltip and for screen readers). More than three marks do the same in the tall card. Narrow
windows (under 1000px) use one line per hero: badge, name, `⚠`, HP bar, statuses, floor tag.

The marks, in words: **⚠ Low HP** (with a dashed `--danger` border), **◉ Possessed** (filled
`--accent`, so it never rests on the border color), **Untrained** (a teaser recruit) and
**✝ Dead**. A dead hero's card drops the statuses and the action.

Status badges (ETH-057) show the status's glyph in its color, its name and the turns left in
mono, e.g. `» Hasted 12`. A harmful status has a dashed `--danger` outline, and its tooltip
says "(harmful)" in words, with the description and turns left.

**Floor tags (ETH-381).** While living members are on more than one floor, each of their cards
shows "Floor N" with a tooltip. A fallen member's card shows it while any living member is on
another floor than where they lie, so someone left behind doesn't keep tags on the whole party.
The tag sits at the right of the role and class line; a compact card gives it a row of its own.
The tag for the floor the map shows also has a `◉` glyph and a border, and reads "Floor N, on the
map" to screen readers. The selected card has an accent border.

#### Right panel: party view and hero details (ETH-395)

With no hero selected the panel, titled **Tactics**, is the **party view**: the loadout bar, the
party's stance and formation, one line per hero ("Mira / Lorekeeper · Warden · Back line ·
Casters ›") that opens their details, and **Reset to class defaults** (§5.1).

With a hero selected it is titled **Adventurer**: **‹ Back to party**, name and level, race, class
and role (race and class are `Explain` links), the Untrained note, the possessed banner, HP, MP,
statuses, the current action, **Possess / Release** (`aria-pressed`, key `P`), and three tabs:

- **Stats:** XP, attributes, combat stats and abilities.
- **Gear (n/9) · Pack (m):** every slot, worn gear with its orders, the pack, gives and stash.
- **Tactics:** this hero's role, range, focus, habits, build bar and "now" line.

An unidentified bargain looks like its ordinary base item (ETH-463). Once identified,
the gear tooltip and Codex explain what the wearer gains and gives up, and what remains
after cleansing. Only a currently cursed item carries the curse label. The log describes
cleansing without naming a hidden bargain in the pack. The lock tooltip explains how
**Keep for the run** protects a bargain. When all known targets are protected, the
disabled **Use** button tells the player to untick it first.

A fallen hero's details offer the gives from what they carried, and their tactics. If the followed
hero dies, selection clears after two seconds as before, which returns to the party view.

Attributes (ETH-033) are four mono chips, abbreviation muted and value in text color. Each
chip's tooltip gives the name and value, the description, where the value comes from ("From:
Vanguard 11, Human +1."), what it adds to each stat ("Adds: Max HP +6, Damage +1, Carry +24.")
and, muted, the per-point rule.

Level (ETH-034): "Lv 6" in muted mono; its tooltip gives total XP, the XP for the next level,
where XP comes from and the class's level-up rolls ("BRN 0–2 · WIT 1 (25%)"). The XP bar
(`--xp`) shows progress within the current level ("26 / 30"); levels have no cap (ETH-110). A
level-up is a log highlight.

As built (ETH-066): the possessed banner is `◉ Possessed · your move` (in `--on-accent` on
`--accent`) while the run waits for a command, and the action line reads "Waiting for your
command · player"; the player's commands show as "Your command: attack north · player". While
possessed, the pack's worn gear has Take off buttons, wearable items Equip and usable ones Use,
each with a tooltip saying it spends the turn. The top bar shows a primary button
`◉ Mira · your move` left of the speed control while someone is possessed; it releases them.

#### Menu windows (ETH-395)

**≡ Menu** in the top bar (run screen; icon only at narrow widths) is a `menu` of Town, Codex,
Graveyard, Stats and Options, each with a line saying what it is. Arrows, Home and End move
through it; Escape closes it. The tooltips of the Menu and auto-pause buttons close while their
menus are open (ETH-402). Each entry opens a large window (up to 1200×880) over the run: a
`dialog` with a title, a **✕ Close** button that takes focus, and a scrolling body. Everything
behind it is `inert`, Escape or the backdrop closes it, and focus returns to the Menu button.
Opening one changes nothing in the run, which keeps its speed. While a window is open only pause,
speed and help keys reach the run. The run summary and keyboard help sit above windows, and a
change of screen closes them.

#### Start over (ETH-399)

The Save section of Options (a camp tab, and a Menu window during a run) ends with **Start over**,
in `--danger`. It opens a small `alertdialog` over everything (kit `ConfirmDialog`), with the rest of
the screen `inert`. It says that the save is deleted (town, currencies, roster, records, saved
loadouts and builds) and can't be undone, that a run in progress ends without banking anything
(only while one is going), and that this machine's display and auto-pause settings are kept.

The buttons are **Cancel**, **Export a backup first** and **⚠ Delete save and start over**, the
last set apart by a double-width `--danger` border and heavier text as well as the warning sign.
Focus starts on Cancel. Escape cancels only this dialog; the backdrop does nothing; no key reaches
the run. Cancelling returns focus to **Start over**.

Confirming ends any run, writes a new profile and opens the Prepare screen on **Embark** as at
first launch, with the first-run tips showing again. If the new save can't be written, the dialog
stays, titled **The new game is not saved yet**: it shows the error, warns that the old save is
still on this machine, and offers **Try again** and **Continue without saving** (autosave keeps
trying). If the old save failed to load, the backup is the stored text as it is; if that can't be
read either, the backup button is disabled with the reason.

**Export as text** and **Export to file** in the same section follow that rule (ETH-402): after a
failed load they give the stored text as it is, with a line saying so, and are disabled with the
reason while it is being read, if it can't be read, and while the save is still loading.

#### A save that can't be loaded (ETH-309)

A failed load opens an `alertdialog` over the camp at once: why it failed, in one plain sentence
(in `--danger`, with `⚠`), that the old save is untouched, and that nothing is saved. The technical
message is below in small `--text-muted` text, as a detail for bug reports. Its buttons are **Load what can
be read** (only when part of the save is readable), **Import a backup**, **Start over** (the dialog
above) and **Export the stored save**. Focus starts on the first, which changes nothing, and Escape
decides nothing. The window stays until a choice has gone ahead: nothing behind it can be used, by
mouse or keyboard. Loading asks again, listing in the player's words
each damaged part that would start fresh, and separately each part the save holds nothing for. While
the chosen profile is written the dialog stays, titled **Writing your save**. If the chosen profile can't be written, the dialog says so and offers
to try again.

In **Import a backup**, **Back** or Escape discards the result of a pending file read. Once the game starts
copying the old save, the dialog blocks navigation until the operation finishes. During a retry,
**Try again** and **Continue without saving** are disabled and the dialog says **Writing your save…**.
Escape dismisses this message. A late result from an earlier game cannot reopen it.

No copy can be kept of a save file that can't be read at all, or when making the copy fails. The
choice then changes nothing and asks **Replace the old save without a copy?**: focus starts on
**Keep the old save**, **Export the stored save** is offered when there is text to give, and **⚠
Replace it and lose the old file** is set apart as in Start over. Confirming tries the copy once
more and keeps it if it works. In the Save section the question is asked in place.

The second half of a double click never confirms (**Load and start these fresh**, **Delete save and
start over**, **Replace it and lose the old file**); the keyboard works as usual.

An import from the Save section ends any run without banking it, and says so beside the import
buttons while one is going. It then opens the camp afresh on **Options** at once, which says
**Writing the imported save…** with the import buttons disabled, and then **Save imported.**, or
that it was imported but isn't saved yet, and why. Leaving the section drops that outcome.

### 3.3 Log

Monospace, newest at the bottom, prefix icon and color by category. Entity and item names in a
line are `Explain` links, and a party member's name is in their slot's color (§2.8). An AI
decision line gives the reason and ends with where it came from in parentheses: `(baseline)`,
`(tactic)` or `(player)`. Rule numbers are never shown, on lines, cards or tooltips (ETH-396).

**Routine reasoning (ETH-396).** All leaves out the lines that only explain a choice; the AI filter
shows every AI line. Routine: a decision made by the built-in rules or a tactic, resting after
fleeing repeatedly on the same floor (ETH-373), no longer dodging harmless smoke, walking through a patch after waiting it
out, and holding back gear. Everything else stays in All: stuck, the player's own orders and their
drops and redirects, a possessed adventurer's commands, possession, tactic changes, retreat, boss
rallies and the floor time budget running out. The All and AI buttons' tooltips say so, and when
All is empty only because lines are held back, its empty text points to the AI filter. A new `ai`
log entry must say whether it is `routine` or it fails to compile.

When fleeing both visible and remembered threats, the action detail names the visible foes first and labels the others as last seen nearby (ETH-436).
Flee help and the futile-flight log explain that an adventurer can keep fleeing other threats after giving up on a faster pursuer (ETH-425).
Flee, Fleeing and Hold position explain when an adventurer pinned under fire turns to fight after
two holds (ETH-444). The AI trace names the visible foes in the existing “no way to run” explanation.

Until M1 adds filters and links, the log (ETH-012) is plain text: a turn column, the category
prefix and a sentence. It leaves out moves and waits, which the map shows, and shows an AI
decision only when an adventurer's goal changes (a different rule or rule action from its
previous `ruleFired`), since the engine traces every decision. It follows new lines while
scrolled to the bottom and stays put when the player scrolls up.

A monster's spent-heal notice appears when the party saw the cast that left it without enough MP
for its heal. Status damage, shield absorption from that damage, and status expiry are logged for
party members and creatures in sight.

**Repeats (ETH-073).** While an adventurer keeps making exactly the same decision (same rule,
rule action and detail, e.g. waiting on the bottom floor) and no other line has been shown since,
the decision's line ends with a muted `×N` count. Its tooltip (also read out to screen readers)
gives the turn range: "Repeated 12 times, turns 40 to 51." Any other line, including another
adventurer's, or a different decision by the same adventurer ends the count. Folding happens
before filtering, so the category filters see the same lines; All folds as if the routine lines it
leaves out were not there (ETH-396).

**How far back (ETH-400).** All keeps the run's last 500 lines, counted after repeats fold,
however many moves, waits and routine decisions came between them; a count on such a line keeps
growing. The category filters cover the last 500 events of the run, moves and waits included, so
their counts can be lower than All's for the same line.

**Highlights (ETH-047).** The log header has an `All` / `★ Highlights` filter. A highlight line
shows a `★` before its sentence, and the sentence is an accent-colored button: clicking it
centers the map on where it happened (follow mode) and frames that tile with the focus marker
(§4.3) until the player selects an adventurer, changes the camera mode or presses Escape on the
map. Options has an **Auto-pause** list with one checkbox per highlight kind, all off by
default. When one fires, the run pauses, the map centers on it, the focus marker pulses on the
tile, and the log header says "Auto-paused: (kind)". Resuming the run clears the notice and the
marker.

Since ETH-120 the Highlights filter lists the run chronicle, so a moment from turn 5 is still
there at turn 5,000. Its lines are worded from the moment, in the past tense ("Mira reached
level 3 on floor 2."), with the turn on the left as usual. A moment with no one place (the
wipe's loss) keeps the `★` and the accent color but is plain text, not a button.

---

A compact row inside the leader’s party card shows each companion’s name, kind and HP bar. Leaderless companions appear under the last living member.

## 4. The map

### 4.1 Glyphs

| Thing | Glyph | Color |
|---|---|---|
| Adventurer | `@` | Party color by slot (§2.8): `#fff0a0`, `#5fa8ff`, `#e86fc0`, `#8edb5a` |
| Monster | letter by family (`g` goblin-kind, `r` rodent, `Z` undead…) | Hue by family; brighter means more dangerous |
| Wall | `#` | `#b9c2ce` |
| Floor | `.` | `#6f7a89` |
| Deep water | `≈`, drawn as two waves (§4.6) | `#2f6fb0` |
| Fire vent (burning floor, ETH-311) | `^` | `#e2602c` |
| Spore bed (ETH-325) | `•`, a solid disc, larger than the floor’s dot | `#a27fc4` |
| Trap (ETH-046; shown once found, marked or sprung) | `«` armed (bold), `-` spent | `#e8799a` armed, `#8a7d72` spent |
| Door | `+` closed, `'` open | `#c08a4a` |
| Stairs | `<` up, `>` down | `#ffffff`, bold |
| Collapsed stairs (a route fork’s rubble, ETH-297; walked over, does nothing) | `:` | `#a39a8c` |
| Root curtain (Elder Grove gate) | `±` sealed (bold), `;` open | `#8aa35a` |
| Willow curtain | `¶` | `#9fd18b` bold |
| Companion | Creature glyph with a corner badge showing its leader’s party slot, or `+` when leaderless. Tile inspection names the ally and its HP. | Creature color |
| Grove keeper | `¥` on each visible keeper. Tile inspection and targeting label them friendly. Legacy encounters use `°` when spent. | `#c8f0a0` bold; `#6f8a63` for a spent legacy encounter |
| Altar | `_` | Patron's color, or grey when unaligned |
| Grave | `†` | `#a886e0` |
| Fountain | `{` | `#4f8fd9`; `#5b6573` once it has run dry |
| Guarded cache | `&` | `#e0b84a` bold; `#6b5f3a` once its artifact is taken |
| Strongroom door (Treasure Vault gate) | `¤` sealed, `¦` open | `#aab7c4` bold sealed; `#7d8a99` open |
| Vault chest | `§` closed, `¬` once opened | `#ffd35c` bold; `#8a7a55` once opened |
| Bronze bell doors (Silent Bellfoundry gate) | `Ø` sealed, `ø` open | `#cd9b5a` bold sealed; `#9a7444` open |
| Silent bell | `¢`, `¡` once it has rung | `#e8c066` bold; `#8a7a55` spent |
| Casting mould | `×` | `#8d7b68` |
| Bell sentinel | `I` (dormant: `z`, as any sleeper) | `#cd9b5a` |
| Survey stake (Collapsed Survey gate) | `÷` sealed, `º` open | `#d9b46c` bold sealed; `#9a8560` open |
| Survey notes | `¿`, `_` once read | `#f0e2b6` bold; `#8a8166` once read |
| Rubble burrower | `w` | `#9c7a4f` |
| Challenge arch (Trial Hall gate) | `Þ` sealed, `þ` open | `#d8c07a` bold sealed; `#9c8b58` open |
| Challenge stone | `Ð`, `ð` once struck | `#e3d3a0` bold; `#8f8668` spent |
| Trial champion | `C` | `#e0b45c` |
| Champion’s second | `c` | `#c9a878` |
| Furnace shutter (Ember Glassworks gate) | `Æ` sealed, `æ` open | `#c96f4a` bold sealed; `#8f5a45` open |
| Ever-burning brazier | `Û`, `û` once stoked | `#ff9a3c` bold; `#8a6a55` spent |
| Pressure bulkhead (Cold Crucible gate) | `Ç` sealed, `ç` open | `#8fb8c9` bold sealed; `#6f8a96` open |
| Quench anvil | `Ï` ready, `ï` spent | `#b8d8e6` bold; `#6f8088` spent |
| Quench-bound guardian | its own letter, tinted | `#8fd3f0` |
| Captive’s cage (ETH-030) | `Ĥ`, `ĥ` once it stands empty | `#e89a5a` bold; `#85705f` spent |
| Leaning shrine (ETH-030) | `Ŧ`, `ŧ` once it has fallen silent | `#c58be0` bold; `#776b80` spent |
| Last letter (ETH-030) | `Ŀ`, `ŀ` once read | `#ece3c8` bold; `#8a8474` spent |
| Black well (ETH-105) | `Ŵ`, `ŵ` once drained dry | `#a774f0` bold; `#5e4c78` spent |
| Cracked mirror (ETH-105) | `Ğ`, `ğ` once blind and gray | `#9fd8ff` bold; `#5d7180` spent |
| Latching arch (ETH-105) | `Đ`, `đ` once latched shut | `#e07850` bold; `#755245` spent |
| Mourning censer (ETH-105) | `Ż`, `ż` once empty of ash | `#d46eb3` bold; `#6e4d63` spent |
| Gilded scales (ETH-105) | `Š`, `š` once still and dull | `#f2c14e` bold; `#7a693e` spent |
| Snuffed lantern (ETH-105) | `Ň`, `ň` once burnt down | `#ff9f43` bold; `#75573c` spent |
| Rusted handbell (ETH-105) | `Ř`, `ř` once cracked silent | `#e05a5a` bold; `#704444` spent |
| Corpse | `%` | `#c9887a` (visible tiles only; drawn over features, under items) |
| Ground zone | `~` | `#4ad295` (Codex icon; on the map, drawn as translucent tile washes + corner/dashed/diagonal strokes under overlays so glyphs stay readable) |
| Item | by category: `!` potion, `*` thrown flask or reagent, `?` scroll, `%` food, `)` melee weapon, `}` ranged weapon (sling, bow), `[` armor, `=` ring, `"` amulet, `$` gold (bold), `,` junk, `&` relic (bold) | Per item: Mending draught `#e3706b`, Quickstep tonic `#8fd16a`, Scroll of renewal `#d9c58a`, Scroll of identify `#9ec5e6`, Scroll of uncursing `#e8e0c5`, Trail biscuit `#c9a36b`, Field ration `#b9d68a`, Peppered jerky `#c47b4e`, Marrow pie `#b08a5a`, Bitterroot chew `#9fc7a8`, Saffron flatbread `#f0d77a`, Honey cake `#e8b24a`, Hunter’s feast `#d9863a`, Iron hatchet `#b8c4cf`, Quilted jerkin `#9c8f7a`, Skinning knife `#c9d1d9`, Oak cudgel `#a07850`, Ashwood staff `#d8c9a3`, Arming sword `#e6edf3` (bold), Longsword `#f1e9c8` (bold), Flanged mace `#9aa7b3` (bold), Riveted mail `#b8c4cf` (bold), Forged breastplate `#9fb4c7` (bold), Round shield `#c08a52`, Iron cap `#8f9ba6`, Grip gloves `#a8865e`, Soft boots `#7d6a55`, Copper band `#c87f4a`, Garnet signet `#c2414b`, Owl-eye ring `#d9a441`, Knotwork pendant `#b08d57`, Hearthstone amulet `#e08a5a` (bold), Sling `#c9b48a`, Shortbow `#d3b27a` (bold), Stitched sling `#d9c79c`, Recurve shortbow `#e0c48c` (bold), Trail dirk `#d3dbe3`, Ironshod staff `#cfc3a3` (bold), Bearded axe `#c4ced8` (bold), Banded shield `#b98f5c` (bold), Thunderpod `#c9a0ff`, Hobbling tar `#6b5a8a`, Ridge boots `#8a7660`, Scribe’s coat `#a79a82`, Brow helm `#9ca8b3` (bold), Runed stave `#7fd1ff` (bold), Sigil buckler `#7fd1ff` (bold), Wardstone band `#6fb7e8` (bold), Steambound staff `#78d4c8` (bold), Mistweave coat `#78b8c8`, Sea-glass pendant `#6fd1c2` (bold), Calling salt `#e6d8a8`, Kilnforged maul `#c48356` (bold), Brine sabre `#b4d6e4` (bold), Heartwood axe `#9c8b68` (bold), Reed stiletto `#9fc59e` (bold), Salt-runed staff `#d9e3e8` (bold), Yew warbow `#c8a567` (bold), Braided sling `#c9be9e` (bold), Saltplate coat `#cfd9df` (bold), Ironbole plate `#9c8f78` (bold), Sporeweave jerkin `#a8ba8e` (bold), Catacomb kite `#b5b8bf` (bold), Brineglass band `#78c4c9` (bold), Root talisman `#8fa868` (bold), Catacomb sallet `#c2bba6` (bold), Brinehide gloves `#9fbcc0` (bold), Rootsole boots `#a09072` (bold), Oathblade greatsword `#e6dcc0` (bold), Fathom cleaver `#6ea2b8` (bold), Citadel warhammer `#d0d5dd` (bold), Umbral dirk `#8e7fb5` (bold), Abyssal crozier `#9ec4d9` (bold), Tidebone bow `#d8e3e8` (bold), Vowplate hauberk `#dad2b8` (bold), Fathom scale `#5897b0` (bold), Dusk mantle `#7b6f9e` (bold), Oath tower shield `#d0cbb8` (bold), Seal signet `#e0d6b0` (bold), Court medallion `#ece3c8` (bold), Oathwatch helm `#d6cfa9` (bold), Fathom gauntlets `#6f94b8` (bold), Dusk treads `#8a7fae` (bold), gold `#f2c14e`, Bent nail `#8a8f96`, Ember Reliquary `#ffb347`, Wardlamp `#ffe08a`, Waystone `#9fd8cf`, Guild anvil `#8d99a6`, Star-iron `#9fb4d9`, Chained folio `#c4a7e7`, Sealed index `#d9b08c`, Surveyor’s case `#d8c79a` (bold). Items are drawn over features and under actors; remembered items are dimmed like terrain |

The glyph and color for each content entry live on its definition, so the Codex shows exactly
what the map shows.

### 4.2 Visibility

- **In view:** full color.
- **Remembered:** the same glyph at about 40% brightness and desaturated. Monsters are not
  remembered.
- **Mapped** (ETH-307, the Collapsed Survey's notes): ground the party has a map of but has not seen.
  Dimmer than remembered (65% of the way from `--bg-app` to the remembered color), with a light
  pattern, a dot in two opposite quarters of the cell, so it doesn't rely on color. Only floors, water,
  the walls beside them, doors, stairs and gates show; solid rock stays unknown. The tooltip says "From the survey notes, not seen yet".
- **Unknown:** `--bg-app`.

### 4.3 Overlays

- **Selected adventurer:** a thin accent ring around the cell, and a dotted line to their
  current goal tile.
- **Possessed adventurer:** a solid accent cell frame instead of the ring.
- **Party members** carry a small slot number at the cell's corner so they can be told apart
  without color.
- **Hover:** cell outline and a tooltip listing what is on the tile.
- **Ordered staircase (ETH-418):** a `--good` check mark with a dark outline in the cell's top right corner, and "Your
  order: the party will take these stairs" in its tooltip.
- **Map focus:** four thick accent corner brackets framing a tile the player asked to see (a
  clicked highlight) or that the run auto-paused on. The bracket shape is used by nothing else,
  so it reads without its color. While auto-paused the brackets pulse in from one cell out to
  just around the tile (1.2s period); under `prefers-reduced-motion` they stay still, one cell
  out.
- **Hit flash:** the cell flashes `--danger` for 120ms. Off under reduced motion; the log line
  carries the information either way.

### 4.4 Camera

Two modes, toggled at the map's corner: **follow** one adventurer at a fixed cell size, or
**fit** the whole floor to the map area. The canvas is scaled for the display's pixel ratio so
glyphs stay sharp.

**The map's bottom edge (ETH-402).** The foes and zones strip sits at the left and the map's
buttons at the right. While someone is possessed, the possessed action strip stacks above the
buttons, in the width the foes strip leaves (centred there on wide layouts, filling it on narrow
ones), and wraps to more lines as needed. It lies over neither. In a map too narrow
for the foes strip and the buttons side by side, the foes strip moves up above the others. The
Legend button's tooltip stays closed while the legend is open.

**The prompt strip (ETH-418, ETH-226).** In the same column, above the possessed strip, each open
decision prompt is a panel: its title in full-strength, heavier text, one bordered button for each of
the two choices (long names wrap inside it), the one the tactics
would take tagged "(tactics)", a line saying what they would choose and why, and, while the run is
paused for it, "Paused. Goes on in N s." or "Paused until you decide." The countdown is words only;
nothing moves. The answered choice is pressed, filled with the accent and carries a check mark, and shows as soon as it is
given, paused or not. A prompt is announced once through a polite live region, never the countdown.
When space is tight, the stack scrolls within the map. Tabbing to a choice brings it into view
even with the log expanded. Hovering or focusing a route choice shows the sign for that
staircase, including scouted details and any contract warning, even when following someone on another floor.
On a fork floor with no prompt asking (route fixed on Prepare, the lead possessed, or forks left to
tactics), the strip keeps "Route at the fork" and one quiet (ghost) button for each staircase ("The Chandlery ·
Laden Way", the whole sign as its tooltip).

**Who is followed (ETH-381).** The map shows the followed adventurer's floor, in both modes, and
the follow camera scrolls to them. The rules are in `src/ui/map/follow.ts`:

- A selected living adventurer is always followed (possessing selects).
- With nobody selected, the map stays with the adventurer it follows, but goes with the first
  living one to change floors off the shown floor (two in one snapshot: party order). A member on
  another floor changing floors doesn't switch it. A possessed adventurer is never left.
- When the followed adventurer dies, the map holds on that floor for 2 seconds of unpaused time,
  then clears the selection and follows the possessed member if one lives, else the first living
  one. Selecting someone during the
  hold takes effect at once; pausing freezes it.
- Selecting a fallen adventurer shows where they fell until the player picks someone else or
  clears the selection.
- With the whole party dead the map stays put. A new run starts with nobody selected.

**The follow chip** sits beside the run status at the map's top-left (wrapping under it when
narrow): "Following 2 Mira · Floor 4", or "Showing 2 Mira · Floor 4" in Whole floor. It is a
button that selects and follows the next living adventurer and returns to Follow; its tooltip
names who that is, says whether the current one was selected or picked automatically, and gives
the key. In the hold it reads "2 Mira fell · Floor 4 · moving on", and on a fallen member being
looked at "2 Mira fell here · Floor 4", with a dashed border. It is hidden while targeting and
after a sim error, and announces nothing by itself. With nobody selected, the next and previous
adventurer keys also count from the followed one.

### 4.5 As built (ETH-013)

- **Cells:** 0.6 as wide as they are high (JetBrains Mono's advance width), with the glyph at
  90% of the cell height, centered. Follow mode uses 20 CSS px rows (12 px wide); fit mode uses
  the largest whole size that shows the floor. Sizes are whole device pixels at any pixel ratio.
- **Follow** scrolls only when the adventurer comes within a quarter of the view from an edge,
  so the map doesn't shift on every step, and never past the floor's edges. Who it follows is in
  §4.4 (ETH-381). There is no scroll animation, so there is nothing to turn off under reduced
  motion.
- **Remembered** glyphs keep 30% of their saturation and are drawn 40% of the way from
  `--bg-app` to that color. The tooltip says "Remembered, not in view" or "In view", so fog never
  rests on brightness alone.
- **Glyph table:** terrain and features take their glyph and color from their content
  definitions (ETH-015, `findGlyph`); a test checks them against the §4.1 table. Party members
  use their slot color (§2.8). Monsters without a family glyph yet use the first letter of their name in
  `#e3706b`; anything unknown is a `?`.
- **Party badges:** the slot number in bold at the cell's bottom-right, outlined in the
  background color, in cells at least 14 device px high.
- **Overlays:** the selection ring is a 1-device-px `--accent` square inside the cell, with a
  dotted `--accent` line (`2·line` dash, `3·line` gap) from the selected adventurer's center to
  their `intent.goal` tile when moving or targeting on the shown floor; the possession frame
  (ETH-019) replaces the ring with a solid `2·line` `--accent` square inset inside the cell (no
  goal line while possessed); the hover outline is 1-device-px `--text`, dashed and inset when
  it shares a selected or possessed cell; and a hit flash (ETH-019) tints the cell with a 45%
  `--danger` wash for 120ms (`HIT_FLASH_MS`), skipped under `prefers-reduced-motion`.
- **Tooltip:** what is on the tile (adventurers as "Mira (party 1)", then the feature, then the
  terrain), then a muted fog line; unknown tiles say "Unexplored". It is styled like the kit
  `Tooltip` and placed beside the tile.
- **Input:** clicking an adventurer selects it. The map is focusable: arrow keys move an inspect
  cursor (starting on the followed adventurer) that shows the same outline and tooltip, Enter
  selects the adventurer under it and Escape clears it.
- **Controls:** "Follow" and "Whole floor" toggle buttons (`aria-pressed`) at the bottom-right;
  the choice is remembered on the machine.

### 4.6 Rank marks, the glyph pool and deep water (ETH-254)

Approved by Nate, 2026-12-14 (M5.5 design page, Decision 5).

- **Boss:** the letter is bold and `#ff626e` (a reserved crimson no monster family uses), and
  four corner brackets are drawn inside the cell in the same color. The brackets are the
  non-color cue, so a boss is told apart without hue. A boss may share its family's letter.
- **Elite:** the letter keeps its own color (a templated elite keeps its tint) and gets a short
  underline, about 60% of the cell width, along the bottom edge in that color.
- **Precedence:** a boss never also shows the underline. An elite is a non-boss with an elite
  tier of 1 or more; the Omen-only templates do not count (the sim's `isElite`).
- **Sleepers** keep their marks and are drawn as `z`: a sleeping boss is a crimson bold `z` in
  brackets, a sleeping elite an underlined `z`.
- **Scope:** marks are drawn only for actors in view (the snapshot lists no others, so there is
  no mark on fog or memory), inside the cell, as filled bars about 1/12 of the cell height thick
  (at least one device pixel), so they scale with zoom and stay crisp. They sit in the glyph
  atlas under the selection, possession, hover, focus, hit-flash and targeting overlays, which
  draw on top as before. The snapshot's `rank` (`boss` or `elite`) is a read-only projection: it
  changes no sim decision, targeting or save.
- **Tooltip and Codex:** the tile tooltip lists "Boss: ..." or "Elite: ..." and "Asleep (drawn
  as z)"; the monster, elite-trait and sleeping entries in the Codex describe the marks.
- **Glyph pool:** the map font is JetBrains Mono Latin, Latin Extended and **Greek**, at 400 and
  700, all bundled; no emoji, no Cyrillic yet. Both Greek weights are loaded (with Greek text, so
  the browser fetches them) before the atlas is drawn again. Reserved Greek letters: `Σ`
  Grave-sexton, `ι` Needlefin school, `Ψ` Harpooner, `ρ` Trench-gulper, `Φ` Dread-psalmist, `Π`
  Oathshield, `Δ` Oathblade, `Λ` Vow-keeper, `μ` Pollen-mites. They are for those monsters only.
  Taken so far: `Σ` by the Grave-sexton (ETH-140) and `μ` by the Pollen-mites (ETH-251).
  ETH-314 uses three unreserved Greek letters for the Floodborn: `ζ` Silt lamprey, `Γ` Reedwhip,
  `Θ` Deepmaw (all in both bundled weights; `GREEK_PROBE` loads them). ETH-315 uses six more for
  the Deepkin wanderers: `χ` Rust-tusk, `β` Vault-shell, `κ` Cinder-gnats, `ω` Wickhound, `Ξ`
  Unraveller, `σ` Plinth-colossus (the Deepkin family's own icon is also `σ`).
  ETH-414 uses five for the Wickfolk: `γ` Taper (the family's icon too), `θ` Tallowman, `λ` Snuffer,
  `δ` Dipper and `ψ` The Last Chandler (lowercase psi, unlike the Harpooner's capital `Ψ`).
  ETH-415 uses five for the Larderkin: `ξ` Hookhand (the family's icon too; lowercase xi, unlike the
  Unraveller's capital `Ξ`), `η` Curing hound, `φ` Brinewife, `π` Hanging side (lowercase pi, unlike the
  Sworn's capital `Π` glyphs) and `ε` The Provisioner.
  ETH-416 uses five for the Duskwings: `ν` Ashwing cloud (the family's icon too; lowercase nu), `α`
  Silkbinder, and three from the Latin subset, `ñ` Husk nurse, `£` Orchard drover and `Å` The Orchard
  Queen (all in both bundled weights; `GREEK_PROBE` loads the two Greek ones).
  ETH-137 uses `τ` (a lowercase tau, in both weights) for the Sump Matron, so her glyph differs in shape from
  the Tarn spitter `T` in her own guard; the boss mark still applies on top.
  ETH-138 uses `Ω` (a capital omega, both weights) for the Elder Brightcap, so it differs in shape from the
  Lantern cap `F` that can stand on the same floor.
  Lowercase `z` is for sleep only: no monster, terrain, feature or item may use it. `≈` is for
  deep water only. A test checks all of this and that each reserved letter is in both Greek
  font files.
- **Deep water:** `terrain.deep_water` is `≈` in `#2f6fb0`. Drawn as two strokes (round caps, about
  1/9 of the cell height) instead of text, because `≈` is not in the bundled subsets and a system
  fallback differs by machine. `WavesIcon` is the matching inline SVG for panels and the Codex,
  with the same geometry (`src/ui/map/waves.ts`); the Codex glyph uses the icon too, never typed
  text. Rules (ETH-249): walkable, sight and shots cross it, a step into it costs double energy
  (200 against 100) for anything without the `swimmer` tag, and goal maps charge it 3 (1 for a
  swimmer) so routes prefer dry ground. No drowning, no item loss. Tooltip and Codex text live on
  `terrain.deep_water`; the log says "wades into deep water" once per run. Doors, stairs,
  fountains and caches never lie in it (an invariant checks); items may be left there and picked up.
- **Visual checks** (72, 100 and 112 columns, grayscale, common color-vision deficiencies) are
  listed on the item's PR.

---

## 5. Panels and windows

§5.1 is the right panel (§3.2). §5.2–5.5 are the Menu's windows during a run; the Prepare screen
shows Town, Stats, Graveyard and Options as its own camp tabs (§6.1).

### 5.1 Tactics panel

Under fire and Rush the caster help distinguish damaging patches from smoke and explain when a recovering patch counts. The decision detail names the caster and identifies patch range (ETH-336).

Design decided 2026-11-25 (`CLAUDE.md` §5.2); it replaces the earlier rules-editor mock-up.
The exact look is settled in the tactics panel item (ETH-196).

```
Loadout [ Careful delve ▾ ]  [Save as…]
╭ Party ─────────────────────────────────────────────────────────╮
│ Stance     [ Steady ▾ ]          Formation [ Spread out     ▾ ] │
╰────────────────────────────────────────────────────────────────╯
╭ Mira · Lorekeeper ─────────────────────────────────────────────╮
│ Role [ Healer ▾ ]   Range [ Back line ▾ ]   Focus [ Casters ▾ ] │
│ Habits  [ Quick to quaff × ]  [ + habit ]  🔒            1 / 2  │
│ now: mending Bram (30% HP) · Healer                              │
╰────────────────────────────────────────────────────────────────╯
╭ Bram · Vanguard ───────────────────────────────────────────────╮
│ Role [ Tank ▾ ]   Range [ Front line ▾ ]  Focus [ Protect allies ▾ ] │
│ …                                                                │
╰────────────────────────────────────────────────────────────────╯
[ Reset to class defaults ]
```

- Each picker lists the axis's options with a one-line description; locked options are greyed,
  with a padlock and the Library node that unlocks them.
  The Casters description includes foes that hatch reinforcements.
- Both Prepare panels show the playable formation. A locked saved pick falls back to Spread out.
  The loadout warning names Skirmish Treatise for Stick together and Rally Drills for Rally on bosses.
  The Library shows Rally Drills as a Tier II child of Skirmish Treatise.
- Run summaries and history use the depth awards from the run, including pre-playtest saves.
- Changes apply at once, mid-run included, on each adventurer's next decision.
- Each option's tooltip says what it does, which ability tags it uses, and its hit count this
  run. An adventurer with nothing of a tag shows the fallback ("no control abilities").
- The "now" line repeats the party card's intent and names the option behind it.

As built (ETH-196, `src/ui/tactics/`): since ETH-395 the party's pickers are in the right panel's party view and each adventurer's are on the Tactics tab of their details. A "Party" block holds the Stance and Formation pickers, and each adventurer's block has Role, Range and Focus pickers, the habit chips with "used / total" and an "Add a habit" picker, and the "now:" line. Each picker is a native `select` with the picked option's description under it (focusable, opening the option tooltip). A locked option stays in the list, disabled, with a "🔒 Name (locked: <node>)" label (the same padlock and "(locked)" screen-reader text as locked buildings); a habit that clashes with a picked one reads "Name (can't be taken with X)". Habit slots past the run's own show "🔒 N more slots (locked) come from upgrades in Town". The option tooltip lists what it does, the ability tags its rows ask for, "decided N times" this run (stances, roles and habits; range, focus and formation say they shape every decision) and the fallback with no such ability. "Reset to class defaults" puts each living adventurer's role, range, focus and habits back to their class build and leaves stance and formation alone. Party cards show the role and the intent as "mending Bram (30% HP) · Healer". The Prepare screen's Tactics panel (Loadout & tactics column) uses the same pickers per slot that names a class; a random recruit plays the class default.

As built (ETH-164, `PartyLoadoutBar.tsx`, `BuildBar.tsx`): both the party view and the Prepare screen's Tactics panel carry a **Loadout** bar at the top (`Starter loadouts` — Careful, Bold, Greedy — and `Saved loadouts`) and a per-adventurer / per-slot **Build** bar above each pick group. Applying, saving (`Save as…` / `Save build…`), renaming (`Rename`) and deleting (`Delete`) happen inline without browser dialogs, with tooltips on every control. Saving a party loadout links any slot currently matching an applied/saved adventurer build by reference (`ref`) and embeds all other slots (`inline`); deleting a linked build converts its `ref` slots into inline copies automatically. When applying skips locked, exclusive or over-limit options, a `⚠ Skipped:` notice in `--warn` names every skipped option and why. Starter loadouts are always-known **Loadouts** entries in the Codex (`src/ui/codex/renderers/loadout.tsx`).

### 5.2 Town

```
[Guild Hall] [Library] [Smithy] [Temple 🔒] …             ♛ 12.4k  ☠ 3.1k

 Tier I
   ( ✓ Second Berth ) ─┬─► ( Contract Board )
                       └─► ( Marsh Envoy )

                       ┌─► ( Field Rations ) ──► ( Extraction Drills )
   ( Hardy Recruits ) ─┼─► ( Field Instructors )
                       └─► ( Training Grounds )
 ┆ Tier II — locked: … ┆
```

- One tab per building; locked buildings show their unlock milestone.
- Nodes are rounded chips inside tier bands, joined by prerequisite arrows.
- Node states:

| State | Border | Icon | Fill |
|---|---|---|---|
| Owned | solid `--good` | check | raised |
| Available | solid `--accent` | dot | raised |
| Too expensive | solid `--border` | dot; cost shown in `--danger` | raised |
| Locked | dashed `--border` | padlock | panel |

*(Class talent trees also have an excluded state — solid `--border`, struck-through name — for unchosen **Choose one** siblings.)*

- Hovering a node shows cost, effect, and prerequisites.

As built (ETH-063, redesigned into Tier Bands in ETH-384 Option 3, `src/ui/town/`): the Town window (and camp tab)
shows banked Renown, Trophies and (once earned) Chart Fragments at the top right and one kit `Tabs`
entry per building, with an affordable-count badge pill on open building tabs. Each building tree
header shows its tree kind (`Foundation` / `Tactic`), `{owned}/{total} bought`, an affordable pill
when > 0, and **Reset tree**.

The details of a node with a rank left to buy have a **Pin as goal** toggle (ETH-227,
`aria-pressed`, reading "Pinned as goal" when on; it works during a run too), and the pinned
node's card says "⚑ Goal".

Nodes are grouped into their actual **Building Tiers** (`Tier I`, `Tier II`, `Tier III`…) rather
than numbered matrix rows. Locked bands show a dashed border and a focusable `🔒 Tier II — locked:
<goal>` header with tooltip details. Inside each band, **Direct upgrades** (no prerequisites and no
dependents) sit in a clean responsive grid, and **Upgrade paths** flow **left to right** in
`HorizontalChainGraph` (each tree stacked on its own horizontal track with depth columns; a parent
sits centred beside the rows its children take and smooth cubic Bézier arrows fan out from it, so
connectors never cross, and hover/selection path highlighting where upstream + downstream
dependencies stay bright while unrelated nodes/edges dim). Every node card shows its full name, any
cross-band prerequisite (`↑ Name` or `✓ Name`), a 1-line effect summary (`shortNodeEffect`), status
icon (`✓` owned, `●` available, `🔒` locked), cost (unaffordable parts in `--danger`), and either
`rank/max` (ranked nodes) or a one-time category badge (`Unlock` / `Opt-in` / `Perk`) with `0/1` /
`1/1`. Clicking a node selects it (doubled accent border) and shows its details and **Buy for …**
in a sticky right-hand inspector on wide screens (below on narrow widths).

Class talent trees use `TalentTreeView` (`src/ui/prepare/components/TalentTreeView.tsx` +
`talentTreeLayout.ts`): five `Tier I`–`Tier V · Capstone` bands with row-point gates, dashed
**Choose one** containers for mutually exclusive Row 3 pairs (`◉` / `○` / `⊘` marks, no redundant
`"or"` pill), sub-row ordering and orthogonal obstacle-aware SVG edge routing (zero interior card
crossings), and upstream/downstream/rival path highlighting.

Locked buildings (ETH-074): the tab reads "Smithy 🔒" (screen-reader text "(locked)") and its
tooltip ends "Locked: Reach floor 3.". The tab stays selectable; its panel is a dashed
`--border-strong` card: "🔒 Smithy is locked", the description, "Unlocks when you: **Reach
floor 3**" and the progress ("Deepest so far: floor 2"). An opened building's tab tooltip adds
"Opened after run N". The run summary gains an **Unlocked** section ("🔓 Smithy opens in town:
you reached floor 3.") when the run opened something.

The Guild Hall's **Trophy Room** (ETH-108) shows three **Places of Honour** above the owned
plaques, with the collection count beside the title. Each place is a labelled selector with an empty-hook option and the displayed trophy's
bonus. During an expedition the selectors are disabled. A plaque shows the collectible,
defeated foe, lifetime count, passive and inscription. Open **First kill on floor N** for the
party, expedition outcome and survivors. Older kills without a story use a weathered plaque.
The room shows an empty collection message until the first trophy is earned.

### 5.3 Codex

A two-pane view: category list and search on the left, entry on the right. An entry shows the
glyph at large size in its map color, the description, a stat table, and where it has been
seen. Undiscovered entries appear as `???` with a hint.

**As built (ETH-065, ETH-091, ETH-092, ETH-395).** The Codex is a Menu window (the Prepare top
bar has its own **Codex** button); its header shows overall discovery progress (`known / total
discovered`). The left pane holds the search box, section toggle buttons (`All`, then
one per kind, `aria-pressed`), and a section per kind with a `known / total` count and selectable
entry rows (`aria-current="true"` on the active row; `ArrowUp`, `ArrowDown`, `Home` and `End`
step through rows across sections). The right pane (`Codex entry`) is a field-journal entry page:
a large `44×44` glyph box in the entry's map color, the entry title, kind/group and discovery
marks (`Seen · Slain · Used`), the lore description, an encounter record (`Slain`,
`Adventurers lost` and `Knowledge` tier progress for combat entries), and the stat table. At
tablet width (`NARROW_QUERY`, under 1000px) the view collapses to one pane at a time: selecting an
entry opens its page with a **← Back to list** button that returns to the list and restores focus
to that entry. Undiscovered entries show their map glyph, `???` and their riddle-like `def.hint`
in the list, on their entry page and in `Explain` tooltips (without their full description or
stats). A monster that has only been seen (`0` kills) counts as discovered so its name appears in
the list and page heading, while its page still shows its riddle hint and no stat fields until the
first kill. Monster entries then reveal more as the player slays more of them (`profile.codex.kills`
plus current-run kills): basic stats (`Role`, `HP`, `Damage`, `Speed`, `Found on`) at 1 kill, full
stats and behavior at 10 kills, and full lore (`def.description`) plus `Drops` at 50 kills. Search
matches only discovered entries. `Explain` links are underlined with a dotted `--text-faint` line,
the same as the kit tooltip trigger.

**Route types and alternate strata (ETH-413, ETH-298).** **Route types** is a Codex category of its own
(`renderers/routeType.tsx`) for the five kinds of branch at a fork. An entry shows two key fields, **Risk** and
**Reward**, written from the same numbers the generator reads. An entry is found when a fork's sign names it, and
the category stays hidden until some dungeon has a fork or the type is already found. In **Strata**, a stratum that
is one side of a fork shows an **Other way** field naming its alternate (or its usual stratum) once the party
has entered both, with a hint that the party takes one and the stairs to the other collapse. A stance's entry
gains a **Forks** field with the route types it takes first.

### 5.4 Graveyard

A list of gravestone cards: name (the title, if they earned one), class and race, level, floor
and cause of death, the epitaph in italics, and the best item they wore (ETH-068; "Best item not
recorded" for a death from before it was kept). The heirloom left behind comes with ETH-069.

### 5.5 Stats

As built (ETH-048, `src/ui/stats/`): **Lifetime** totals as a three-column grid of small cards
(runs, victories, retreats, wipes, deepest floor, turns; each value has a tooltip, outcome
labels carry their icon), then **Run history**, newest first. Each past run is one button row:
a 3px left border in the outcome's color plus its icon, "Run N · Outcome", floor and turns on
the right, the party (✝ after those who fell) and the banked Renown and Trophies. Clicking a row
reopens that run's summary (§6.2); closing it returns focus to the row. With more runs finished
than kept, a note says how many are kept.

---

## 6. Full-screen views and modals

### 6.1 Prepare

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ [Embark] [Builds 2 pts] [Town 3] [Stats] [Roster] [Graveyard] [Options]      │
├──────────────────────────────────────────────────────────────────────────────┤
│ PARTY                               │ WHERE & HOW HARD                       │
│ Stance: Steady · Formation: Stick…  │ ╭ Dungeon ───────────────────────────╮ │
│ ╭ 1 Vanguard · Human ▸ BRN… HP MP ╮ │ │ ◉ The Old Delve   Moderate ●○○○    │ │
│ │   ! 2 unspent talent points     │ │ │   Danger 1 at the top, 9 to 12…    │ │
│ ╰─────────────────────────────────╯ │ ╰────────────────────────────────────╯ │
│ ╭ 2 Random class · Random race  ▸ ╮ │ ╭ Contracts · 1 of 1 slot ───────────╮ │
│ ╰─────────────────────────────────╯ │ │ ☑ Recover the relic                │ │
│ ┆ + 🔒 2 more slots in Town       ┆ │ ╰────────────────────────────────────╯ │
├──────────────────────────────────────────────────────────────────────────────┤
│ 1 hero (Vanguard) · The Old Delve · Moderate · 1 contract  [Town] [Descend] │
└──────────────────────────────────────────────────────────────────────────────┘
```

As built (ETH-064, redesigned as the Expedition Hub in ETH-384, `src/ui/prepare/`): between runs,
the Prepare screen spans the full width of the main area with no narrow in-run sidebar or drawer.
The top bar keeps currencies on the left, shows **Expedition camp** in the centre (instead of
`"No run"` and the in-run speed controls), and offers direct **Codex** and **Keyboard shortcuts
(`?`)** buttons on the right.

A heading (**"Prepare your first descent"** on Run 1, **"Prepare the next run"** thereafter) and
a tailored one-line lead (with a clickable **Last run** recap pill after Run 1 that reopens the
run summary) sit above keyboard-accessible camp tabs (**Embark**, **Builds**, **Town**, **Stats**
once a run has finished, **Roster** once anyone has come back, **Graveyard** once someone has
fallen, **Options**) and a pinned **Launch
Bar** at the bottom that never scrolls out of sight:

- **Roster** (ETH-068, `src/ui/stats/RosterPanel.tsx`): "N of 50 adventurers · N of 46 kept", a
  **Sort by** picker (name, class, runs survived, peak level) and a grid of cards, two or three
  across where there is room: name, race and class, peak level, title, "In party slot N", a
  padlock line naming the unlock they wait for, their history, traits, **Keep** (a toggle) and
  **Dismiss**. Dismissing asks first, and isn't offered during a run. A save whose roster was over
  the limit gets a notice above the tabs naming who left, until it is closed.
- **Run summary:** under the party, **The roster** says who earned a title and who left a full
  roster.
- **Embark:** two balanced columns (**Party** and **Where & how hard**).
  - *Party:* shows an inline **Party stance** picker, the current formation and an **Edit builds**
    button, then one row per unlocked slot (ETH-397); locked slots collapse into one dashed
    summary row with an **Open Town** button.
    - *Closed row:* a real button (`aria-expanded`, `aria-controls`) holding the slot badge in its
      map hue from `PARTY_HUES`, class and race (or "Random class" and "Random race"), then the
      starting stat chips and, in words with a "!" and a `--warn` border, anything that needs
      attention ("2 unspent talent points").
    - *Open row:* once anyone is on the roster, an **Adventurer** picker comes first: **New
      recruit**, or someone by name with their race and class. One who is in another slot, or
      whose class or race isn't unlocked, stays listed but disabled with the reason in the option.
      A named slot shows the name on its row, its Class and Race pickers are disabled (as is the
      class picker on **Builds**), and its tactics and talents are the adventurer's own (ETH-068).
      Then Class, Race and optional Forge Stamp pickers, `Explain` links, the class
      blurb, kit, supplies, traits and talents, the current role and range, and **Tactics** and
      **Talents** jumps straight to that slot on **Builds**.
    - *What starts open:* a lone hero's row (so a first run shows its pickers), none with two or
      more. Rows the player opens or closes stay that way until Embark is left.
    - *Starting stats:* BRN, FIN, WIT, GRT, HP and MP as the run will start them, with race,
      gear, Town upgrades, talents, Omens and opt-ins. They come from a real run start
      (`previewParty` in `meta`, which calls `createRun` on a tiny room), never a second formula.
      A random class or race shows a range over everything it can roll ("12–14"), marked "any
      class" or "any race"; with both random the row says "Attributes rolled on descent". A random
      recruit's rolled talents depend on the run's seed, so they are not counted and the row says
      "before rolled talents".
  - Show the selected dungeon’s exact contract prices including Guild upgrades. Keep all significant digits in abbreviated quest payouts, such as 1.32k for 1,320 Renown. When two or more are selected, show a separate potential bonus with the required count, percentage and currency amounts before Omens. The summary and Run History show the earned bonus separately on victory. Only show a second relic price in the Codex after the dungeon unlocks.
  - *Contracts:* building and tier quests show an **Opens ...** pill badge (only for offered,
    visible quests). A slay contract names the foe's stratum beside its reward and keeps the
    exact floor hidden. Route notes describe preferences. The fork tooltip explains that the
    slay route takes priority and a direct stair order overrides both.
  - *Bounty board:* between **Contracts** and **Omens** in **Where & how hard**, three optional
    checkboxes show the chosen dungeon’s bounties, their goals and their rewards. The legend
    reads “Bounties · 0 of 1 taken” and updates with each pick. With one slot, choosing another
    bounty swaps it in. The Guild Hall’s **Second Posting** adds a second slot. Once both are
    full, uncheck a bounty to enable the remaining choice.
    Gold, mini-boss and elite notices appear after the corresponding discovery; their progress uses
    the existing bounty pills, and their descriptions never name an unrevealed floor or foe (ETH-462).
    An Omen can rule out a bounty even with a slot free. Its row stays visible with a lock,
    an unchecked, disabled box and the reason in words. For example, at Dry Wells II the
    two-fountain bounty says “Ruled out by Dry Wells at this rank.” It takes up no slot.
  - *Run 1 & late-game compactness:* **From the town** hides while no owned upgrade strengthens
    runs, and collapses to a toggleable summary row once more than 6 bonuses are active;
    **Supplies**, **Optional upgrades**, and **Omens** stay hidden until unlocked.
  - *Omens:* one line each (ETH-397): name, rank radios (Off, I, II, III) and the chosen rank's
    reward ("Reward +25%"). What the rank does is in the tooltips on the ranks and the reward.
    Once the panel is visible, locked Thriving Dark and Short Leash rows replace rank controls
    with “Locked: Win a run with Omens worth +30% or more.”
  - *Dungeon:* radio list where the chosen variant has a 2px accent border and a checked radio,
    and a locked one is dashed and faint with a padlock. Each row also shows a difficulty label
    (Moderate, Hard, Severe or Brutal) with a four-dot scale hidden from screen readers (the word
    carries the tier; the tooltip says "2 of 4"), one summary line (Danger at the top and bottom,
    the climb home) and a tooltip on the label; all of it comes from the dungeon's definition
    alone (ETH-295). While a dungeon waits on a first victory, one faint line under the list says
    "A deeper descent is still locked." with no name or numbers.
    For a dungeon with a fork, **Route at a fork** (`RoutePicker`, ETH-298) appears after the party reads
    its first sign in any run. It is one radio group: **Follow the stance** (the default; the party lead's
    stance picks the way), **The usual stratum** and **The other stratum**, then one **Favor the *route type***
    row for each route type already found, each with "Risk: ... Reward: ..." and "If it isn't offered, the stance
    decides." The route type's name is an `Explain` link to its Codex entry. While some types are still unknown
    a faint line says "Some kinds of route are still unknown." The legend's tooltip lists the priority:
    a slay contract outranks this choice and your direct order outranks both. If the saved preference names a route type the
    party hasn't discovered, the picker checks **Follow the stance** and keeps the undiscovered type hidden.
- **Builds:** dedicated wide workspace with a single shared slot switcher (**Party member builds**,
  showing each slot's map hue dot and unspent points) synced across **Loadout & tactics** and
  **Talents** (once Training Grounds is owned). On wide containers, the **Talents** detail card
  sits in a sticky side-by-side inspector beside the tree.
- **Town / Stats / Graveyard / Options:** full-width Town trees with a sticky side-by-side node
  inspector on wide containers (and a **New** badge after a fresh unlock or a count of affordable
  upgrades from shown buildings only — never leaking locked content), lifetime stats & run
  history, graveyard, and options/saves.
  Cartographer charts describe the hazard and the reward. For enemies whose numbers vary with
  Reach size and placement, describe what they do without promising a minimum count. Keep the
  appearance chance visible and the current run’s actual Reaches secret.
- **Sticky Launch Bar:** stays visible on every tab with a live expedition summary (party, dungeon
  & difficulty, contract count, Omen reward multiplier when active, packed supplies when > 0),
  clickable nudges to **Builds** or **Town** when action is ready (hidden on their target tab),
  and the primary **Descend** button (focused on mount without jump-scrolling). If a run can't
  start, an alert with a cross icon and a `--danger` border sits above the tabs.
- **Keys and speed (ETH-397):** Space and the speed keys 1 to 5 do nothing in camp, and Space
  presses the focused button as usual. Every run starts at 1×, running, however the last one was
  left: Descend, Start next run, Rematch and auto-restart alike.

### 6.2 Run summary

A centred modal: outcome heading (Victory, Retreat or Wipe, each with its own icon), one row
per adventurer with fate and cause of death, conducts kept, a currency table (base, multiplier,
total), heirlooms dropped, and an epitaph. Buttons: **Continue** (to the town and Prepare
screen) and **Review log**, plus an **Auto-restart** toggle (off by default, mirrored in
Options). While it is on, the modal shows a countdown to the next run and the countdown can be
cancelled.

As built (ETH-062, reordered in ETH-398, `ui/shell/RunSummary.tsx` and its `RunSummary*.tsx`
parts): a `role="dialog"` over a dimmed backdrop, with a 3px top border in the outcome's color and
the outcome icon (★ Victory, ⇡ Retreat, ✝ Wipe) next to the heading, so the outcome never rests on
color. The pinned header holds the cause, "Floor N reached · T turns" (the one place above the
fold that says either) and, for the run that just ended, the goal line (ETH-227): the goal picked
from what was banked before the run, measured with the total after it, saying "This run paid for
it: ready to buy in Town." when it did. A past run has none. The body scrolls, and at 1600×950 its first screen holds, in order:

1. **Unlocked** (ETH-074), in an accent-edged panel with a padlock per line; left out when the run
   opened nothing.
2. **Currencies:** the one place for the run's earnings, a table (Earned, Lost in the wipe, Banked) with
   formula tooltips on Renown and Trophies; the settlement lines (Omen multiplier, `"Gold
   converted: X gold → +Y Trophies"` or `"Gold lost: X gold"` with a conversion-rate tooltip
   (ETH-083, preserved in Run History v5), items, stash, salvage, supplies); and a muted line
   saying how the outcome treated the earnings (ETH-023).
3. **Moments** (ETH-120): the run's five most notable chronicle moments in turn order, each
   "Turn N" in faint tabular figures then its sentence; a past run shows the five its record kept.

Then the party with each member's fate, turns in cursed gear, the contracts, Lost Charts, Class
Mastery, "Met this run" (the Codex discoveries), and a fold labelled **Floor and combat details**
(**Floor details** for a past run, which keeps no combat figures), closed by default: the descent
track, the combat comparison and the per-floor Renown breakdown (ETH-085, omitted for older saved
runs whose totals predate the formula). A placeholder epitaph in italics ends the body. The footer
stays pinned: the Auto-restart checkbox with "Next run in N s" and Cancel while counting down, and
the buttons **Review log** (ghost; closes it, Escape too), **Rematch** (secondary, ETH-084;
replays the previous run's seed with your current upgrades and rules, with a tooltip
explaining that the layout repeats while outcomes may differ), **Start next run** (secondary; the
same choices again at once with a fresh seed) and **Continue** (primary, focused; to the Prepare
screen, ETH-064). With the modal closed, a banner at the bottom of the map says the run is over
and offers **Show summary**, **Rematch**, **Start next run** and **Continue**.
A past run reopened from Stats (ETH-048) uses the same modal titled "Run N · Outcome",
without the auto-restart toggle, and with one primary **Close** button.

### 6.3 While you were away

A centred modal: time away, runs completed, currency earned, notable events (deaths, new Codex
entries), and a line stating whether the result was simulated or estimated.

---

## 7. Accessibility

- All controls reachable by keyboard, with visible focus.
- Color is never the only signal (see the tables above for the second signal in each case).
- Tooltips open on focus as well as hover.
- Motion is disabled under `prefers-reduced-motion`.
- Map cell size and log font size are adjustable in Options.
