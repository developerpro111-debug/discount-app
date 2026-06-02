import {
  COLLECTION_TIER_METAFIELD_KEY,
  LEGACY_METAFIELD_KEY,
  LEGACY_METAFIELD_NAMESPACE,
  SHOP_RULES_METAFIELD_KEY,
  TIER_METAFIELD_KEY,
  TIER_METAFIELD_NAMESPACE,
} from "./tier-pricing.constants";
import type { TierConfig } from "./tier-pricing.types";
import type {
  TierDiscountAssignment,
  TierDiscountRegistry,
  TierDiscountRule,
  TierTarget,
} from "./tier-discount.types";
import { parseTierMetafield, simpleTierRowsToConfig } from "./tier-pricing.shared";

export type AdminGraphql = {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
};

const METAFIELDS_SET = `#graphql
  mutation SetTierMetafields($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      userErrors {
        field
        message
      }
    }
  }
`;

const METAFIELDS_DELETE = `#graphql
  mutation DeleteTierMetafields($metafields: [MetafieldIdentifierInput!]!) {
    metafieldsDelete(metafields: $metafields) {
      userErrors {
        field
        message
      }
    }
  }
`;

const SHOP_ID_QUERY = `#graphql
  query ShopId {
    shop {
      id
      currencyCode
    }
  }
`;

const SHOP_RULES_QUERY = `#graphql
  query ShopTierRules {
    shop {
      id
      currencyCode
      rules: metafield(namespace: "${TIER_METAFIELD_NAMESPACE}", key: "${SHOP_RULES_METAFIELD_KEY}") {
        value
      }
    }
  }
`;

const COLLECTION_PRODUCTS_QUERY = `#graphql
  query CollectionProducts($id: ID!, $cursor: String) {
    collection(id: $id) {
      products(first: 100, after: $cursor) {
        nodes {
          id
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`;

export async function getShopContext(admin: AdminGraphql) {
  const response = await admin.graphql(SHOP_ID_QUERY);
  const json = await response.json();
  return {
    shopId: json.data?.shop?.id as string | undefined,
    currencyCode: (json.data?.shop?.currencyCode as string | undefined) ?? "USD",
  };
}

export async function loadTierDiscountRegistry(
  admin: AdminGraphql,
): Promise<{ registry: TierDiscountRegistry; currencyCode: string; shopId: string }> {
  const response = await admin.graphql(SHOP_RULES_QUERY);
  const json = await response.json();
  const shop = json.data?.shop;
  const shopId = shop?.id as string;
  const currencyCode = (shop?.currencyCode as string) ?? "USD";
  const raw = shop?.rules?.value;

  let registry: TierDiscountRegistry = { rules: [] };
  if (raw) {
    try {
      registry = parseRegistryMetafield(JSON.parse(raw));
    } catch {
      registry = { rules: [] };
    }
  }

  return { registry, currencyCode, shopId };
}

