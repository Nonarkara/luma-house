# STYLE.md: deliberate choices. Do not strip.

Owner: Non Arkaraprasertkul. Last checked: 2026-12-13.

Everything here was chosen on purpose. Agents and reviewers read this before any design review, never remove or "fix" what it lists, and ask the owner if a choice seems to cause a real problem (contrast, legibility, a broken layout). This file beats every generic rule, including Non-Slop's.

## Type
- Source Sans 3 for studio headings, commands and body text.
- JetBrains Mono for measurements, quantities and drawing annotations.
- Studio type roles are 22, 16 and 12 px.

## Colour
- Drafting Room, Solar Pop, Guava Club and Violet Hour each supply a paper, drawing surface, ink, rail and action colour in `src/design/themes.ts`.
- The pull-out guide uses red #d62b1f, blue #17458f and yellow #f6c31b on paper. These colours are scoped to the guide.

## Devices
- Square controls, hairline rules and numbered room references follow architectural drawing conventions.
- The designon mark sits on the page surface.

## Layout
- Put tools on the edges of the drawing and keep results beside their controls.
- Keep the numbered room key outside the geometry. It sits beside the drawing on wide screens and scrolls horizontally on phones.
- Keep the illustrated guide to one landscape sheet with a phone reflow.

## Voice
- Use short drawing and construction terms. Label the source and limits of estimates where they are used.

## Protected voice
<!-- Machine-readable: the scanner does not flag these. Historical lines, quotations,
     unusual metaphors, and the story of this project. One per line.
     A phrase under ## Allow is protected the same way.
     - phrase "exact sentence or fragment": why it stays
     - marker "distinctive fragment": why it marks this voice -->
<!-- - phrase "the water came up the soi at four": opening of the field note -->
<!-- - marker "Sanzo Wada": this page is about his colour book -->

## Allow
<!-- Machine-readable: the scanner reports these as ALLOWED. One per line: kind, target, reason.
     Rule ids: `node .non-slop/bin/non-slop.mjs rules`. Access rules can't be allowed away.
     A ## Signature section in AGENTS.md is read too, even while these lines stay commented out.
     Style.md in any case, and a STYLE.md in a subfolder, count. -->
<!-- - rule void: essay pages are a reading column with deliberate margins -->
<!-- - rule cream-terracotta: warm paper and brick red are the house colours -->
<!-- - rule emoji-icons in src/kids/**: playful register for children -->
<!-- - font "Source Serif 4": display face, chosen -->
<!-- - colour #fbf7ef: warm paper ground -->
<!-- - phrase "unlock a vibrant world of colour": the poster line, kept on purpose -->
