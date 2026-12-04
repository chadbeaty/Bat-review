# Ad 01: "Don't show your girlfriend or wife this..."

Format copied from the faint-into-husband trend: a big reaction in a store aisle, then the product, then the payoff. 9:16, about 13 seconds, for Reels and TikTok.

**On-screen text (whole video):** `Don't show your girlfriend or wife this... 😳😤`
Added in editing from `caption.png` (AI video garbles text, so the model never writes it).

**Cast (same two people in every shot):**
- **Her:** curvy, fair-skinned, about 26, long chestnut-brown waves, natural glam makeup, matching blush-pink satin pajama set.
- **Him:** about 30, tall, short light-brown hair, trimmed beard, cream waffle-knit henley, gray joggers.

## Shots

| Time | Shot |
|---|---|
| 0–3s | Bright beauty aisle with holiday garland. She spots the Spin Cleaner on an endcap, her jaw drops, hand to chest. He's next to her scrolling his phone. |
| 3–5s | She faints backward, big and theatrical. He catches her under the arms without looking up from his phone. |
| 5–6.5s | Slow push-in on a tall endcap stacked with blush-pink Spin Cleaner boxes. |
| 6.5–10s | POV at a marble vanity. A crusty, foundation-caked brush clicks into the spinner, goes into the bowl, spins, and the water turns cloudy beige. |
| 10–13s | She lifts it out, spins it dry with a light mist, and holds a clean, fluffy brush up next to her stunned, laughing face. |

## Generation steps (Higgsfield)

1. **Cast still** (`gpt_image_2_6`, 9:16, high, about 2 credits). This locks her face and outfit for the video.
2. **Video** (`seedance_2_5`, mode `omni_reference`, 9:16, 13s, 720p, about 91 credits). References: the cast still plus the product photo (`soft-reset-kit.jpg`).
3. **Finish:** `./assemble.sh raw.mp4` burns in the caption and outputs `ad-01-final.mp4`. Add a trending sound inside Instagram.

### Prompt 1: cast still

> Photorealistic vertical iPhone photo, candid and slightly imperfect. A beautiful curvy fair-skinned woman, about 26, long chestnut-brown waves, natural glam makeup, wearing a matching blush-pink satin pajama set, stands in a bright drugstore beauty aisle next to her husband, about 30, tall, short light-brown hair and a trimmed beard, cream waffle-knit henley and gray joggers, who is looking at his phone. Shelves of makeup brushes and skincare in soft packaging, holiday garland along the shelf tops, cool overhead store lighting. Both people full body, facing camera. No text, no logos, no brand names.

### Prompt 2: video (multi-shot)

> Vertical 9:16 UGC TikTok-style video, handheld iPhone look, five quick cuts, comedic.
> Shot 1 (0–3s): bright beauty aisle with holiday garland. The woman from the reference image, in blush-pink satin pajamas, spots the white-and-blush electric makeup brush cleaner from the product reference on an endcap display. Her jaw drops, eyes go wide, hand to her chest. Her husband stands beside her scrolling his phone.
> Shot 2 (3–5s): she faints backward, limp and theatrical, and he catches her under the arms without looking up from his phone. Playful, not scary.
> Shot 3 (5–6.5s): slow push-in on a tall endcap stacked with blush-pink boxes of the brush cleaner.
> Shot 4 (6.5–10s): POV at a white marble bathroom vanity. Her hand clicks a crusty, foundation-caked makeup brush into the white spinner with the rose-gold ring, dips it into the clear rounded bowl with the blush-pink rim; it spins fast and the water swirls cloudy beige.
> Shot 5 (10–13s): she lifts the brush out, spins it dry above the bowl with a light mist, then holds a perfectly clean, fluffy brush up next to her amazed face, mouth open, laughing in disbelief.
> Keep her face, hair and pajamas identical in every shot. Keep the device exactly like the product reference: white cylindrical handle, rose-gold top ring, blush-pink collar, clear bowl with blush-pink rim, blush drying stand. No on-screen text, no logos, no brand names.

## Posting notes

- Caption idea: `he said "you have enough brushes" so I made the ones I have new again 💅 link in bio`
- Instagram may tag it "AI info." That's fine. Don't caption her as a real customer or write it like a review.
- The store-shelf bit is a skit. Don't say it's sold in stores.
