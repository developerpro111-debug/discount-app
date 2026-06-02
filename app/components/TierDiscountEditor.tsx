import { useState } from "react";
import { Form } from "react-router";
import type {
  TargetType,
  TierDiscountAssignment,
  TierDiscountRule,
  TierTarget,
} from "../lib/tier-discount.types";
import {
  defaultSimpleTierRows,
  type SimpleTierRow,
} from "../lib/tier-pricing.shared";
import { assignmentFromRule } from "../lib/tier-discount.shared";
import { TargetResourcePicker } from "./TargetResourcePicker";
import { TierRepeater } from "./TierRepeater";
import { TierPricingTable } from "./TierPricingTable";

type AssignmentState = {
  clientId: string;
  ruleId?: string;
  targetType: TargetType;
  targets: TierTarget[];
  tiers: SimpleTierRow[];
};

type Props = {
  currencyCode: string;
  existingRules: TierDiscountRule[];
};

function newAssignment(): AssignmentState {
  return {
    clientId: crypto.randomUUID(),
    targetType: "product",
    targets: [],
    tiers: defaultSimpleTierRows(),
  };
}

function assignmentFromExistingRule(rule: TierDiscountRule): AssignmentState {
  const base = assignmentFromRule(rule);
  return {
    clientId: rule.id,
    ruleId: rule.id,
    targetType: base.targetType,
    targets: base.targets,
    tiers: base.tiers,
  };
}

export function TierDiscountEditor({ currencyCode, existingRules }: Props) {
  const [assignments, setAssignments] = useState<AssignmentState[]>([
    newAssignment(),
  ]);

  const updateAssignment = (
    clientId: string,
    patch: Partial<AssignmentState>,
  ) => {
    setAssignments((current) =>
      current.map((item) =>
        item.clientId === clientId ? { ...item, ...patch } : item,
      ),
    );
  };

  const addAssignment = () => {
    setAssignments((current) => [...current, newAssignment()]);
  };

  const removeAssignment = (clientId: string) => {
    setAssignments((current) =>
      current.length <= 1
        ? current
        : current.filter((item) => item.clientId !== clientId),
    );
  };

  const loadRuleForEdit = (rule: TierDiscountRule) => {
    setAssignments((current) => {
      const without = current.filter((a) => a.clientId !== rule.id);
      return [assignmentFromExistingRule(rule), ...without];
    });
  };

  const payload: TierDiscountAssignment[] = assignments.map((a) => ({
    ruleId: a.ruleId,
    targetType: a.targetType,
    targets: a.targets,
    tiers: a.tiers,
  }));

  return (
    <s-stack direction="block" gap="base">
      <Form method="post">
        <input type="hidden" name="intent" value="save-tier-rules" />
        <input
          type="hidden"
          name="assignmentsJson"
          value={JSON.stringify(payload)}
        />

        <s-stack direction="block" gap="base">
          {assignments.map((assignment, index) => (
            <s-box
              key={assignment.clientId}
              padding="base"
              borderWidth="base"
              borderRadius="base"
            >
              <s-stack direction="block" gap="base">
                <s-heading>
                  Tier discount {assignments.length > 1 ? index + 1 : ""}
                </s-heading>

                <fieldset style={{ border: "none", margin: 0, padding: 0 }}>
                  <legend style={{ fontWeight: 600, marginBottom: "8px" }}>
                    Tier discount for
                  </legend>
                  <s-stack direction="inline" gap="base">
                    <label style={{ display: "flex", gap: "6px" }}>
                      <input
                        type="radio"
                        name={`targetType-${assignment.clientId}`}
                        checked={assignment.targetType === "product"}
                        onChange={() =>
                          updateAssignment(assignment.clientId, {
                            targetType: "product",
                            targets: [],
                          })
                        }
                      />
                      Select product(s)
                    </label>
                    <label style={{ display: "flex", gap: "6px" }}>
                      <input
                        type="radio"
                        name={`targetType-${assignment.clientId}`}
                        checked={assignment.targetType === "collection"}
                        onChange={() =>
                          updateAssignment(assignment.clientId, {
                            targetType: "collection",
                            targets: [],
                          })
                        }
                      />
                      Select collection(s)
                    </label>
                  </s-stack>
                </fieldset>

                {assignment.targetType === "product" ? (
                  <TargetResourcePicker
                    targetType="product"
                    selected={assignment.targets}
                    onChange={(targets) =>
                      updateAssignment(assignment.clientId, { targets })
                    }
                    searchPath="/app/tiers/search"
                    placeholder="Search products to add…"
                  />
                ) : (
                  <TargetResourcePicker
                    targetType="collection"
                    selected={assignment.targets}
                    onChange={(targets) =>
                      updateAssignment(assignment.clientId, { targets })
                    }
                    searchPath="/app/tiers/collections/search"
                    placeholder="Search collections to add…"
                  />
                )}

                <s-heading>Tier rows</s-heading>
                <TierRepeater
                  rows={assignment.tiers}
                  onChange={(tiers) =>
                    updateAssignment(assignment.clientId, { tiers })
                  }
                  currencyCode={currencyCode}
                />

                {assignments.length > 1 && (
                  <s-button
                    type="button"
                    tone="critical"
                    onClick={() => removeAssignment(assignment.clientId)}
                  >
                    Remove this tier discount
                  </s-button>
                )}
              </s-stack>
            </s-box>
          ))}

          <s-stack direction="inline" gap="base">
            <s-button type="button" onClick={addAssignment}>
              Add another tier discount
            </s-button>
            <s-button type="submit" variant="primary">
              Save tier discounts
            </s-button>
          </s-stack>
        </s-stack>
      </Form>

      {existingRules.length > 0 && (
        <s-section heading="Saved tier discounts">
          <s-stack direction="block" gap="base">
            {existingRules.map((rule) => (
              <s-box
                key={rule.id}
                padding="base"
                borderWidth="base"
                borderRadius="base"
              >
                <s-stack direction="block" gap="base">
                  <s-paragraph>
                    <strong>
                      {rule.targetType === "product"
                        ? "Products"
                        : "Collections"}
                    </strong>
                    :{" "}
                    {rule.targets.map((t) => t.title).join(", ")}
                  </s-paragraph>
                  <TierPricingTable config={rule.config} />
                  <s-stack direction="inline" gap="base">
                    <s-button type="button" onClick={() => loadRuleForEdit(rule)}>
                      Edit in form
                    </s-button>
                    <Form method="post">
                      <input type="hidden" name="intent" value="delete-rule" />
                      <input type="hidden" name="ruleId" value={rule.id} />
                      <s-button type="submit" tone="critical">
                        Delete
                      </s-button>
                    </Form>
                  </s-stack>
                </s-stack>
              </s-box>
            ))}
          </s-stack>
        </s-section>
      )}
    </s-stack>
  );
}
