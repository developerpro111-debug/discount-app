# Quantity Tier Pricing — Shopify App

Custom Shopify app that implements **quantity-based tiered pricing** per the client implementation plan:

- **Discount Function** applies per-unit fixed discounts from product metafields
- **Admin CSV tool** to export, preview, import, and reset tier configurations
- **Theme assets** for product-page tier tables and cart drawer savings updates

## Architecture

| Layer | Implementation |
| --- | --- |
| Discount logic | `extensions/quantity-tier-discount` (Shopify Discount Function API) |
| Tier storage | Product metafield `quantity_discount.tiers` (JSON) |
| Admin UI | Embedded app route `/app/tiers` |
| Storefront | Theme snippet + JS in `theme/` |

### Metafield JSON schema

```json
{
  "tiers_by_currency": {
    "USD": [
      { "min_quantity": 50, "discount_per_unit": 0.50 },
      { "min_quantity": 100, "discount_per_unit": 1.00 }
    ],
    "EUR": [
      { "min_quantity": 50, "discount_per_unit": 0.45 }
    ]
  }
}
```

### CSV format

Filename: `tier_pricing_export_YYYY-MM-DD.csv`

| Column | Example |
| --- | --- |
| product_id | `gid://shopify/Product/123456789` |
| product_handle | `custom-printed-football` |
| product_title | `Custom Printed Football` |
| currency | `USD` |
| tier_min_quantity | `50` |
| tier_discount_per_unit | `0.50` |

## Prerequisites

- [Shopify Partner account](https://www.shopify.com/partners)
- [Development store](https://shopify.dev/docs/apps/tools/development-stores)
- Node.js 20.19+ or 22.12+
- [Shopify CLI](https://shopify.dev/docs/api/shopify-cli)

## Setup

1. **Link the app** to your Partner app (interactive):

   ```bash
   cd d:\shopify-app
   shopify app config link
   ```

2. **Install dependencies**:

   ```bash
   npm install
   cd extensions/quantity-tier-discount && npm install && cd ../..
   ```

3. **Database**:

   ```bash
   npx prisma migrate dev --name add_tier_import_audit
   ```

4. **Run locally**:

   ```bash
   shopify app dev
   ```

5. Open the app in admin → **Tier pricing**:
   - Confirms automatic discount is registered (stackable with other discounts)
   - Export / preview / import CSV
   - Search configured products and reset tiers

6. **Theme install** (manual):
   - Copy `theme/snippets/quantity-tier-pricing.liquid` into the store theme `snippets/`
   - Copy `theme/assets/quantity-tier-pricing.js` into `assets/`
   - In `product.liquid` (or section): `{% render 'quantity-tier-pricing', product: product %}`
   - In `theme.liquid` before `</body>`: `{{ 'quantity-tier-pricing.js' | asset_url | script_tag }}`
   - Add `<motion.div data-tier-savings-output></motion.div>` in cart drawer (or use a `<div>`) for live savings text

## Client decisions still required

Confirm in writing before production rollout:

1. **Variant aggregation** — default is **aggregate** (all variants of a product combine for tier qualification). To switch to per-variant, set `AGGREGATE_VARIANTS = false` in `extensions/quantity-tier-discount/src/tier-pricing.js`.
2. **Multi-currency** — default is **per-currency tier definitions** in the metafield (recommended in the plan).

## Phase 1 discovery checklist

- [ ] Audit existing discount apps on the store
- [ ] Audit automatic discounts and promo codes
- [ ] Confirm fewer than 25 active discount functions
- [ ] Sample variant structures for tiered products
- [ ] Obtain signed-off tier sheets per product per currency

## Testing

```bash
cd extensions/quantity-tier-discount
npm test
```

Covers tier thresholds, currency matching, variant aggregation, and products without metafields.

## Deployment

Follow staged rollout from the implementation plan:

1. Deploy app with function installed but discount inactive if needed
2. Import CSV for 1–2 test products
3. Activate discount and place a test order
4. Full CSV import + theme snippet
5. Monitor orders 24–48 hours

## Out of scope (per plan)

- Customer-segment-specific tiers
- Percentage-based tiers
- Subscription renewals
- POS
- Time-based or BOGO logic

## Project structure

```
app/
  lib/tier-pricing.server.ts    # CSV + metafield helpers
  lib/discount-setup.server.ts  # discountAutomaticAppCreate helper
  routes/app.tiers.tsx          # Admin CSV UI
extensions/
  quantity-tier-discount/       # Discount Function
theme/                          # Liquid + JS for storefront
```
