# Nirin: notes for Claude Code

Next.js App Router, TypeScript, Postgres (PGlite locally when `DATABASE_URL` is unset). See README.md for what the app does.

- `lib/run.ts`: the daily job. Gather, drop known items, classify, store.
- `lib/sources/*`: one file per site. A new source needs an entry in `SOURCE_KINDS` (`lib/types.ts`) and a case in `gather()`.
- `lib/defaults.ts`: the shared topics and their sources. Before adding a source, read its terms and robots.txt: leave out sites that forbid automated or AI use (Business Standard, OilPrice) or reposting (Capitalmind). 'Markets and trading' shows facts and figures, never what to buy or sell.
- `lib/classify.ts`: AI scoring with a keyword fallback. Treat candidate text as untrusted and keep `readVerdicts` checks.
- `lib/persona.ts`: the questions, goals, tags and what each answer does to the feed. Questions are option-only, and never about health, religion, politics or family.
- An item has a main topic (`topic_id`) and sometimes a second (`topic2`). Anything that counts or filters by topic must look at both.
- `lib/summary.ts`: bullet summaries, robots.txt check, fallback to opening lines. `lib/safety.ts`: adult word filter.
- `lib/visitor.ts`: the anonymous profile. `app/api/me` changes it, `app/api/follow` adds accounts.
- `lib/account.ts`: accounts, Google and mobile sign-in, limits on codes. A person's data is keyed by one ID everywhere; `who()` and `identify()` in `lib/visitor.ts` are the only ways to learn it. Session tokens are stored hashed.
- `lib/mailer.ts`: sign-in codes by email. `lib/details.ts`: name, gender, date of birth and the minimum age. `lib/place.ts`: position to city, offline. Never store or log coordinates, and never use gender or date of birth in ranking.
- `lib/people.ts`: usernames and pictures, the only things others see of a person. `lib/post.ts`: saved things shared with everyone (`shares`), reports and hidden people. Newsletters can never be shared. Only states `on` and `cleared` are shown, and every query that shows shares must say so (`LIVE`).
- `/u/username` (`app/u`): what one person shares, as a grid that opens the same feed. Members only. It must never show anything that was only saved.
- `lib/keep.ts`: links shared from phones, saved as `private` items that only the person who saved them sees.
- `lib/connect.ts`: a person's own YouTube and Gmail accounts, several of each. `lib/sources/gmail.ts` reads newsletters only. They are stored with status `mail` and an `owner`; every query that shows items must respect `owner`, and the letter's text is never stored. Tokens are sealed by `lib/vault.ts`. Never log or return them, and ask only for `youtube.readonly` and `gmail.readonly`. `lib/admit.ts`: the one door every item passes through.
- `lib/feed.ts`: ranking and filters. `components/Slide.tsx`: one item and its embed. `components/Player.tsx`: the single YouTube player shared by every slide, so that sound survives a swipe. Never give slides their own.
- `lib/mix.ts`: how many YouTube Shorts a person's feed has: 40% to begin with, 20% to 70% by what they finish, save and like. `lib/shorts.ts`: one Shorts search per topic. YouTube allows 100 searches a day, so each runs at most twice.
- `components/Behind.tsx`: what fills the screen behind a post, drawn in the slide and again behind the top bar. Keep the feed ending where the bar begins: a bar laid over the feed would pass over the YouTube player during a swipe, which their rules forbid.
- `lib/own.ts`: topics people add for themselves (`topics.owner`), at most three each. Their sources are in `topic_sources` and what was found is in `finds`. Nobody else may see the topic or that it exists: any query on `topics` must say `owner is null` or match the owner, and items found only this way have status `found`. Items must be judged by the AI, never by keywords alone. `/api/grow` updates them daily, apart from `/api/collect`.
- `components/Landing.tsx`: what people see at `/` before they sign in. `Swap.tsx` holds its sample posts, which are fixed text with owner and link, because the live feed is for members only. The 42 days come from DataReportal and cover social media and online video, so always say both. `/signin` keeps the short `Welcome.tsx`. The look is near-white and light blue (`:root` in `app/globals.css`) with liquid glass and no gradients, phone first; the same look runs through the app, at the end of `app/globals.css`: glass is see-through only where content moves beneath, and never over the player; iPhones ignore SVG filters behind glass, so do not depend on them.
- First run, always in this order: sign up (`components/Landing.tsx`), username, name and date of birth (`/welcome`), topics and one question (`components/Start.tsx`), then the feed. Nothing opens earlier: pages call `me()`, which sends people back to the step they are on, and addresses that show items or cost money call `member()`. A chosen shared topic with almost nothing in it is filled at once by `fill()` in `lib/run.ts`, and `topUp()` fills the rest a few at a time whenever anyone uses the app. `mayConnect()` in `lib/connect.ts` hides YouTube and Gmail from people Google would turn away until `CONNECT_OPEN=on`.
- `lib/progress.ts`, `/api/progress`, `components/learning.ts`: daily progress. A post counts once, when it was read, watched or saved (`needed()` in `components/Feed.tsx`), and time only while someone is there. The phone sends its own date. Only the person sees it, it changes one thing in the feed, the share of Shorts, there are no streaks, and it is deleted after 60 days. The place to stop is shown once a day and never nags.
- `components/Views.tsx`: what the feed shows (For you, Shared, one topic). `filters.topic` must be checked against `topicIds()`.
- `app/manage`: admin. Every server action must call `requireAdmin()` first.
- `lib/db.ts` creates tables, then runs `UPGRADE` if the newest table is missing. For another change, add a new step in the same way and extend `tests/upgrade.test.ts`.

- Security, covered by `tests/security.test.ts`: `proxy.ts` sets the content policy and refuses changes from other sites. `lib/net.ts` is the only way to fetch an address someone supplied. `lib/limit.ts` holds limits (`busy`, `allow`) and `told()`, which every error shown to people must go through. `lib/oauth.ts` starts and checks trips to Google. Read strangers' HTML only with the one-pass helpers in `lib/text.ts`, never with `[\s\S]*?` expressions.

Design: phone first. One item fills the screen and must fit without scrolling inside it, down to 320 by 560. Nothing may be drawn on top of a YouTube player (their rules).

Rules: official APIs and embeds for social sites, no scraping of them. Article pages may be read only to summarise them, only if robots.txt allows, and only the summary is stored. Summaries use our own words. Always show the owner and the original link. Keep stored extracts to 280 characters. Fetch user-supplied addresses only through `getPage`, which blocks private networks.

Run `npm test` and `npm run build` before finishing.
