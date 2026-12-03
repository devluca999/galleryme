# GalleryMe design card

**Idea.** Your working life, hung in a gallery and drawn by one engraver.
**Metaphor.** A 16th-century illustrated treatise: copperplate engravings on vellum, red-chalk construction lines, carved frames.
**Signature.** Your photo becomes an engraving, drawn into the oval frame line by line. The same burin draws every plate in your gallery.
**Emotion.** Quiet, expensive and a little uncanny: a museum after hours.
**Motion verb.** Drawn in, like a burin cutting a plate. Things arrive top to bottom and settle; nothing bounces.
**Screenshot.** The landing hero: the engraved hall beside "Your work, hung in a gallery."

## Palette
| Role | Hex |
|---|---|
| Ground (vellum) | #E8E0CB |
| Sheet (laid paper) | #F1EBDA |
| Ink (iron gall) | #2B201A |
| Muted ink | #5B4A3E |
| Accent (sanguine chalk) | #9A3A24 |
| Gilt (frames only) | #B8954E |

Verdigris #4E6E61 appears only inside drawings (laurel leaves, foliage).

## Type
- Display: IM Fell English, roman and italic. Headlines, plaque titles, the catalogue. Tracking -0.015em at display sizes.
- UI and body: Instrument Sans 400/500, 16 to 18 px, line-height 1.5.

## Shape
- Sheets and panels: 22 px radius (laid paper card). Fields and drop zones: 14 px. Buttons: pill seals.
- Frames are drawn, never CSS borders.

## Rules
- Real plates (AI Gateway engravings) wherever art appears; the code-drawn plate is only a fallback.
- Roman numerals only where the content is a sequence (the three form steps).
- No em or en dashes in visible copy. Sentence case.
- One signature motion (the engraving reveal). Hover states: buttons fill with ink, plates lift 2 px.

## Genericness check
- A generic take would be cream + terracotta serif editorial. Changes: the accent is sanguine chalk used like construction lines, not a brand colour; the hero is an engraved plate, not type alone; the drawn oval frame is the one ornament.
