import type { SimpleTierRow } from "../lib/tier-pricing.shared";
import { emptySimpleTierRow } from "../lib/tier-pricing.shared";

type Props = {
  rows: SimpleTierRow[];
  onChange: (rows: SimpleTierRow[]) => void;
  currencyCode: string;
};

export function TierRepeater({ rows, onChange, currencyCode }: Props) {
  const updateRow = (index: number, field: keyof SimpleTierRow, value: string) => {
    onChange(
      rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  };

  const addRow = () => onChange([...rows, emptySimpleTierRow()]);
  const removeRow = (index: number) => {
    onChange(rows.length <= 1 ? rows : rows.filter((_, i) => i !== index));
  };

  return (
    <s-stack direction="block" gap="base">
      <s-text tone="neutral">
        Discount amounts are per unit in {currencyCode}.
      </s-text>
      {rows.map((row, index) => (
        <s-box
          key={index}
          padding="base"
          borderWidth="base"
          borderRadius="base"
        >
          <s-stack direction="inline" gap="base">
            <label>
              Min quantity
              <input
                type="number"
                min={1}
                value={row.min_quantity}
                onChange={(e) =>
                  updateRow(index, "min_quantity", e.target.value)
                }
                style={{ display: "block", marginTop: "4px", minWidth: "120px" }}
              />
            </label>
            <label>
              Discount (off each)
              <input
                type="number"
                min={0}
                step="0.01"
                value={row.discount_per_unit}
                onChange={(e) =>
                  updateRow(index, "discount_per_unit", e.target.value)
                }
                style={{ display: "block", marginTop: "4px", minWidth: "140px" }}
              />
            </label>
            <s-button type="button" onClick={() => removeRow(index)}>
              Remove tier
            </s-button>
          </s-stack>
        </s-box>
      ))}
      <s-button type="button" onClick={addRow}>
        Add tier row
      </s-button>
    </s-stack>
  );
}
