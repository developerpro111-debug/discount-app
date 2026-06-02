import { useEffect } from "react";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { TierDiscountEditor } from "./TierDiscountEditor";
import { TIER_METAFIELD_LABEL } from "../lib/tier-pricing.constants";
import type { TiersActionData, TiersLoaderData } from "../lib/tiers-page.types";

export default function TierPricingPage() {
  const { currencyCode, rules, audits, discountStatus } =
    useLoaderData<TiersLoaderData>();
  const actionData = useActionData<TiersActionData>();
  const navigation = useNavigation();
  const shopify = useAppBridge();
  const isSubmitting = navigation.state === "submitting";

  useEffect(() => {
    if (actionData?.message) {
      shopify.toast.show(actionData.message);
    }
  }, [actionData?.message, shopify]);

  return (
    <s-page heading={TIER_METAFIELD_LABEL}>
      <s-section heading="Automatic discount">
        <s-paragraph>{discountStatus}</s-paragraph>
        <s-paragraph>
          Create quantity-based tier discounts for multiple products or
          collections. Collection tiers apply to every product currently in that
          collection.
        </s-paragraph>
      </s-section>

      <s-section heading="Tier discounts">
        <TierDiscountEditor currencyCode={currencyCode} existingRules={rules} />
      </s-section>

      <s-section heading="CSV import / export">
        <s-paragraph>
          Bulk update product-level tiers with a CSV (one row per product per
          tier).
        </s-paragraph>
        <Form method="post">
          <input type="hidden" name="intent" value="export" />
          <s-button type="submit" variant="secondary">
            Export CSV
          </s-button>
        </Form>
      </s-section>

      {actionData?.errors && actionData.errors.length > 0 && (
        <s-section heading="Errors">
          <pre style={{ margin: 0, whiteSpace: "pre-wrap" }}>
            {JSON.stringify(actionData.errors, null, 2)}
          </pre>
        </s-section>
      )}

      <s-section heading="Import history">
        <s-stack direction="block" gap="base">
          {audits.map((audit) => (
            <s-box
              key={audit.id}
              padding="base"
              borderWidth="base"
              borderRadius="base"
            >
              <s-paragraph>
                {new Date(audit.createdAt).toLocaleString()} ·{" "}
                {audit.productsUpdated} products · {audit.rowCount} rows
              </s-paragraph>
            </s-box>
          ))}
          {!audits.length && <s-paragraph>No imports recorded yet.</s-paragraph>}
        </s-stack>
      </s-section>

      {isSubmitting && (
        <s-paragraph>Saving…</s-paragraph>
      )}
    </s-page>
  );
}
