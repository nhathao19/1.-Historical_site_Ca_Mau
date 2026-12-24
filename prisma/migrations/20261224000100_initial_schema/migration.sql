BEGIN;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "MediaType" AS ENUM ('IMAGE', 'VIDEO');

-- CreateEnum
CREATE TYPE "MediaStatus" AS ENUM ('PENDING', 'READY', 'FAILED', 'DELETING');

-- CreateTable
CREATE TABLE "Admin" (
    "id" TEXT NOT NULL,
    "username" VARCHAR(100) NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "passwordChangedAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Admin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminSession" (
    "id" UUID NOT NULL,
    "adminId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "revokedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Commune" (
    "id" UUID NOT NULL,
    "sourceCode" VARCHAR(100) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "slug" VARCHAR(220) NOT NULL,
    "provinceName" VARCHAR(200) NOT NULL,
    "boundaryVersion" VARCHAR(100) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Commune_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Site" (
    "id" UUID NOT NULL,
    "communeId" UUID NOT NULL,
    "slug" VARCHAR(240) NOT NULL,
    "name" VARCHAR(240) NOT NULL,
    "introduction" TEXT,
    "address" TEXT,
    "educationalValue" TEXT,
    "deletedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Site_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteMilestone" (
    "id" UUID NOT NULL,
    "siteId" UUID NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "dateLabel" VARCHAR(80),
    "title" VARCHAR(240) NOT NULL,
    "description" TEXT,

    CONSTRAINT "SiteMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteMedia" (
    "id" UUID NOT NULL,
    "siteId" UUID NOT NULL,
    "objectKey" VARCHAR(512) NOT NULL,
    "mediaType" "MediaType" NOT NULL,
    "mimeType" VARCHAR(150) NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "altText" VARCHAR(500),
    "displayOrder" INTEGER NOT NULL,
    "status" "MediaStatus" NOT NULL,
    "cleanupAttemptCount" INTEGER NOT NULL DEFAULT 0,
    "lastStorageError" TEXT,
    "deletionRequestedAt" TIMESTAMPTZ(6),
    "objectDeletedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "SiteMedia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Admin_username_key" ON "Admin"("username");

-- CreateIndex
CREATE UNIQUE INDEX "AdminSession_tokenHash_key" ON "AdminSession"("tokenHash");

-- CreateIndex
CREATE INDEX "AdminSession_adminId_expiresAt_idx" ON "AdminSession"("adminId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Commune_sourceCode_key" ON "Commune"("sourceCode");

-- CreateIndex
CREATE UNIQUE INDEX "Commune_slug_key" ON "Commune"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Site_slug_key" ON "Site"("slug");

-- CreateIndex
CREATE INDEX "Site_communeId_deletedAt_name_idx" ON "Site"("communeId", "deletedAt", "name");

-- CreateIndex
CREATE UNIQUE INDEX "SiteMilestone_siteId_sortOrder_key" ON "SiteMilestone"("siteId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "SiteMedia_objectKey_key" ON "SiteMedia"("objectKey");

-- CreateIndex
CREATE INDEX "SiteMedia_siteId_status_displayOrder_idx" ON "SiteMedia"("siteId", "status", "displayOrder");

-- AddForeignKey
ALTER TABLE "AdminSession" ADD CONSTRAINT "AdminSession_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Site" ADD CONSTRAINT "Site_communeId_fkey" FOREIGN KEY ("communeId") REFERENCES "Commune"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteMilestone" ADD CONSTRAINT "SiteMilestone_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteMedia" ADD CONSTRAINT "SiteMedia_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Admin" ADD CONSTRAINT "Admin_singleton" CHECK ("id" = 'primary');
ALTER TABLE "SiteMilestone" ADD CONSTRAINT "SiteMilestone_sortOrder_check" CHECK ("sortOrder" >= 0);
ALTER TABLE "SiteMedia" ADD CONSTRAINT "SiteMedia_sizeBytes_check" CHECK ("sizeBytes" >= 0);
ALTER TABLE "SiteMedia" ADD CONSTRAINT "SiteMedia_displayOrder_check" CHECK ("displayOrder" >= 0);

COMMIT;
