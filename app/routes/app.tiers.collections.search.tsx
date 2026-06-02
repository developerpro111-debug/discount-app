import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import {
  TIER_METAFIELD_KEY,
  TIER_METAFIELD_NAMESPACE,
} from "../lib/tier-pricing.constants";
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
      query SearchCollectionsForTiers($query: String!) {
        collections(first: 10, query: $query) {
          nodes {
            id
            title
            handle
            dynamicTiers: metafield(
              namespace: "${TIER_METAFIELD_NAMESPACE}"
              key: "${TIER_METAFIELD_KEY}"
            ) {
              value
            }
          }
        }
      }`,
    {
      variables: {
        query: `title:*${q}*`,
      },
    },
  );

  const json = (await response.json()) as {
    data?: {
      collections?: {
        nodes?: Array<{
          id: string;
          title: string;
          handle: string;
          dynamicTiers?: { value?: string } | null;
        }>;
      };
    };
    errors?: Array<{ message: string }>;
  };

  if (json.errors?.length) {
    return { results: [], error: json.errors[0]?.message };
  }

  const results = (json.data?.collections?.nodes ?? []).map((node) => {
    const config = resolveTierConfig(node.dynamicTiers?.value ?? null);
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
