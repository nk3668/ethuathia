---
id: ETH-368
title: Give the Supplies card room in the Town panel
type: bug
status: done
priority: P3
milestone: M5.6
epic: town-meta
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-22
---

## Summary
In the 360 px Town side panel, the Supplies card squeezes its text into a narrow column beside the Buy button.

## Why
The Calling salt description wraps to more than ten short lines, and "In pantry: 0 / 10" breaks across two. `.row` in `src/ui/town/SuppliesList.module.css` puts the text and a button that can't shrink side by side at every width.

## Acceptance criteria
- [x] In the side panel at 1280, 1400 and 1920 px, and in the narrow layout, the description uses the card's full width and the pantry count stays on one line.
- [x] The Buy button stays visible with its price, and its tooltip and disabled reason still work.
- [x] Nothing in the card causes sideways scrolling.

## Notes
Laying the card out by its own width (a container query, as `MasteryList.module.css` does since ETH-366) or moving the button under the text would both work.

## Log
- 2026-12-22: Filed at Nate's request after Wave 6, as a candidate for Wave 7.
- 2026-12-22: Placed in M5.6 Wave 9 (Nate).
- 2026-12-22: Built: the Supplies section is a size container; at 40rem or narrower each card stacks, with the text at full width and the Buy button under it. The title row wraps and the pantry count never breaks. CSS only. Supplies test, typecheck and lint pass; the layout is not yet checked in a browser.
- 2026-12-22: Checked in the browser at 1280, 1400 and 1920 px and in the 900 px drawer: full-width text, one-line pantry count, no sideways scrolling, and working tooltips for the enabled and disabled button.
- 2026-12-22: Done in PR [#340](https://github.com/nk3668/ethuathia/pull/340) into `m56-wave-9`.
