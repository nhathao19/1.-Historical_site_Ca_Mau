# A-03 — Handover status (continuation)

## Completed in this continuation

- Confirmed checkout `D:\Historical site Ca Mau\1.-historical_site_ca_mau`, branch `feature/a-02-app-foundation`; before work it was clean except previously prepared `public/` assets from A-03. No branch switch or push.
- Verified the source file hash against PM manifest before reading: `13d95d5d63366ac6d527adcbe2b681255b608a772df5d93eda8fecabaec8c2b1`.
- Produced `public/geo/ca-mau-2026.10.8-v1.geojson`: 64 features, 88 parts, exactly 4 consecutive duplicate coordinates removed and ring orientation normalized. Output SHA-256 `94387c3e833a9eec2193f5c60c3824597e891b276502c26a958a3880891a374a` (1,351,486 bytes).
- Bundled `public/geo/LICENSE-thanglequoc.txt` and `public/geo/manifest.json`; manifest now contains `licenseURL` for CC BY 4.0.
- Updated `D:\New folder\architecture.md` at sections 1, 3.2 and 7 to remove GIS.vn and reflect the approved source/version/key/license.

## Not completed / blockers

- No Prisma schema, migration, or idempotent importer has been added in this continuation. Checkout `package.json` has no Prisma, PostgreSQL driver, or MapLibre dependency and no schema/migrations.
- No PostgreSQL service was detected via the available service query; Docker is not installed/available. A safe isolated PostgreSQL test environment was therefore not available. No DB migration/upsert has been run, and ID/relation preservation across two runs is unverified.
- No MapLibre runtime dependency or map view exists in this A-02 scaffold. No browser render test, multi-part selection check, or local GeoJSON loading test was run.
- PM acceptance notes assert 64/64 official code/name matches and coordinate equivalence of all 88 parts. This continuation did not independently rerun those checks against the CSV; it verified source hash and output counts/transformation only.

## Required next work

1. Add the Prisma PostgreSQL models and initial migration from the approved SA design; keep this separate from A-04 auth behavior if desired, while modeling the approved admin/session structures.
2. Add a local importer that checks snapshot version, checksum, exact 64 source codes and CSV parity before a transaction. Upsert on sourceCode, update name/province/boundaryVersion/isActive while preserving UUID and Site.communeId; fail on duplicate or unexpected code set.
3. Provide a documented local command. Start an isolated PostgreSQL test DB, apply migration, insert a sample site relation, run importer twice, and assert 64 rows with stable IDs and unchanged Site.communeId.
4. Add MapLibre and a minimal internal map verification that loads this versioned asset and demonstrates a multipart commune.
5. Capture actual command output and update this report with verification evidence before PM acceptance.
