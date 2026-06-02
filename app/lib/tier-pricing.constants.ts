/** App-owned product metafield (hidden from product JSON editor in admin). */
export const TIER_METAFIELD_NAMESPACE = "$app";
export const TIER_METAFIELD_KEY = "dynamic_quantity_off_prices";
export const TIER_METAFIELD_LABEL = "Tier discount";

/** Same JSON shape on collections; products in the collection receive tiers at save time. */
export const COLLECTION_TIER_METAFIELD_KEY = "dynamic_quantity_off_prices";

/** Shop registry of tier rules for the admin UI (not used at checkout). */
export const SHOP_RULES_METAFIELD_KEY = "tier_discount_rules";

/** Legacy JSON metafield — still read for existing stores until re-saved in the app. */
export const LEGACY_METAFIELD_NAMESPACE = "quantity_discount";
export const LEGACY_METAFIELD_KEY = "tiers";
