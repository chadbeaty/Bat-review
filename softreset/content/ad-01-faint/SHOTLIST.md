# Ad 01: "Don't show your girlfriend or wife this..."

Store-reaction trend: she spots it, freezes, hand over mouth. He looks up and sees the perfect gift. Camera pans to the product. Cut. 9:16, 8 seconds, for Reels and TikTok. (The folder name is from the first idea, a faint. Chad dropped the faint on 2026-12-05.)

**On-screen text (whole video):** `Don't show your girlfriend or wife this... 😳😤`
Added in editing from `caption.png` (AI video garbles text, so the model never writes it).

**Cast (same two people every time):**
- **Her:** curvy, fair-skinned, about 26, long chestnut-brown waves, natural glam. Cream cable-knit sweater, light-wash straight jeans, white sneakers, gold hoops, white coffee cup with a black lid. Still: `gen/cast-a2-v1.png` (job `fd12edf1-e6ba-411e-bd67-6deaa49b848d`).
- **Him:** about 30, tall, short light-brown hair, trimmed beard, cream waffle-knit henley, gray joggers, white sneakers.

## Shots

| Time | Shot |
|---|---|
| 0–3s | They walk up a bright beauty aisle with holiday garland. She glances over, stops, eyes wide, hand over her mouth, coffee in the other hand. |
| 3–5s | He looks up from his phone, follows her eyes, and lights up: gift found. Points, nudges her. |
| 5–8s | Handheld pan to a shelf of the Spin Cleaner (white spinner, rose-gold ring, blush collars, clear bowl with blush rim, blush stand). Push in. Hard cut. |

## Generation steps (Higgsfield)

1. **Cast still** (`gpt_image_2_6`, 9:16, high, about 2 credits). Locks her face and outfit.
2. **Video** (`seedance_2_5`, mode `omni_reference`, 9:16, 8s, 720p, 56 credits). References: the cast still job plus product photos `../product-refs/ref-3-kit.jpg` and `ref-1-stand.jpg`.
3. **Finish:** `./assemble.sh raw.mp4` burns in the caption and outputs `ad-01-final.mp4`. Add a trending sound inside Instagram.

### Video prompt

> Vertical 9:16 UGC TikTok-style video, handheld iPhone look, natural store lighting, realistic and candid. Same couple, outfits and store aisle as the first reference image [...]. 0-3s: she glances to the side, stops dead, eyes go wide, free hand over her mouth, coffee still in her other hand. 3-5s: her man looks up from his phone, follows her gaze, eyes light up with a knowing grin like he found the perfect gift; he points and nudges her. 5-8s: the camera pans right onto a store shelf display of the electric makeup brush cleaners from the product references [...]. Slow push-in. Hard cut. She stays standing, no fainting. No on-screen text, logos or brand names.

## Posting notes

- Caption idea: `he already knows what he's getting me 😌 link in bio`
- Instagram may tag it "AI info." That's fine. Don't caption her as a real customer or write it like a review.
- The store shelf is a skit. Don't say it's sold in stores.
