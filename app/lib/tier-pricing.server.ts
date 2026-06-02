import {
  LEGACY_METAFIELD_KEY,
  LEGACY_METAFIELD_NAMESPACE,
  TIER_METAFIELD_KEY,
  TIER_METAFIELD_LABEL,
  TIER_METAFIELD_NAMESPACE,
} from "./tier-pricing.constants";

export {
  LEGACY_METAFIELD_KEY,
  LEGACY_METAFIELD_NAMESPACE,
  TIER_METAFIELD_KEY,
  TIER_METAFIELD_LABEL,
  TIER_METAFIELD_NAMESPACE,
};

export const CSV_COLUMNS = [
  "product_id",
  "product_handle",
  "product_title",
  "currency",
  "tier_min_quantity",
  "tier_discount_per_unit",
] as const;

export type CsvColumn = (typeof CSV_COLUMNS)[number];

export type { Tier, TierConfig } from "./tier-pricing.types";
import type { Tier, TierConfig } from "./tier-pricing.types";

export type CsvRow = Record<CsvColumn, string>;

export type ParsedCsvRow = {
  rowNumber: number;
  productId: string;
  productHandle: string;
  productTitle: string;
  currency: string;
  tierMinQuantity: number;
  tierDiscountPerUnit: number;
};

export type CsvRowError = {
  rowNumber: number;
  message: string;
  raw?: CsvRow;
};

export type ImportPreview = {
  productsToUpdate: number;
  tiersToAdd: number;
  tiersToRemove: number;
  productConfigs: Map<string, TierConfig>;
  errors: CsvRowError[];
};

const ISO_CURRENCY = /^[A-Z]{3}$/;

export function emptyTierConfig(): TierConfig {
  return { tiers_by_currency: {} };
}

export {
  configToEditableRows,
  parseTierMetafield,
  resolveTierConfig,
} from "./tier-pricing.shared";

export function mergeRowsIntoConfig(
  existing: TierConfig | null,
  rows: ParsedCsvRow[],
): TierConfig {
  const config = existing ? structuredClone(existing) : emptyTierConfig();

  for (const row of rows) {
    const currencyTiers = config.tiers_by_currency[row.currency] ?? [];
    const withoutDuplicate = currencyTiers.filter(
      (tier) => tier.min_quantity !== row.tierMinQuantity,
    );
    withoutDuplicate.push({
      min_quantity: row.tierMinQuantity,
      discount_per_unit: row.tierDiscountPerUnit,
    });
    config.tiers_by_currency[row.currency] = withoutDuplicate.sort(
      (a, b) => a.min_quantity - b.min_quantity,
    );
  }

  return config;
}

export function rowsToTierConfig(rows: ParsedCsvRow[]): TierConfig {
  return mergeRowsIntoConfig(null, rows);
}

export function tierConfigToCsvRows(
  product: { id: string; handle: string; title: string },
  config: TierConfig,
): CsvRow[] {
  const rows: CsvRow[] = [];

  for (const [currency, tiers] of Object.entries(config.tiers_by_currency)) {
    for (const tier of tiers) {
      rows.push({
        product_id: product.id,
        product_handle: product.handle,
        product_title: product.title,
        currency,
        tier_min_quantity: String(tier.min_quantity),
        tier_discount_per_unit: String(tier.discount_per_unit),
      });
    }
  }

  return rows;
}

export function parseCsv(text: string): { headers: string[]; rows: CsvRow[] } {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!lines.length) {
    return { headers: [], rows: [] };
  }

  const headers = parseCsvLine(lines[0]).map((header) => header.trim());
  const rows = lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const row = {} as CsvRow;
    headers.forEach((header, index) => {
      row[header as CsvColumn] = values[index] ?? "";
    });
    return row;
  });

  return { headers, rows };
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];

    if (char === '"' && inQuotes && next === '"') {
      current += '"';
      i += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      values.push(current.trim());
      current = "";
      continue;
    }

    current += char;
  }

  values.push(current.trim());
  return values;
}

export function validateCsvStructure(headers: string[]): string | null {
  const missing = CSV_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length) {
    return `Missing required columns: ${missing.join(", ")}`;
  }

  return null;
}

