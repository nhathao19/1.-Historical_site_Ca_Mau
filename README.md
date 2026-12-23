# 1.-Historical_site_Ca_Mau

Application foundation for the approved Next.js modular monolith. The starter
page is only a placeholder; learner and admin experiences are not implemented.

## Local development

Use Node.js 22.13 or newer and npm:

```bash
npm install
npm run dev
```

Available commands:

- `npm run dev` — start the development server.
- `npm run build` — create a production build.
- `npm run start` — serve a production build.
- `npm run lint` — run ESLint.
- `npm run typecheck` — check TypeScript types.

## Structure

- `src/app` — Next.js App Router shell and global styles.
- `src/modules` — boundaries for auth, communes, sites, and media.
- `src/server/persistence` — future server-side Prisma/repository boundary.
- `src/server/media-storage` — future R2 adapter boundary.
- `components.json` — shadcn/ui generator configuration; no UI components are
  installed in this foundation task.

## Scope of this foundation

This task establishes the application shell, TypeScript/ESLint/Tailwind setup,
and module boundaries. It does not add a database schema or migration, database
connection, business API, admin authentication, map, media upload, or a complete
interface. Implement those against the approved documents in their assigned
tasks.
