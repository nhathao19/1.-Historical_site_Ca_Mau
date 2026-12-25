-- Additive migration for optional published historical leadership profiles.
-- Nullable and independent from existing article JSONB.
ALTER TABLE "TraditionArticle"
    ADD COLUMN "historicalProfiles" JSONB;
