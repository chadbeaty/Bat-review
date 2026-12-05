# Blush & Bloom (Shopify store)

Dropshipping store for an electric makeup brush cleaner, sold as the **Bloom Brush Spinner**. Store: https://fnkcuh-yt.myshopify.com (Horizon theme, `gid://shopify/OnlineStoreTheme/193766457634`). Formerly planned as "Soft Reset" (videos in `../softreset/content/`).

## Product
- Shopify product `gid://shopify/Product/15477767602466`, handle `bloom-brush-spinner`.
- Bundle variants (owner, 2026-12-05): 1 Spinner $39.99 (compare-at $59.99, save 33%), 2 Spinners $69.99 ($119.98, save 41%), 3 Spinners $99.99 ($179.97, save 44%). Each deal card shows its own discount. Unit cost $16.74.
- Shipping (owner): delivery takes 7 to 12 business days.
- Supplier: AliExpress item 3256807188479654.

## Images (`images/`)
Generated with Nano Banana 2.1 (Higgsfield) from the three product reference photos in `../softreset/content/product-refs/`. Full-size originals live in Shopify Files as `bb-0X-*.png`.

## Logo (`logo/`)
Drawn in code: `logo.html` (Bodoni Moda wordmark, rose italic ampersand, five-petal bloom), rendered by `node render.cjs` to `blush-bloom-logo.png` (plum, for light backgrounds) and `blush-bloom-logo-light.png` (for dark).

## Look
Layout follows the owner's reference store (countdown bar, gallery with dots, sale strip, benefit bullets, bundle deal cards, big add to cart, collapsible rows, sticky cart bar, image-and-text rows, wavy FAQ, scrolling ticker). Fonts: Bodoni Moda (headings), Jost (text). Palette: petal #FFF8F6, plum #3B1F2B, rose #B04F64, blush #F6DCDD.

Theme code: custom `bb-*` sections (`bb-product`, `bb-countdown`, `bb-image-text`, `bb-faq`, `bb-ticker`, `bb-compare`, plus home-page sections `bb-hero`, `bb-feature`, `bb-note`), snippets `bb-vars`, `bb-bloom`, `bb-icon`, `bb-wave`, stylesheet `assets/blush-bloom.css`. Home page (2026-12-05, owner asked for a basic brand home page): split hero with the counter photo, trust ticker, featured product card (live price and save %), "Hi, we're Blush & Bloom" brand note, gift image-text. The product page keeps the full sales layout.

## Honesty rules (kept on purpose)
- No made-up review counts, star ratings or "people viewing" counters. A star-rating block exists but is off until there are real reviews.
- Countdown runs to a real end date (setting on the bar; Dec 24, 2026 by default) and hides after it.
- AI images and videos are product visuals, not customer photos or testimonials.
- 30-day money-back guarantee confirmed by the owner (2026-12-05). Refund and shipping policies still need to be pasted in by the owner (Settings > Policies): this connection lacks permission to write them. Text below.

## Policy text (paste into Shopify: Settings > Policies)

**Return and refund policy**
> 30-day money-back guarantee. If you're not happy with your Bloom Brush Spinner, email us within 30 days of delivery with your order number, and we'll make it right with a refund. Once your refund is approved, it goes back to your original payment method. Your bank or card company may take a few business days to show it. If your order arrives damaged or isn't what you ordered, email us a photo and we'll sort it out.

**Shipping policy**
> Delivery takes 7 to 12 business days. You'll get a tracking link by email as soon as your order ships. Questions? Email us with your order number and we'll help.
