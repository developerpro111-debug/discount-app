/**
 * Default: aggregate quantities across variants of the same product.
 * Set to false for per-variant tier qualification (pending client confirmation).
 */
export const AGGREGATE_VARIANTS = true;

/**
 * @typedef {{ min_quantity: number, discount_per_unit: number }} Tier
 * @typedef {{ tiers_by_currency: Record<string, Tier[]> }} TierConfig
 */

/**
 * @param {unknown} jsonValue
 * @returns {TierConfig | null}
 */
export function parseTierConfig(jsonValue) {
  if (!jsonValue || typeof jsonValue !== "object") {
    return null;
  }

  const record = /** @type {Record<string, unknown>} */ (jsonValue);
  const tiersByCurrency = record.tiers_by_currency;

  if (!tiersByCurrency || typeof tiersByCurrency !== "object") {
    return null;
  }

  return /** @type {TierConfig} */ (jsonValue);
}

/**
 * @param {Tier[]} tiers
 * @param {number} quantity
 * @returns {Tier | null}
 */
export function getHighestQualifyingTier(tiers, quantity) {
  if (!tiers?.length || quantity <= 0) {
    return null;
  }

  const sorted = [...tiers].sort(
    (a, b) => b.min_quantity - a.min_quantity,
  );

  return sorted.find((tier) => quantity >= tier.min_quantity) ?? null;
}

/**
 * @param {Tier[]} tiers
 * @param {string} currency
 * @returns {Tier[] | null}
 */
export function getTiersForCurrency(tiersByCurrency, currency) {
  const tiers = tiersByCurrency[currency];
  if (!Array.isArray(tiers) || tiers.length === 0) {
    return null;
  }

  return tiers;
}
