# A-16: Stitch fidelity integration

Approved source: project Bảo Tàng Số Cà Mau (Google Stitch), exported on 2026-12-25. Six screens, code.html and screen.png for each; canonical design rules in STITCH-DESIGN-ORIGINAL.md. Prototype HTML and mock illustrations are reference only, not runtime content. The existing API, database, media and authentication remain the source of truth. Build is local; do not deploy production or introduce paid services.

- A-16.1: shell + map (Anti). Direct conversion from screen 1, left-side catalogue, right map; real map geometry/labels and controls remain unchanged.
- A-16.2: Admin (Codex). Direct conversion from screen 5, preserve auth and all editor, CRUD and media actions.
- A-16.3: search (screen 4). Debounced autocomplete using existing public search endpoint, after 2 valid characters; IME-safe, max 6 suggestions, keyboard navigation, Escape, stale response guard, no external network. Enter retains full search; filters driven by actual public data only, no mock themes or counts. Search results use real approved metadata and media where available, placeholder otherwise. Sidebar filters and quick suggestions match Stitch.
- A-16.4: collection (screen 2) and editorial reader (screen 3), precise source layout with actual verified articles, biography, timeline, gallery, sources and image fallback.
- A-16.5: tradition (screen 6), historical educational information only, preserve existing approved content and editing flow, no invented material or locations.
- Gate: code review, unit/lint/typecheck, full synthetic Playwright, isolated test DB admin/auth CRUD and media, compare visual screenshots at 1440/1280/390/320, local build, then updated GitHub repo and fresh local demo. DUKE executes QA; coder agents only code/test source.

Original archive SHA-256: B9586793A8F56B325EB90BC6457A243AC60F5DA38D94A046BED0C888CDEA0988