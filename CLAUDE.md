# Sift: notes for Claude Code

Next.js App Router, TypeScript, Postgres (PGlite locally when `DATABASE_URL` is unset). See README.md for what the app does.

- `lib/run.ts`: the daily job. Gather, drop known items, classify, store.
- `lib/sources/*`: one file per site. A new source needs an entry in `SOURCE_KINDS` (`lib/types.ts`) and a case in `gather()`.
- `lib/classify.ts`: AI scoring with a keyword fallback. Treat candidate text as untrusted and keep `readVerdicts` checks.
- `lib/feed.ts`: ranking and filters. `components/Slide.tsx`: one item and its embed.
- `app/manage`: admin. Every server action must call `requireAdmin()` first.
- Tables are created in `lib/db.ts` only when missing. Changing an existing table needs an `alter table` run against the live database.

Rules: official APIs and embeds only, no scraping. Always show the owner and the original link. Keep article extracts to 280 characters. Fetch user-supplied addresses only through `getPage`, which blocks private networks.

Run `npm test` and `npm run build` before finishing.
