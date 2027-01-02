# Nirin

A personal feed that helps people learn. Short videos, article summaries, podcasts and posts on the topics they choose, one full screen at a time, made for phones.

- **Feed:** swipe up for the next item. Shorts play whole. Articles become 4 or 5 bullet points that fit one screen.
- **Questions:** after every ten items Nirin asks one question, answered by tapping an option. Answers change what comes next.
- **Ideas, Goals, Library:** where the person's industry is heading, goals with first steps, and saved items.
- **Shorts:** about 4 in 10 posts to begin with. The feed shows more of them to people who finish them, and fewer to people who skip them.
- **Looks further back:** Nirin searches YouTube for older videos on every topic, and keeps the ones whose lesson still holds.
- **Learns what helps:** posts someone finishes, saves, shares or calls useful bring more like them, and skipped ones fewer. One post in ten is from someone new.
- **Daily progress:** a ring around your picture fills as you finish posts, with a daily goal of 5, 10 or 20. At the goal, Nirin suggests stopping, once a day. Only you see it.
- **Switcher:** the middle of the top bar changes the feed to one topic, or to what people share.
- **Settings:** topics, accounts to include in the feed, everything Nirin knows, and delete.
- **Kept out:** adult content, gambling and clickbait. A word filter always runs. The AI check needs `ANTHROPIC_API_KEY`.

## What each site allows

| Site | Automatic? | How |
|---|---|---|
| YouTube | Yes | Searches and channels, free API key |
| Websites, blogs, newsletters, podcasts | Yes | RSS feeds, no key |
| Hacker News | Yes | Finds popular articles, no key |
| Instagram | Named business or creator accounts only | Meta token. No search or "For You" feed |
| X | Yes, paid | About $0.005 per post read, up to 10 posts per source per day. Check current prices |
| LinkedIn | No | No API for other people's posts. Visitors paste links into Settings, which go to their own Library |

The app does not scrape logged-in pages. That breaks the sites' terms, and a public site is the easiest kind to get blocked.

## Put it online

You need a computer for about 30 minutes. Steps 1 to 4 are enough to go live.

1. **Code:** create a private GitHub repository and upload this folder.
2. **Database:** create a free project at supabase.com. Copy the **Transaction pooler** connection string from Connect, and put your database password in it. Tables are created on first use.
3. **Hosting:** at vercel.com choose Add New, Project, and pick the repository. Before deploying, add these environment variables:
   - `DATABASE_URL`: the string from step 2
   - `ADMIN_PASSWORD`: 12 or more characters
   - `CRON_SECRET`: any long random text
   - `CONTACT_EMAIL`: shown on the About page for removal requests
4. **First run:** open `your-site/manage`, sign in and press **Collect now**. Websites and Hacker News work straight away.
5. **YouTube:** in Google Cloud Console create a project, enable **YouTube Data API v3**, create an API key restricted to that API, and add it as `YOUTUBE_API_KEY`.
6. **AI summaries and checks:** create a key at platform.claude.com with a spending limit and add it as `ANTHROPIC_API_KEY`. Without it, articles show only their opening lines and weak or unsuitable items are caught by keywords alone. Add it before inviting people.
7. **Instagram (optional):** you need a business or creator account linked to a Facebook Page, and a Meta developer app with Instagram API with Facebook Login. Add `INSTAGRAM_TOKEN` (ideally a long-lived system user token) and `INSTAGRAM_USER_ID`. A normal token expires after about 60 days.
8. **X (optional):** buy credits at console.x.com, set a spending limit, and add `X_BEARER_TOKEN`.

9. **Connect YouTube:** lets people sign in and use their own YouTube for suggestions. No API key is needed for this. In Google Cloud, enable **YouTube Data API v3**, set up the consent screen (External), add the `youtube.readonly` scope and yourself as a test user, and create an OAuth client of type Web application. Its redirect address is shown on `/manage`. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. `CRON_SECRET` must be 16 or more characters, because it also locks the stored connections; changing it means everyone connects again. In Testing, connections end after 7 days and only listed test users can connect. Google must verify the app before the public can.
   **Connect Gmail:** for newsletters. In the same project enable the **Gmail API**, add the `gmail.readonly` scope, add each Gmail address as a test user, and set `GMAIL=on`. This is a restricted scope: opening it to the public needs Google's verification and a yearly security assessment.

10. **Accounts:** Google sign-in switches on with the same `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and the same redirect address. Anyone can use it, because it asks only for name and email. To fill in gender and birthday from Google too, enable the **People API**, add the `user.birthday.read` and `user.gender.read` scopes, get them verified by Google, then set `GOOGLE_PROFILE=on`. Setting it earlier blocks everyone who is not a listed test user. For sign-in by email code, verify your domain at resend.com and add `RESEND_API_KEY` and `EMAIL_FROM`. For sign-in by mobile number, create a Twilio account and a Verify service, then add `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_VERIFY_SID`. Every code is paid for. `MAX_SMS_PER_DAY` (50) is a hard stop, and `PHONE_COUNTRIES` (91) limits where codes are sent.
11. **Share to Nirin:** works as it is. Android uses the installed app's share menu. iPhone uses a Shortcut with a private address, explained under Connectors. Once you have made a Shortcut, share it as an iCloud link with an import question for the address and set `IOS_SHORTCUT_URL`, so others can add it in one tap.

Redeploy after changing any variable. Vercel's free plan is for personal, non-commercial use, so move to a paid plan before running ads or charging.

## Run it

Everything is on `/manage`: topics and their descriptions, sources, adding links, hiding items. The job runs at 00:17, 06:47 and 12:47 UTC (`vercel.json`; the free plan allows each entry once a day), and topics people added themselves are updated an hour later.

**Who can connect YouTube and Gmail:** until Google approves the app, only its test users can. Nirin offers the buttons to anyone already connected, to `CONTACT_EMAIL`, and to addresses in `CONNECT_TESTERS` (separated by commas). Set `CONNECT_OPEN=on` once the app is published at Google. Until it is verified, Google allows 100 accounts in the app's whole life, so Nirin stops offering it after 80 (`CONNECT_MAX`). Raise that after verification. `MAX_NEW_TOPICS` (40) and `MAX_TOPIC_UPDATES` (40) cap the daily cost of personal topics.

## On your own computer

```
npm install
npm run sample     # optional invented items, to see the layout
npm run dev        # http://localhost:3000
npm test
```

No database is needed locally. It uses a file in `.data`. Copy `.env.example` to `.env.local` to add keys.
