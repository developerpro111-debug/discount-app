import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { ensureAutomaticDiscount } from "../lib/discount-setup.server";
import prisma from "../db.server";
import {
  TIER_METAFIELD_KEY,
  TIER_METAFIELD_NAMESPACE,
} from "../lib/tier-pricing.constants";
import type { TierConfig } from "../lib/tier-pricing.types";
import { resolveTierConfig } from "../lib/tier-pricing.shared";
import type { TierDiscountAssignment } from "../lib/tier-discount.types";
import {
  applyTierDiscountAssignments,
  deleteTierDiscountRule,
  loadTierDiscountRegistry,
} from "../lib/tier-discount.server";
import type { TiersActionData, TiersLoaderData } from "../lib/tiers-page.types";
import {
  PRODUCT_TIER_METAFIELDS_QUERY,
  buildImportPreview,
  exportFilename,
  parseCsv,
  serializeCsv,
  tierConfigToCsvRows,
  validateCsvRows,
  validateCsvStructure,
  type CsvRow,
} from "../lib/tier-pricing.server";

export { default } from "../components/TierPricingPage";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const { registry, currencyCode, shopId } = await loadTierDiscountRegistry(admin);

  let audits: Awaited<ReturnType<typeof prisma.tierImportAudit.findMany>> = [];
  try {
    audits = await prisma.tierImportAudit.findMany({
      where: { shop: session.shop },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
  } catch {
    // Database unavailable — page still loads without audit log.
  }

  let discountStatus: string | null = null;
  try {
    const discount = await ensureAutomaticDiscount(admin);
    discountStatus = discount.created
      ? "Automatic discount created"
      : "Automatic discount already active";
  } catch (error) {
    discountStatus =
      error instanceof Error ? error.message : "Discount not configured yet";
  }

  return {
    currencyCode,
    rules: registry.rules,
    audits: audits.map((audit) => ({
      id: audit.id,
      createdAt: audit.createdAt.toISOString(),
      userEmail: audit.userEmail,
      productsUpdated: audit.productsUpdated,
      tiersAdded: audit.tiersAdded,
      tiersRemoved: audit.tiersRemoved,
      rowCount: audit.rowCount,
    })),
    discountStatus,
  } satisfies TiersLoaderData;
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent === "export") {
    const response = await admin.graphql(
      `#graphql
        ${PRODUCT_TIER_METAFIELDS_QUERY}
        query ExportTierProducts {
          products(first: 250) {
            nodes {
              ...ProductTierMetafields
            }
          }
        }`,
    );
    const json = await response.json();
    const nodes = json.data?.products?.nodes ?? [];
    const rows: CsvRow[] = [];

    for (const node of nodes) {
      const config = resolveTierConfig(
        node.dynamicTiers?.value ?? null,
        node.legacyTiers?.value ?? null,
      );
      if (!config) {
        continue;
      }

      rows.push(
        ...tierConfigToCsvRows(
          { id: node.id, handle: node.handle, title: node.title },
          config,
        ),
      );
    }

    return new Response(serializeCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFilename()}"`,
      },
    });
  }

  if (intent === "preview" || intent === "import") {
    const csvText = String(formData.get("csv") ?? "");
    const { headers, rows } = parseCsv(csvText);
    const structureError = validateCsvStructure(headers);

    if (structureError) {
      return { ok: false, message: structureError } satisfies TiersActionData;
    }

    const { parsed, errors } = validateCsvRows(rows);
    if (!parsed.length && errors.length) {
      return {
        ok: false,
        message: "No valid rows found in CSV",
        errors,
      } satisfies TiersActionData;
    }

    const existingByProduct = await resolveExistingConfigs(admin, parsed);
    const preview = buildImportPreview(parsed, existingByProduct);
    preview.errors.push(...errors);

    if (intent === "preview") {
      return {
        ok: true,
        message: "Import preview ready",
        preview: {
          productsToUpdate: preview.productsToUpdate,
          tiersToAdd: preview.tiersToAdd,
          tiersToRemove: preview.tiersToRemove,
          validRows: parsed.length,
          errorCount: preview.errors.length,
        },
        errors: preview.errors,
      } satisfies TiersActionData;
    }

    const resolvedProducts = await resolveProductIds(admin, parsed);
    const writeErrors = [...preview.errors];
    let productsUpdated = 0;

    for (const [key, config] of preview.productConfigs) {
      const productId = resolvedProducts.get(key);
      if (!productId) {
        writeErrors.push({
          rowNumber: 0,
          message: `Could not resolve product: ${key}`,
        });
        continue;
      }

      const response = await admin.graphql(
        `#graphql
          mutation SetProductTiers($metafields: [MetafieldsSetInput!]!) {
            metafieldsSet(metafields: $metafields) {
              metafields {
                id
              }
              userErrors {
                field
                message
              }
            }
          }`,
        {
          variables: {
            metafields: [
              {
                ownerId: productId,
                namespace: TIER_METAFIELD_NAMESPACE,
                key: TIER_METAFIELD_KEY,
                type: "json",
                value: JSON.stringify(config),
              },
            ],
          },
        },
      );

      const json = await response.json();
      const userErrors = json.data?.metafieldsSet?.userErrors ?? [];
      if (userErrors.length) {
        writeErrors.push({
          rowNumber: 0,
          message: userErrors
            .map((error: { message: string }) => error.message)
            .join(", "),
        });
        continue;
      }

      productsUpdated += 1;
    }

    await prisma.tierImportAudit.create({
      data: {
        shop: session.shop,
        userEmail: null,
        userId: null,
        rowCount: parsed.length,
        productsUpdated,
        tiersAdded: preview.tiersToAdd,
        tiersRemoved: preview.tiersToRemove,
      },
    });

    return {
      ok: true,
      message: `Imported tiers for ${productsUpdated} product(s)`,
      errors: writeErrors.length ? writeErrors : undefined,
    } satisfies TiersActionData;
  }

  if (intent === "save-tier-rules") {
    const assignmentsJson = String(formData.get("assignmentsJson") ?? "[]");
    let assignments: TierDiscountAssignment[] = [];

    try {
      assignments = JSON.parse(assignmentsJson);
    } catch {
      return { ok: false, message: "Invalid tier discount data" };
    }

    if (!assignments.length) {
      return { ok: false, message: "Add at least one tier discount" };
    }

    const { registry, currencyCode, shopId } =
      await loadTierDiscountRegistry(admin);
    const { errors, productsUpdated } = await applyTierDiscountAssignments(
      admin,
      shopId,
      currencyCode,
      assignments,
      registry,
    );

    if (errors.length) {
      return {
        ok: false,
        message: errors.slice(0, 3).join("; "),
        errors: errors.map((message, index) => ({
          rowNumber: index + 1,
          message,
        })),
      };
    }

    try {
      await prisma.tierImportAudit.create({
        data: {
          shop: session.shop,
          userEmail: null,
          userId: null,
          rowCount: assignments.length,
          productsUpdated,
          tiersAdded: 0,
          tiersRemoved: 0,
        },
      });
    } catch {
      // Audit optional when database is unavailable.
    }

    return {
      ok: true,
      message: `Saved tier discount${assignments.length > 1 ? "s" : ""} (${productsUpdated} product update(s))`,
    };
  }

  if (intent === "delete-rule") {
    const ruleId = String(formData.get("ruleId") ?? "").trim();
    if (!ruleId) {
      return { ok: false, message: "Rule ID is required" };
    }

    const { registry, shopId } = await loadTierDiscountRegistry(admin);
    const { errors } = await deleteTierDiscountRule(
      admin,
      shopId,
      ruleId,
      registry,
    );

    if (errors.length) {
      return {
        ok: false,
        message: errors.join("; "),
      };
    }

    return {
      ok: true,
      message: "Tier discount removed",
    };
  }

  return { ok: false, message: "Unknown action" } satisfies TiersActionData;
};

