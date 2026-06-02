import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { PRODUCT_TIER_METAFIELDS_QUERY } from "../lib/tier-pricing.server";
import { resolveTierConfig } from "../lib/tier-pricing.shared";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() ?? "";

  if (q.length < 2) {
    return { results: [] };
  }

  const response = await admin.graphql(
    `#graphql
      ${PRODUCT_TIER_METAFIELDS_QUERY}
      query SearchProductsForTiers($query: String!) {
        products(first: 10, query: $query) {
          nodes {
            ...ProductTierMetafields
          }
        }
      }`,
    {
      variables: {
        query: `title:*${q}* OR handle:*${q}*`,
      },
    },
  );

  const json = (await response.json()) as {
    data?: {
      products?: {
        nodes?: Array<{
          id: string;
          title: string;
          handle: string;
          dynamicTiers?: { value?: string } | null;
          legacyTiers?: { value?: string } | null;
        }>;
      };
    };
    errors?: Array<{ message: string }>;
  };

  if (json.errors?.length) {
    return { results: [], error: json.errors[0]?.message };
  }

  const results = (json.data?.products?.nodes ?? []).map((node) => {
    const config = resolveTierConfig(
      node.dynamicTiers?.value ?? null,
      node.legacyTiers?.value ?? null,
    );
    const tierCount = config
      ? Object.values(config.tiers_by_currency).reduce(
          (sum, tiers) => sum + tiers.length,
          0,
        )
      : 0;

    return {
      id: node.id,
      title: node.title,
      handle: node.handle,
      tierCount,
    };
  });

  return { results };
};
