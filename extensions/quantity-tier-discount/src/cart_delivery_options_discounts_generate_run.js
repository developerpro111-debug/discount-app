import { DiscountClass } from "../generated/api";

/**
 * Quantity tier pricing applies to cart lines only (no shipping discounts).
 */
export function cartDeliveryOptionsDiscountsGenerateRun(input) {
  const hasShippingDiscountClass = input.discount.discountClasses.includes(
    DiscountClass.Shipping,
  );

  if (!hasShippingDiscountClass) {
    return { operations: [] };
  }

  return { operations: [] };
}
