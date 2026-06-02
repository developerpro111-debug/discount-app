import { describe, it, expect } from "vitest";
import { DiscountClass } from "../generated/api";
import { cartLinesDiscountsGenerateRun } from "./cart_lines_discounts_generate_run";

const tierMetafield = {
  tiers_by_currency: {
    USD: [
      { min_quantity: 50, discount_per_unit: 0.5 },
      { min_quantity: 100, discount_per_unit: 1 },
      { min_quantity: 250, discount_per_unit: 2 },
    ],
  },
};

function makeLine(id, productId, quantity) {
  return {
    id,
    quantity,
    merchandise: {
      __typename: "ProductVariant",
      product: {
        id: productId,
        dynamicTiers: { jsonValue: tierMetafield },
        legacyTiers: null,
      },
    },
  };
}

describe("cartLinesDiscountsGenerateRun", () => {
  it("returns no operations when product discount class is missing", () => {
    const result = cartLinesDiscountsGenerateRun({
      cart: {
        cost: { subtotalAmount: { currencyCode: "USD" } },
        lines: [makeLine("line-1", "product-1", 100)],
      },
      discount: { discountClasses: [] },
    });

    expect(result.operations).toHaveLength(0);
  });

  it("applies the highest qualifying tier per line", () => {
    const result = cartLinesDiscountsGenerateRun({
      cart: {
        cost: { subtotalAmount: { currencyCode: "USD" } },
        lines: [makeLine("line-1", "product-1", 100)],
      },
      discount: { discountClasses: [DiscountClass.Product] },
    });

    expect(result.operations).toHaveLength(1);
    const candidate = result.operations[0].productDiscountsAdd.candidates[0];
    expect(candidate.value.fixedAmount).toEqual({
      amount: "1.00",
      appliesToEachItem: true,
    });
  });

  it("applies threshold tier at exact boundary quantity", () => {
    const result = cartLinesDiscountsGenerateRun({
      cart: {
        cost: { subtotalAmount: { currencyCode: "USD" } },
        lines: [makeLine("line-1", "product-1", 50)],
      },
      discount: { discountClasses: [DiscountClass.Product] },
    });

    const candidate = result.operations[0].productDiscountsAdd.candidates[0];
    expect(candidate.value.fixedAmount.amount).toBe("0.50");
  });

  it("returns no discount when cart currency has no tier set", () => {
    const result = cartLinesDiscountsGenerateRun({
      cart: {
        cost: { subtotalAmount: { currencyCode: "EUR" } },
        lines: [makeLine("line-1", "product-1", 100)],
      },
      discount: { discountClasses: [DiscountClass.Product] },
    });

    expect(result.operations).toHaveLength(0);
  });

  it("aggregates variant quantities for the same product", () => {
    const result = cartLinesDiscountsGenerateRun({
      cart: {
        cost: { subtotalAmount: { currencyCode: "USD" } },
        lines: [
          makeLine("line-1", "product-1", 50),
          makeLine("line-2", "product-1", 50),
        ],
      },
      discount: { discountClasses: [DiscountClass.Product] },
    });

    const candidates = result.operations[0].productDiscountsAdd.candidates;
    expect(candidates).toHaveLength(2);
    expect(candidates[0].value.fixedAmount.amount).toBe("1.00");
    expect(candidates[1].value.fixedAmount.amount).toBe("1.00");
  });

  it("skips products without tier metafields", () => {
    const result = cartLinesDiscountsGenerateRun({
      cart: {
        cost: { subtotalAmount: { currencyCode: "USD" } },
        lines: [
          makeLine("line-1", "product-1", 100),
          {
            id: "line-2",
            quantity: 10,
            merchandise: {
              __typename: "ProductVariant",
              product: {
                id: "product-2",
                dynamicTiers: null,
                legacyTiers: null,
              },
            },
          },
        ],
      },
      discount: { discountClasses: [DiscountClass.Product] },
    });

    expect(result.operations[0].productDiscountsAdd.candidates).toHaveLength(1);
  });
});
