-- CreateTable
CREATE TABLE "TierImportAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "userEmail" TEXT,
    "userId" TEXT,
    "rowCount" INTEGER NOT NULL,
    "productsUpdated" INTEGER NOT NULL,
    "tiersAdded" INTEGER NOT NULL,
    "tiersRemoved" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
