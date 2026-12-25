CREATE TABLE "TraditionArticle" (
    "id" UUID PRIMARY KEY,
    "slug" VARCHAR(240) NOT NULL UNIQUE,
    "title" VARCHAR(240) NOT NULL,
    "lead" TEXT NOT NULL,
    "sources" TEXT[] NOT NULL,
    "article" JSONB NOT NULL,
    "milestones" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "deletedAt" TIMESTAMPTZ(6)
);

-- Existing media remain site-owned. Never allow an orphan or a dual owner.
ALTER TABLE "SiteMedia"
    ADD COLUMN "traditionId" UUID REFERENCES "TraditionArticle"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ALTER COLUMN "siteId" DROP NOT NULL,
    ADD CONSTRAINT "SiteMedia_exact_owner" CHECK (num_nonnulls("siteId", "traditionId") = 1);
CREATE INDEX "SiteMedia_traditionId_status_displayOrder_idx" ON "SiteMedia"("traditionId","status","displayOrder");
