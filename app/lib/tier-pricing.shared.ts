import type { TierConfig } from "./tier-pricing.types";

export function parseTierMetafield(value: unknown): TierConfig | null {
  if (!value) {
    return null;
  }

  if (typeof value === "string") {
    try {
      return parseTierMetafield(JSON.parse(value));
    } catch {
      return null;
    }
  }

  if (typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;
  if (!record.tiers_by_currency || typeof record.tiers_by_currency !== "object") {
    return null;
  }

  return value as TierConfig;
}

export function resolveTierConfig(
  dynamicValue: unknown,
  legacyValue?: unknown,
): TierConfig | null {
  return parseTierMetafield(dynamicValue) ?? parseTierMetafield(legacyValue ?? null);
}

export function configToEditableRows(config: TierConfig | null): Array<{
  currency: string;
  min_quantity: string;
  discount_per_unit: string;
}> {
  if (!config) {
    return [{ currency: "USD", min_quantity: "50", discount_per_unit: "0.50" }];
  }

  const rows: Array<{
    currency: string;
    min_quantity: string;
    discount_per_unit: string;
  }> = [];

  for (const [currency, tiers] of Object.entries(config.tiers_by_currency)) {
    for (const tier of tiers) {
      rows.push({
        currency,
        min_quantity: String(tier.min_quantity),
        discount_per_unit: String(tier.discount_per_unit),
      });
    }
  }

  return rows.length
    ? rows
    : [{ currency: "USD", min_quantity: "50", discount_per_unit: "0.50" }];
}

export type SimpleTierRow = {
  min_quantity: string;
  discount_per_unit: string;
};

export const emptySimpleTierRow = (): SimpleTierRow => ({
  min_quantity: "",
  discount_per_unit: "",
});

export const defaultSimpleTierRows = (): SimpleTierRow[] => [
  { min_quantity: "10", discount_per_unit: "1.00" },
];

export function configToSimpleTierRows(config: TierConfig | null): SimpleTierRow[] {
  const rows = configToEditableRows(config);
  if (!rows.length) {
    return defaultSimpleTierRows();
  }

  return rows.map((row) => ({
    min_quantity: row.min_quantity,
    discount_per_unit: row.discount_per_unit,
  }));
}

export function simpleTierRowsToConfig(
  rows: SimpleTierRow[],
  currency: string,
): { config: TierConfig | null; errors: string[] } {
  const errors: string[] = [];
  const tiersByCurrency: TierConfig["tiers_by_currency"] = {};
  const normalizedCurrency = currency.trim().toUpperCase();

  if (!/^[A-Z]{3}$/.test(normalizedCurrency)) {
    return { config: null, errors: ["Invalid shop currency"] };
  }

  rows.forEach((row, index) => {
    if (!row.min_quantity && !row.discount_per_unit) {
      return;
    }

    const minQty = Number(row.min_quantity);
    const discount = Number(row.discount_per_unit);

    if (!Number.isInteger(minQty) || minQty <= 0) {
      errors.push(`Tier ${index + 1}: min quantity must be a positive whole number`);
      return;
    }

    if (Number.isNaN(discount) || discount < 0) {
      errors.push(`Tier ${index + 1}: discount must be zero or greater`);
      return;
    }

    const list = tiersByCurrency[normalizedCurrency] ?? [];
    list.push({ min_quantity: minQty, discount_per_unit: discount });
    tiersByCurrency[normalizedCurrency] = list.sort(
      (a, b) => a.min_quantity - b.min_quantity,
    );
  });

  if (errors.length) {
    return { config: null, errors };
  }

  if (!Object.keys(tiersByCurrency).length) {
    return { config: null, errors: ["Add at least one tier row"] };
  }

  return { config: { tiers_by_currency: tiersByCurrency }, errors: [] };
}