export async function saveTierDiscountRegistry(
  admin: AdminGraphql,
  shopId: string,
  registry: TierDiscountRegistry,
): Promise<string[]> {
  const response = await admin.graphql(METAFIELDS_SET, {
    variables: {
      metafields: [
        {
          ownerId: shopId,
          namespace: TIER_METAFIELD_NAMESPACE,
          key: SHOP_RULES_METAFIELD_KEY,
          type: "json",
          value: JSON.stringify(registry),
        },
      ],
    },
  });

  const json = await response.json();
  const userErrors = json.data?.metafieldsSet?.userErrors ?? [];
  return userErrors.map((error: { message: string }) => error.message);
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export async function setOwnerTierConfig(
  admin: AdminGraphql,
  ownerId: string,
  config: TierConfig,
): Promise<string[]> {
  const response = await admin.graphql(METAFIELDS_SET, {
    variables: {
      metafields: [
        {
          ownerId,
          namespace: TIER_METAFIELD_NAMESPACE,
          key: TIER_METAFIELD_KEY,
          type: "json",
          value: JSON.stringify(config),
        },
      ],
    },
  });

  const json = await response.json();
  const userErrors = json.data?.metafieldsSet?.userErrors ?? [];
  return userErrors.map((error: { message: string }) => error.message);
}

export async function setCollectionTierConfig(
  admin: AdminGraphql,
  collectionId: string,
  config: TierConfig,
): Promise<string[]> {
  return setOwnerTierConfig(admin, collectionId, config);
}

export async function setProductTierConfigs(
  admin: AdminGraphql,
  productIds: string[],
  config: TierConfig,
): Promise<string[]> {
  const errors: string[] = [];
  const uniqueIds = [...new Set(productIds)];

  for (const batch of chunk(uniqueIds, 25)) {
    const response = await admin.graphql(METAFIELDS_SET, {
      variables: {
        metafields: batch.map((ownerId) => ({
          ownerId,
          namespace: TIER_METAFIELD_NAMESPACE,
          key: TIER_METAFIELD_KEY,
          type: "json",
          value: JSON.stringify(config),
        })),
      },
    });

    const json = await response.json();
    const userErrors = json.data?.metafieldsSet?.userErrors ?? [];
    errors.push(...userErrors.map((error: { message: string }) => error.message));
  }

  return errors;
}

export async function clearProductTierConfigs(
  admin: AdminGraphql,
  productIds: string[],
): Promise<string[]> {
  const errors: string[] = [];
  const uniqueIds = [...new Set(productIds)];

  for (const ownerId of uniqueIds) {
    const response = await admin.graphql(METAFIELDS_DELETE, {
      variables: {
        metafields: [
          {
            ownerId,
            namespace: TIER_METAFIELD_NAMESPACE,
            key: TIER_METAFIELD_KEY,
          },
          {
            ownerId,
            namespace: LEGACY_METAFIELD_NAMESPACE,
            key: LEGACY_METAFIELD_KEY,
          },
        ],
      },
    });

    const json = await response.json();
    const userErrors = json.data?.metafieldsDelete?.userErrors ?? [];
    errors.push(...userErrors.map((error: { message: string }) => error.message));
  }

  return errors;
}

export async function fetchCollectionProductIds(
  admin: AdminGraphql,
  collectionId: string,
): Promise<string[]> {
  const productIds: string[] = [];
  let cursor: string | null = null;
  let hasNextPage = true;

  while (hasNextPage) {
    const response = await admin.graphql(COLLECTION_PRODUCTS_QUERY, {
      variables: { id: collectionId, cursor },
    });
    const json = await response.json();
    const connection = json.data?.collection?.products;
    if (!connection) {
      break;
    }

    for (const node of connection.nodes ?? []) {
      if (node?.id) {
        productIds.push(node.id);
      }
    }

    hasNextPage = Boolean(connection.pageInfo?.hasNextPage);
    cursor = connection.pageInfo?.endCursor ?? null;
  }

  return productIds;
}

async function clearRuleTargets(
  admin: AdminGraphql,
  rule: TierDiscountRule,
): Promise<string[]> {
  if (rule.targetType === "product") {
    return clearProductTierConfigs(
      admin,
      rule.targets.map((target) => target.id),
    );
  }

  const errors: string[] = [];
  for (const collection of rule.targets) {
    const productIds = await fetchCollectionProductIds(admin, collection.id);
    errors.push(...(await clearProductTierConfigs(admin, productIds)));
    const response = await admin.graphql(METAFIELDS_DELETE, {
      variables: {
        metafields: [
          {
            ownerId: collection.id,
            namespace: TIER_METAFIELD_NAMESPACE,
            key: COLLECTION_TIER_METAFIELD_KEY,
          },
        ],
      },
    });
    const json = await response.json();
    const userErrors = json.data?.metafieldsDelete?.userErrors ?? [];
    errors.push(...userErrors.map((error: { message: string }) => error.message));
  }

  return errors;
}

export async function applyTierDiscountAssignments(
  admin: AdminGraphql,
  shopId: string,
  currencyCode: string,
  assignments: TierDiscountAssignment[],
  existingRegistry: TierDiscountRegistry,
): Promise<{ registry: TierDiscountRegistry; errors: string[]; productsUpdated: number }> {
  const errors: string[] = [];
  let productsUpdated = 0;
  let rules: TierDiscountRule[] = [...existingRegistry.rules];

  for (const assignment of assignments) {
    if (!assignment.targets.length) {
      errors.push("Each tier discount needs at least one product or collection selected");
      continue;
    }

    const { config, errors: tierErrors } = simpleTierRowsToConfig(
      assignment.tiers,
      currencyCode,
    );

    if (tierErrors.length || !config) {
      errors.push(...tierErrors);
      continue;
    }

    if (assignment.ruleId) {
      const existing = rules.find((item) => item.id === assignment.ruleId);
      if (existing) {
        errors.push(...(await clearRuleTargets(admin, existing)));
        rules = rules.filter((item) => item.id !== assignment.ruleId);
      }
    }

    const ruleId = assignment.ruleId ?? crypto.randomUUID();
    const rule: TierDiscountRule = {
      id: ruleId,
      targetType: assignment.targetType,
      targets: assignment.targets,
      config,
      updatedAt: new Date().toISOString(),
    };

    if (assignment.targetType === "product") {
      const productIds = assignment.targets.map((t) => t.id);
      const writeErrors = await setProductTierConfigs(admin, productIds, config);
      errors.push(...writeErrors);
      productsUpdated += productIds.length;
    } else {
      for (const collection of assignment.targets) {
        const collectionErrors = await setCollectionTierConfig(
          admin,
          collection.id,
          config,
        );
        errors.push(...collectionErrors);

        const productIds = await fetchCollectionProductIds(admin, collection.id);
        const productErrors = await setProductTierConfigs(admin, productIds, config);
        errors.push(...productErrors);
        productsUpdated += productIds.length;
      }
    }

    rules.push(rule);
  }

  const registry: TierDiscountRegistry = { rules };
  const registryErrors = await saveTierDiscountRegistry(admin, shopId, registry);
  errors.push(...registryErrors);

  return { registry, errors, productsUpdated };
}

export async function deleteTierDiscountRule(
  admin: AdminGraphql,
  shopId: string,
  ruleId: string,
  registry: TierDiscountRegistry,
): Promise<{ registry: TierDiscountRegistry; errors: string[] }> {
  const rule = registry.rules.find((r) => r.id === ruleId);
  if (!rule) {
    return { registry, errors: ["Rule not found"] };
  }

  const errors = await clearRuleTargets(admin, rule);
  const nextRegistry: TierDiscountRegistry = {
    rules: registry.rules.filter((r) => r.id !== ruleId),
  };
  errors.push(...(await saveTierDiscountRegistry(admin, shopId, nextRegistry)));

  return { registry: nextRegistry, errors };
}

export function parseRegistryMetafield(value: unknown): TierDiscountRegistry {
  if (!value) {
    return { rules: [] };
  }

  if (typeof value === "string") {
    try {
      return parseRegistryMetafield(JSON.parse(value));
    } catch {
      return { rules: [] };
    }
  }

  const record = value as TierDiscountRegistry;
  if (!record.rules || !Array.isArray(record.rules)) {
    return { rules: [] };
  }

  return {
    rules: record.rules.map((rule) => ({
      ...rule,
      config: parseTierMetafield(rule.config) ?? rule.config,
    })),
  };
}
