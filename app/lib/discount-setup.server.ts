const DISCOUNT_TITLE = "Quantity tier pricing";
const DISCOUNT_HANDLE = "quantity-tier-pricing";

export async function ensureAutomaticDiscount(admin: {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
}) {
  const existing = await admin.graphql(
    `#graphql
      query QuantityTierDiscounts($query: String!) {
        discountNodes(first: 20, query: $query) {
          nodes {
            id
            discount {
              ... on DiscountAutomaticApp {
                title
                status
              }
            }
          }
        }
      }`,
    { variables: { query: `title:${DISCOUNT_TITLE}` } },
  );

  const existingJson = await existing.json();
  const nodes = existingJson.data?.discountNodes?.nodes ?? [];
  const alreadyExists = nodes.some(
    (node: { discount?: { title?: string } }) =>
      node.discount?.title === DISCOUNT_TITLE,
  );

  if (alreadyExists) {
    return { created: false, title: DISCOUNT_TITLE };
  }

  const functionsResponse = await admin.graphql(
    `#graphql
      query QuantityTierFunction {
        shopifyFunctions(first: 25) {
          nodes {
            id
            title
            apiType
            app {
              title
            }
          }
        }
      }`,
  );

  const functionsJson = await functionsResponse.json();
  const functionNode = functionsJson.data?.shopifyFunctions?.nodes?.find(
    (node: { apiType?: string; title?: string }) =>
      node.apiType === "discount" ||
      node.title?.toLowerCase().includes("quantity tier"),
  );

  if (!functionNode?.id) {
    throw new Error(
      "Quantity tier discount function not found. Deploy the app extension first.",
    );
  }

  const start = new Date().toISOString();
  const createResponse = await admin.graphql(
    `#graphql
      mutation CreateQuantityTierDiscount(
        $automaticAppDiscount: DiscountAutomaticAppInput!
      ) {
        discountAutomaticAppCreate(automaticAppDiscount: $automaticAppDiscount) {
          automaticAppDiscount {
            discountId
            title
            status
          }
          userErrors {
            field
            message
          }
        }
      }`,
    {
      variables: {
        automaticAppDiscount: {
          title: DISCOUNT_TITLE,
          functionId: functionNode.id,
          startsAt: start,
          combinesWith: {
            orderDiscounts: true,
            productDiscounts: true,
            shippingDiscounts: true,
          },
          discountClasses: ["PRODUCT"],
        },
      },
    },
  );

  const createJson = await createResponse.json();
  const userErrors =
    createJson.data?.discountAutomaticAppCreate?.userErrors ?? [];

  if (userErrors.length) {
    throw new Error(userErrors.map((error: { message: string }) => error.message).join(", "));
  }

  return {
    created: true,
    title: DISCOUNT_TITLE,
    handle: DISCOUNT_HANDLE,
    discountId:
      createJson.data?.discountAutomaticAppCreate?.automaticAppDiscount
        ?.discountId,
  };
}
