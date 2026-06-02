/**
 * Updates cart drawer savings hints when quantity changes.
 * Expects tier rows on the product page with data-tier-min / data-tier-discount.
 */
(function quantityTierPricing() {
  const table = document.querySelector("[data-quantity-tier-pricing]");
  if (!table) {
    return;
  }

  const tiers = [...table.querySelectorAll("[data-tier-min]")]
    .map((row) => ({
      min: Number(row.dataset.tierMin),
      discount: Number(row.dataset.tierDiscount),
    }))
    .filter((tier) => !Number.isNaN(tier.min) && !Number.isNaN(tier.discount))
    .sort((a, b) => b.min - a.min);

  if (!tiers.length) {
    return;
  }

  const output = document.querySelector("[data-tier-savings-output]");
  if (!output) {
    return;
  }

  const getDiscountForQuantity = (quantity) => {
    const match = tiers.find((tier) => quantity >= tier.min);
    return match?.discount ?? 0;
  };

  const updateSavings = (quantity) => {
    const perUnit = getDiscountForQuantity(quantity);
    const total = perUnit * quantity;
    output.textContent =
      perUnit > 0
        ? `Volume savings: ${formatMoney(perUnit)} off each (${formatMoney(total)} total)`
        : "";
  };

  const formatMoney = (amount) => {
    if (window.Shopify?.formatMoney) {
      return window.Shopify.formatMoney(amount * 100);
    }
    return `$${amount.toFixed(2)}`;
  };

  const bindQuantityInputs = () => {
    document.querySelectorAll('input[name="updates[]"], input[name="quantity"]').forEach((input) => {
      input.addEventListener("change", () => {
        const quantity = Number(input.value) || 0;
        updateSavings(quantity);
      });
    });
  };

  bindQuantityInputs();
  document.addEventListener("cart:updated", bindQuantityInputs);
})();
