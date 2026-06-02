import {
  DiscountClass,
  ProductDiscountSelectionStrategy,
} from "../generated/api";
import {
  AGGREGATE_VARIANTS,
  getHighestQualifyingTier,
  getTiersForCurrency,
  parseTierConfig,
} from "./tier-pricing.js";

/**
 * @typedef {import("../generated/api").CartLinesDiscountsGenerateRunResult} CartLinesDiscountsGenerateRunResult
 * @typedef {import("./tier-pricing.js").Tier} Tier
 */

/**
 * @param {import("../generated/api").CartLinesDiscountsGenerateRunInput} input
 * @returns {CartLinesDiscountsGenerateRunResult}
 */
export function cartLinesDiscountsGenerateRun(input) {
  const hasProductDiscountClass = input.discount.discountClasses.includes(
    DiscountClass.Product,
  );

  if (!hasProductDiscountClass || !input.cart.lines.length) {
    return { operations: [] };
  }

  const currency = input.cart.cost?.subtotalAmount?.currencyCode;
  if (!currency) {
    return { operations: [] };
  }

  /** @type {Array<{ line: (typeof input.cart.lines)[number]; productId: string; tiers: Tier[]; quantity: number }>} */
  const tieredLines = [];

  for (const line of input.cart.lines) {
    if (line.merchandise?.__typename !== "ProductVariant") {
      continue;
    }

    const product = line.merchandise.product;
    const config =
      parseTierConfig(product.dynamicTiers?.jsonValue) ??
      parseTierConfig(product.legacyTiers?.jsonValue);
    if (!config) {
      continue;
    }

    const tiers = getTiersForCurrency(config.tiers_by_currency, currency);
    if (!tiers) {
      continue;
    }

    tieredLines.push({
      line,
      productId: line.merchandise.product.id,
      tiers,
      quantity: line.quantity,
    });
  }

  if (!tieredLines.length) {
    return { operations: [] };
  }

  /** @type {Array<{ lineId: string; tier: Tier }>} */
  const lineDiscounts = [];

  if (AGGREGATE_VARIANTS) {
    const quantityByProduct = new Map();
    const tiersByProduct = new Map();

    for (const item of tieredLines) {
      quantityByProduct.set(
        item.productId,
        (quantityByProduct.get(item.productId) ?? 0) + item.quantity,
      );
      tiersByProduct.set(item.productId, item.tiers);
    }

    for (const [productId, totalQuantity] of quantityByProduct) {
      const tier = getHighestQualifyingTier(
        tiersByProduct.get(productId),
        totalQuantity,
      );

      if (!tier) {
        continue;
      }

      for (const item of tieredLines) {
        if (item.productId === productId) {
          lineDiscounts.push({ lineId: item.line.id, tier });
        }
      }
    }
  } else {
    for (const item of tieredLines) {
      const tier = getHighestQualifyingTier(item.tiers, item.quantity);
      if (tier) {
        lineDiscounts.push({ lineId: item.line.id, tier });
      }
    }
  }

  if (!lineDiscounts.length) {
    return { operations: [] };
  }

  const candidates = lineDiscounts.map(({ lineId, tier }) => ({
    message: `Quantity pricing: ${formatMoney(tier.discount_per_unit)} off each`,
    targets: [{ cartLine: { id: lineId } }],
    value: {
      fixedAmount: {
        amount: tier.discount_per_unit.toFixed(2),
        appliesToEachItem: true,
      },
    },
  }));

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates,
          selectionStrategy: ProductDiscountSelectionStrategy.All,
        },
      },
    ],
  };
}

/**
 * @param {number} amount
 */
function formatMoney(amount) {
  return amount % 1 === 0 ? amount.toFixed(0) : amount.toFixed(2);
}
