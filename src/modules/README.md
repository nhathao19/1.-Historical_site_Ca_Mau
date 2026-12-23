# Module boundaries

This Next.js application is the approved modular monolith. Feature code belongs
under `src/modules`; route files in `src/app` should compose module interfaces
instead of reaching into database details.

- `auth`: admin identity and server-side session boundary.
- `communes`: commune catalogue and versioned GIS feature matching.
- `sites`: site content and ordered historical milestones.
- `media`: media metadata and lifecycle, separated from the storage adapter.

The directories are intentionally not implemented in A-02. Follow the approved
architecture, database design, and API contract in the later feature tasks.
