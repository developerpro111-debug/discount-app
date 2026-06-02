import { describe, it, expect } from "vitest";
import { DiscountClass } from "../generated/api";
import { cartDeliveryOptionsDiscountsGenerateRun } from "./cart_delivery_options_discounts_generate_run";

describe("cartDeliveryOptionsDiscountsGenerateRun", () => {
  const baseInput = {
    cart: {
      deliveryGroups: [
        {
          id: "gid://shopify/DeliveryGroup/0",
        },
      ],
    },
    discount: {
      discountClasses: [],
    },
  };

  it("returns empty operations when no discount classes are present", () => {
    const result = cartDeliveryOptionsDiscountsGenerateRun(baseInput);
    expect(result.operations).toHaveLength(0);
  });

  it("returns empty operations for shipping class (product tiers only)", () => {
    const result = cartDeliveryOptionsDiscountsGenerateRun({
      ...baseInput,
      discount: {
        discountClasses: [DiscountClass.Shipping],
      },
    });

    expect(result.operations).toHaveLength(0);
  });

  it("returns empty operations when no delivery groups are present", () => {
    const result = cartDeliveryOptionsDiscountsGenerateRun({
      cart: { deliveryGroups: [] },
      discount: { discountClasses: [DiscountClass.Shipping] },
    });

    expect(result.operations).toHaveLength(0);
  });
});
