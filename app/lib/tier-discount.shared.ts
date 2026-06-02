import type {
  TierDiscountAssignment,
  TierDiscountRule,
} from "./tier-discount.types";
import { configToSimpleTierRows } from "./tier-pricing.shared";

export function assignmentFromRule(rule: TierDiscountRule): TierDiscountAssignment {
  return {
    targetType: rule.targetType,
    targets: rule.targets,
    tiers: configToSimpleTierRows(rule.config),
  };
}
