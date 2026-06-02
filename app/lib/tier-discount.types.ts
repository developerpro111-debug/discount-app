import type { TierConfig } from "./tier-pricing.types";

export type TargetType = "product" | "collection";

export type TierTarget = {
  id: string;
  title: string;
  handle?: string;
};

import type { SimpleTierRow } from "./tier-pricing.shared";

export type TierDiscountAssignment = {
  /** When set, replaces an existing saved rule instead of creating a duplicate. */
  ruleId?: string;
  targetType: TargetType;
  targets: TierTarget[];
  tiers: SimpleTierRow[];
};

export type TierDiscountRule = {
  id: string;
  targetType: TargetType;
  targets: TierTarget[];
  config: TierConfig;
  updatedAt: string;
};

export type TierDiscountRegistry = {
  rules: TierDiscountRule[];
};
