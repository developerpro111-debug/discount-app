import type { TierDiscountRule } from "./tier-discount.types";

export type TiersLoaderData = {
  currencyCode: string;
  rules: TierDiscountRule[];
  audits: Array<{
    id: string;
    createdAt: string;
    userEmail: string | null;
    productsUpdated: number;
    tiersAdded: number;
    tiersRemoved: number;
    rowCount: number;
  }>;
  discountStatus: string | null;
};

export type TiersActionData =
  | {
      ok: true;
      message: string;
      preview?: {
        productsToUpdate: number;
        tiersToAdd: number;
        tiersToRemove: number;
        validRows: number;
        errorCount: number;
      };
      errors?: Array<{ rowNumber: number; message: string }>;
    }
  | {
      ok: false;
      message: string;
      errors?: Array<{ rowNumber: number; message: string }>;
    };