type AdminGraphql = {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
};

async function fetchProductWithTiers(admin: AdminGraphql, ref: string) {
  const isGid = ref.startsWith("gid://");
  const response = await admin.graphql(
    isGid
      ? `#graphql
          ${PRODUCT_TIER_METAFIELDS_QUERY}
          query ProductTierConfigById($id: ID!) {
            product(id: $id) {
              ...ProductTierMetafields
            }
          }`
      : `#graphql
          ${PRODUCT_TIER_METAFIELDS_QUERY}
          query ProductTierConfigByHandle($handle: String!) {
            productByHandle(handle: $handle) {
              ...ProductTierMetafields
            }
          }`,
    { variables: isGid ? { id: ref } : { handle: ref } },
  );

  const json = await response.json();
  return isGid ? json.data?.product : json.data?.productByHandle;
}

async function resolveProductId(admin: AdminGraphql, ref: string): Promise<string | null> {
  const isGid = ref.startsWith("gid://");
  const response = await admin.graphql(
    isGid
      ? `#graphql
          query ResolveProductById($id: ID!) {
            product(id: $id) {
              id
            }
          }`
      : `#graphql
          query ResolveProductByHandle($handle: String!) {
            productByHandle(handle: $handle) {
              id
            }
          }`,
    { variables: isGid ? { id: ref } : { handle: ref } },
  );

  const json = await response.json();
  const product = isGid ? json.data?.product : json.data?.productByHandle;
  return product?.id ?? null;
}

async function resolveExistingConfigs(
  admin: AdminGraphql,
  parsed: Awaited<ReturnType<typeof validateCsvRows>>["parsed"],
) {
  const keys = [...new Set(parsed.map((row) => row.productId || row.productHandle))];
  const existingByProduct = new Map<string, TierConfig | null>();

  for (const key of keys) {
    const product = await fetchProductWithTiers(admin, key);
    if (!product) {
      existingByProduct.set(key, null);
      continue;
    }

    const config = resolveTierConfig(
      product.dynamicTiers?.value ?? null,
      product.legacyTiers?.value ?? null,
    );
    existingByProduct.set(key, config);
    if (product.id !== key) {
      existingByProduct.set(product.id, config);
    }
  }

  return existingByProduct;
}

async function resolveProductIds(
  admin: AdminGraphql,
  parsed: Awaited<ReturnType<typeof validateCsvRows>>["parsed"],
) {
  const resolved = new Map<string, string>();

  for (const row of parsed) {
    const key = row.productId || row.productHandle;
    if (resolved.has(key)) {
      continue;
    }

    const productId = await resolveProductId(admin, key);
    if (productId) {
      resolved.set(key, productId);
    }
  }

  return resolved;
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