export function validateCsvRows(rows: CsvRow[]): {
  parsed: ParsedCsvRow[];
  errors: CsvRowError[];
} {
  const parsed: ParsedCsvRow[] = [];
  const errors: CsvRowError[] = [];

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const productId = row.product_id?.trim();
    const productHandle = row.product_handle?.trim();
    const currency = row.currency?.trim().toUpperCase();
    const tierMinQuantity = Number(row.tier_min_quantity);
    const tierDiscountPerUnit = Number(row.tier_discount_per_unit);

    if (!productId && !productHandle) {
      errors.push({
        rowNumber,
        message: "product_id or product_handle is required",
        raw: row,
      });
      return;
    }

    if (!currency || !ISO_CURRENCY.test(currency)) {
      errors.push({
        rowNumber,
        message: "currency must be a valid ISO 4217 code (e.g. USD)",
        raw: row,
      });
      return;
    }

    if (!Number.isInteger(tierMinQuantity) || tierMinQuantity <= 0) {
      errors.push({
        rowNumber,
        message: "tier_min_quantity must be a positive integer",
        raw: row,
      });
      return;
    }

    if (Number.isNaN(tierDiscountPerUnit) || tierDiscountPerUnit < 0) {
      errors.push({
        rowNumber,
        message: "tier_discount_per_unit must be a non-negative number",
        raw: row,
      });
      return;
    }

    parsed.push({
      rowNumber,
      productId: productId ?? "",
      productHandle: productHandle ?? "",
      productTitle: row.product_title?.trim() ?? "",
      currency,
      tierMinQuantity,
      tierDiscountPerUnit,
    });
  });

  return { parsed, errors };
}

export function buildImportPreview(
  parsedRows: ParsedCsvRow[],
  existingByProduct: Map<string, TierConfig | null>,
): ImportPreview {
  const grouped = new Map<string, ParsedCsvRow[]>();

  for (const row of parsedRows) {
    const key = row.productId || row.productHandle;
    const group = grouped.get(key) ?? [];
    group.push(row);
    grouped.set(key, group);
  }

  const productConfigs = new Map<string, TierConfig>();
  let tiersToAdd = 0;
  let tiersToRemove = 0;

  for (const [key, rows] of grouped) {
    const existing = existingByProduct.get(key) ?? null;
    const next = mergeRowsIntoConfig(existing, rows);
    productConfigs.set(key, next);

    const existingTierCount = countTiers(existing);
    const nextTierCount = countTiers(next);
    if (nextTierCount >= existingTierCount) {
      tiersToAdd += nextTierCount - existingTierCount;
    } else {
      tiersToRemove += existingTierCount - nextTierCount;
    }
  }

  return {
    productsToUpdate: productConfigs.size,
    tiersToAdd,
    tiersToRemove,
    productConfigs,
    errors: [],
  };
}

function countTiers(config: TierConfig | null): number {
  if (!config) {
    return 0;
  }

  return Object.values(config.tiers_by_currency).reduce(
    (sum, tiers) => sum + tiers.length,
    0,
  );
}

export function serializeCsv(rows: CsvRow[]): string {
  const header = CSV_COLUMNS.join(",");
  const body = rows.map((row) =>
    CSV_COLUMNS.map((column) => escapeCsvValue(row[column] ?? "")).join(","),
  );

  return [header, ...body].join("\n");
}

function escapeCsvValue(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }

  return value;
}

export function exportFilename(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `tier_pricing_export_${yyyy}-${mm}-${dd}.csv`;
}

export function rowsToTierConfigFromForm(
  rows: Array<{
    currency: string;
    min_quantity: string;
    discount_per_unit: string;
  }>,
): { config: TierConfig | null; errors: string[] } {
  const errors: string[] = [];
  const parsedRows: ParsedCsvRow[] = [];

  rows.forEach((row, index) => {
    if (!row.currency && !row.min_quantity && !row.discount_per_unit) {
      return;
    }

    const { parsed, errors: rowErrors } = validateCsvRows([
      {
        product_id: "placeholder",
        product_handle: "placeholder",
        product_title: "placeholder",
        currency: row.currency,
        tier_min_quantity: row.min_quantity,
        tier_discount_per_unit: row.discount_per_unit,
      },
    ]);

    if (rowErrors.length) {
      errors.push(`Row ${index + 1}: ${rowErrors[0]?.message ?? "Invalid"}`);
      return;
    }

    if (parsed[0]) {
      parsedRows.push({ ...parsed[0], rowNumber: index + 1 });
    }
  });

  if (errors.length) {
    return { config: null, errors };
  }

  if (!parsedRows.length) {
    return { config: null, errors: [] };
  }

  return { config: rowsToTierConfig(parsedRows), errors: [] };
}

export const PRODUCT_TIER_METAFIELDS_QUERY = `#graphql
  fragment ProductTierMetafields on Product {
    id
    handle
    title
    dynamicTiers: metafield(namespace: "${TIER_METAFIELD_NAMESPACE}", key: "${TIER_METAFIELD_KEY}") {
      value
    }
    legacyTiers: metafield(namespace: "${LEGACY_METAFIELD_NAMESPACE}", key: "${LEGACY_METAFIELD_KEY}") {
      value
    }
  }
`;
