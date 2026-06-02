export type Tier = {
  min_quantity: number;
  discount_per_unit: number;
};

export type TierConfig = {
  tiers_by_currency: Record<string, Tier[]>;
};
