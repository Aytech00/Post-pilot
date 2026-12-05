# PostPilot

PostPilot helps you keep a steady presence on **X** and **LinkedIn**. You
describe your voice once, an AI writes drafts in that style, and you review,
schedule and manage them from one queue and calendar.

> **Project status: early development.** Drafting, queue management, scheduling
> and the calendar work. Publishing a post to X/LinkedIn is implemented as an
> API endpoint but has not yet been verified against live accounts, and
> **scheduled posts are not published automatically yet** (there is no
> background worker). See [Status and limitations](#status-and-limitations).

## What it does

1. **Set up your voice.** A short onboarding wizard captures your tone, topics,
   example posts, target platforms and posting frequency.
2. **Generate drafts.** With your own OpenAI API key, PostPilot asks the model
   for posts that imitate your examples, respecting each platform's length rules.
3. **Review and schedule.** Edit, approve, regenerate or delete drafts in the
   queue, auto-schedule them, or place them on the calendar yourself.
4. **Connect accounts.** Link X and LinkedIn with OAuth. Tokens are stored
   encrypted.

**Who it's for:** individual creators, founders and professionals who want to
post consistently without writing every post from scratch.

## Features

| Area | Feature | Status |
|---|---|---|
| Accounts | Sign in with Google | Working |
| Accounts | Email/password | Enabled on the server, **no UI** |
| Onboarding | Style guide wizard (tone, topics, examples, platforms, frequency, custom instructions) | Working |
| AI | Bring-your-own OpenAI key, encrypted at rest; optional OpenAI-compatible base URL | Working |
| AI | Draft generation (1–20 posts, X 280 / LinkedIn 3000 character limits) | Working |
| Queue | Draft / scheduled / published / failed tabs, search, platform filter | Working |
| Queue | Edit, approve, schedule, regenerate, delete | Working |
| Scheduling | Auto-schedule drafts into 9:00 / 13:00 / 17:00 slots in **your** timezone (DST-aware) | Working |
| Calendar | Week and month views of real scheduled posts, in your timezone | Working |
| Calendar | Add post, edit text, quick reschedule (±15 min / ±1 h), delete | Working |
| Integrations | Connect / disconnect X and LinkedIn via OAuth | Working (needs your own developer apps) |
| Settings | Timezone | Working (used by scheduling and calendar) |
| Settings | Posting window, autopilot toggle | Saved but **not used** by any code |
| Publishing | `POST /api/queue/[id]/publish` posts to X or LinkedIn | Implemented, unit-tested with mocks, **not yet verified against live accounts**; no button in the UI |
| Publishing | Automatic publishing at the scheduled time | **Not implemented** |
| Analytics | Engagement or performance tracking | **Not implemented** |

"Working" means the code path exists and type-checks; the app has not been
through a full end-to-end test against live external services.

## Screenshots

Captured from a local instance with a fresh account (no drafts, no connected
accounts), so most screens show their empty states.

**Landing page**

![Landing page](docs/screenshots/01-landing.jpg)

**Setup wizard** — capture your voice in four steps.

![Setup wizard](docs/screenshots/02-setup-wizard.jpg)

**Overview** — stats, recent posts and quick actions.

![Overview](docs/screenshots/03-overview.jpg)

> The Autopilot card is a saved on/off toggle only. Automatic publishing is not
> implemented, so its wording overstates what happens today.

**Content queue** — drafts, scheduled, published and failed tabs with search and filters.

![Content queue](docs/screenshots/04-queue.jpg)

**Calendar** — week and month views in your configured timezone, with an "Add post" button.

![Calendar](docs/screenshots/05-calendar.jpg)

**Integrations** — connect X and LinkedIn with OAuth.

![Integrations](docs/screenshots/06-integrations.jpg)

**Style guide** — edit your voice, topics and preferences.

![Style guide](docs/screenshots/07-style-guide.jpg)

> Known issue at capture time: the saved tone isn't highlighted when this page
> loads, even though it is stored.

Not shown yet: populated queue and calendar views, and connected accounts. These
need an OpenAI key and real X/LinkedIn authorizations.

## Tech stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **UI:** Tailwind CSS 4, Radix UI (dialog), lucide-react icons, GSAP, Satoshi font
- **Auth:** [Better Auth](https://www.better-auth.com) (Google)
- **Database:** PostgreSQL on [Neon](https://neon.tech) via Drizzle ORM (serverless HTTP driver)
- **AI:** OpenAI SDK (Responses API) using each user's own API key
- **Social APIs:** X API v2, LinkedIn Posts API
- **Tooling:** pnpm, Biome, Drizzle Kit, Node's built-in test runner

## Getting started

Requirements: **Node.js 20.9+**, **pnpm 10** (`corepack enable`), and a Neon
database.

```bash
git clone <your-fork-or-this-repo>
cd Post-pilot
pnpm install

cp .env.example .env     # then fill it in; see docs/ENVIRONMENT.md
pnpm exec drizzle-kit migrate   # create the tables in your Neon database
pnpm dev                 # http://localhost:3000
```

At minimum you need `DATABASE_URL`, the Better Auth and Google variables, and
the two encryption keys. X and LinkedIn credentials are only needed to connect
those accounts. Every variable is explained in
[docs/ENVIRONMENT.md](docs/ENVIRONMENT.md), including how to generate secrets
safely.

### Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Start the dev server |
| `pnpm build` | Production build (needs the environment variables set) |
| `pnpm start` | Serve the production build |
| `pnpm test` | Run unit tests (publishing logic; no database or network needed) |
| `pnpm lint` | Biome checks. **Currently reports many formatting errors** that predate the docs; `pnpm format` fixes formatting |
| `pnpm exec drizzle-kit generate` / `migrate` | Create / apply database migrations |

## How a post moves through the app

```
draft ──approve/schedule──▶ scheduled ──publish──▶ publishing ──▶ published
  ▲                              │                       │
  └──────── regenerate           └──────── retry ◀── failed
```

- `draft`, `scheduled`, `published` and `failed` are shown in the queue.
- `publishing` exists only while a publish request is in flight; it is also the
  database lock that prevents the same post being published twice.
- Credentials problems mark the *integration* as **needs reauth** (shown on the
  Integrations page) and the post as `failed` with a message.

## Project layout

```
app/                    Next.js routes (pages and API route handlers)
  api/queue/            queue CRUD, generate, auto-schedule, publish
  api/integrations/     X/LinkedIn OAuth and connection management
features/               UI and client logic per dashboard area
lib/publishing/         X/LinkedIn publishers, shared lifecycle, tests
lib/time/               timezone conversion helpers (DST-aware)
lib/ai/                 OpenAI draft generation
db/ + migrations/       Drizzle schema and SQL migrations
docs/                   environment and deployment guides
```

## Deployment

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for database setup,
migrations, OAuth app configuration (Google, X, LinkedIn), deploying to Vercel
or any Node host, a post-deploy checklist and troubleshooting.

## Status and limitations

Known gaps, so nobody is surprised:

- **No background worker.** Scheduled posts are not published automatically.
  Publishing a post is currently an API call only.
- **Publishing is unverified against live accounts.** The X and LinkedIn
  integrations are covered by unit tests with mocked responses, not by real
  posts. LinkedIn's API version header (`LINKEDIN_API_VERSION`) may need updating.
- **Autopilot toggle and posting window** are stored but ignored.
- **No analytics.** Nothing tracks engagement.
- **Google is the only sign-in method in the UI.**
- **OpenAI only.** The AI provider is fixed to OpenAI (or an OpenAI-compatible
  endpoint); there is no Anthropic/Claude integration.
- **Mixed timezone display.** The calendar and auto-scheduling use your
  configured timezone; the dashboard overview and queue page still format some
  times in the server's or browser's timezone.
- **Three database indexes** defined in `db/schema.ts` are not yet in any
  migration, so a database built only from `migrations/` lacks them (performance
  only). Run `pnpm exec drizzle-kit generate`, review, then migrate.
- A post that is interrupted mid-publish stays in `publishing` and is not
  retried automatically, to avoid duplicates. The queue page doesn't show that
  status.
- The provider's post id/URL is returned by the publish endpoint but not stored.
- `pnpm lint` currently fails on formatting across the existing code.

## Security notes

- Social tokens and OpenAI keys are encrypted at rest (AES-256-GCM) and never
  returned to the browser.
- All queue, integration and publish routes are scoped to the signed-in user;
  user ids always come from the session, never from the request.
- Rotating `ENCRYPTION_KEY` or `AI_KEYS_MASTER_KEY` invalidates stored values.
  See [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md).
