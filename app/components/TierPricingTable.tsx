import type { TierConfig } from "../lib/tier-pricing.types";

type Props = {
  config: TierConfig;
};

export function TierPricingTable({ config }: Props) {
  const rows = Object.entries(config.tiers_by_currency).flatMap(
    ([currency, tiers]) =>
      tiers.map((tier) => ({
        currency,
        min_quantity: tier.min_quantity,
        discount_per_unit: tier.discount_per_unit,
      })),
  );

  if (!rows.length) {
    return null;
  }

  return (
    <table
      style={{
        width: "100%",
        borderCollapse: "collapse",
        marginTop: "8px",
        fontSize: "14px",
      }}
    >
      <thead>
        <tr>
          <th style={{ textAlign: "left", padding: "6px 8px" }}>Currency</th>
          <th style={{ textAlign: "left", padding: "6px 8px" }}>Min quantity</th>
          <th style={{ textAlign: "left", padding: "6px 8px" }}>
            Off per unit
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.currency}-${row.min_quantity}`}>
            <td style={{ padding: "6px 8px", borderTop: "1px solid #e1e3e5" }}>
              {row.currency}
            </td>
            <td style={{ padding: "6px 8px", borderTop: "1px solid #e1e3e5" }}>
              {row.min_quantity}+
            </td>
            <td style={{ padding: "6px 8px", borderTop: "1px solid #e1e3e5" }}>
              {row.discount_per_unit}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
