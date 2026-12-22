# One light model — 2026-12-22

## The defect

The dock said 21.4 m² of the sample's floor (43 %) was in direct sun at 10:00 on
21 December in Shanghai. The 3D view beside it showed a few small patches.

`sunPatches` gave every window the same 1.6 m width and 2.4 m head, ignored the
sill, never clipped the light to the room and added overlaps twice. The plan
drew those patches with `mix-blend-mode: screen`, so on paper they were
invisible and nobody could see that the figure was wrong.

Traced through the drawn walls, the answer is 5.2 m² (11 %).

## The rule

**The figure, the plan and the 3D read the same solids.**
`src/study/wallGeometry.ts` holds the walls, ceilings and outside door leaves as
plain boxes. The 3D casts shadows from them. `src/analysis/floorSun.ts` looks
from each 5 cm of clear floor (wider on large plans) to the sun through them. `sunPatches` is deleted;
do not add a second estimate of the same quantity.

- An outside door is closed, and a door onto a terrace is an outside door. An
  inside door is open. Before, the front door let
  sun through in 3D.
- Percentages are of clear indoor floor, inside the wall faces.
- Not modelled: furniture shade, neighbours, trees, eaves, clouds, bounced
  light. The Method note says so on screen.

The tests hold the trace to the exact light through one window, and to a
conservation law: hours summed over the floor equal lit area summed over the day.

## What it makes possible

- **Whole day.** Hours of direct sun on every part of the floor, in the plan and
  the 3D, in four bands of the one action colour, with a cool
  shade for floor under half an hour. The map and its legend share one set of
  colours, and choosing it moves nothing on screen. Sampled every five minutes.
  The band edges are smoothed for the picture; the figures are not.
- **Play day.** The sun runs from sunrise to sunset through the hour the slider
  sets. Setting the time by hand, opening a
  saved view or taking a picture ends it, so a picture never shows one time under
  another's label. With reduced motion it moves hourly.

## The picture

- Solid has boards in dry rooms and tiles in wet rooms, the same split the
  interior bill makes, drawn at real size. Labelled illustrative.
- The amber film at the section cut is gone. The cut wall faces say where the
  cut is.
- Sky and sun follow the sun's height. The model stays readable at night.
- The model is drawn at the screen's own resolution, up to 2×.
- Wall height is edited in the bar under the model. The chip that did it used to
  cover the model on load and ran off the left edge of a phone.
