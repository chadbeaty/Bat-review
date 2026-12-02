# Sidequest design: "Patch & Dare"

**Concept.** Families collect experiences the way scouts collect merit patches. Every finished quest is stitched onto
the family's Quest Jacket, so the app literally fills up the more you use it. The other half is the arcade: one big,
pressable, can't-not-press-it button for the moment a kid says "I'm bored." Warm, a little mischievous, never
childish: it's the parent holding the phone.

This is specific to Sidequest's job (turning dead time into small adventures and keeping a record of them), not a
layout that would fit another business by swapping the name.

## Type
- **Caprasimo** (display): chunky, soft, 70s-adventure serif. Headlines, quest titles, the button, numbers in Mission Mode.
- **Albert Sans** (text): clear, friendly grotesque for everything read at a glance.

Neither appears elsewhere in this repo, and neither is on the "default AI look" list.

## Color
| Token | Hex | Use |
| --- | --- | --- |
| Oat | `#F7EFE3` | Page (with a faint diagonal twill) |
| Cream | `#FFFAF2` | Cards and controls |
| Pine | `#14342B` | Ink, borders, Mission Mode background |
| Persimmon | `#FF5A2C` | The one action that matters (BORED, Start) |
| Marigold | `#FFB627` | Highlights, step numbers, "FIX IT." |
| Lagoon | `#1C9A91` | Verified real places, directions |
| Blush | `#F5C3B1` | Indoor category, soft panels |
| Plum | `#4A2340` | AI ideas, evening / date night |

## Signatures
- **The dome button**: persimmon with a hard pine edge and a deep bottom you press into; stitched inner outline.
- **Stitching**: a dashed inner edge on cards, patches and the jacket panel (the `.stitch` class).
- **Quest art drawn in code**: flat, screen-printed scenes per quest (rain, night sky, boxes, flask, books…) on the
  category color, varied by a seed from the quest key. No stock photos, no emoji, no icon pack; the small icon set
  in `src/components/Icon.tsx` is drawn for this app.
- **Dealing**: three card backs shuffle for ~0.6 s, then cards deal in with a small tilt and spring.
- **Patches**: circular embroidered patch with the quest title stitched around the edge; stamped in on completion.
- **Mission Mode**: dark pine, one giant marigold step number, big type, thumb-zone buttons.
- **Mark**: a stitched persimmon patch with a straight road and a side road that peels off to a star.

## Rules kept
No Inter/Roboto/system fonts, no centered eyebrow-heading-two-pills hero, no icon-in-tinted-square card rows, no stat
box grid (admin uses a ledger table), no soft drop shadows, no gradients or glass, no emoji icons. Motion respects
`prefers-reduced-motion`. Tap targets ≥ 44 px, primary actions in the bottom third of the screen.
