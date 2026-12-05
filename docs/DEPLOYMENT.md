# Deployment guide

This guide takes PostPilot from a fresh checkout to a running production
deployment. Read [Background publishing](#background-publishing-not-implemented-yet)
before you launch: scheduled posts are **not** published automatically yet.

> Status: the steps below follow how the code is written, but this guide has
> not been run end to end against live Neon, Google, X, LinkedIn or Vercel
> accounts. Treat the first deployment as a verification pass.

## What you need

- **Node.js 20.9+** (required by Next.js 16) and **pnpm 10** (`corepack enable`).
- A **[Neon](https://neon.tech)** Postgres database. The app uses Neon's
  serverless HTTP driver, so plain Postgres will not work.
- A **Google Cloud** OAuth client (sign-in).
- Optionally, developer apps on **X** and **LinkedIn** (to connect accounts).
- A host that runs Next.js. [Vercel](https://vercel.com) is the simplest;
  anything that runs `pnpm build && pnpm start` on Node works.
- An **HTTPS** domain. OAuth state cookies are marked `secure` in production, so
  the connect flows won't work over plain HTTP.

## 1. Database

1. Create a Neon project and database.
2. Copy the connection string (**Connect** in the Neon console), keeping
   `?sslmode=require`. This is your `DATABASE_URL`.
3. Apply the migrations (see below).

### Migrations

Migrations are plain SQL files in [`migrations/`](../migrations), managed by
[Drizzle Kit](https://orm.drizzle.team/kit-docs/overview). Drizzle reads
`DATABASE_URL` from `.env` (see [`drizzle.config.ts`](../drizzle.config.ts)).

Apply all pending migrations to the database named in `.env`:

```bash
pnpm exec drizzle-kit migrate
```

For production, run this from your own machine or CI with `DATABASE_URL`
pointing at the **production** database, *before* deploying code that needs the
new schema. Don't use `drizzle-kit push` against production.

Changing the schema:

```bash
# 1. edit db/schema.ts
pnpm exec drizzle-kit generate   # 2. writes a new SQL file in migrations/
# 3. READ the generated SQL, then commit it
pnpm exec drizzle-kit migrate    # 4. apply it
```

Always review generated SQL before applying it, especially anything that drops
or renames columns.

## 2. Secrets

Generate the encryption and session secrets and collect your OAuth credentials.
Every variable, how to generate it, and what breaks if it changes is documented
in [ENVIRONMENT.md](ENVIRONMENT.md). Keep a backup of `ENCRYPTION_KEY` and
`AI_KEYS_MASTER_KEY`: losing them makes all stored tokens and AI keys
unreadable.

## OAuth configuration

Replace `https://your-domain.com` with your real origin; it must equal
`NEXT_PUBLIC_APP_URL` exactly (no trailing slash). Register localhost URLs too
if you develop locally.

### Google (sign-in)

1. Google Cloud Console → **APIs & Services → OAuth consent screen**: configure
   the app (add yourself as a test user while it's in testing mode).
2. **Credentials → Create credentials → OAuth client ID → Web application**.
3. Authorized redirect URI: `https://your-domain.com/api/auth/callback/google`
4. Copy the client id and secret into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

### X (connect accounts and post)

1. [developer.x.com](https://developer.x.com) → create a project and app.
2. **User authentication settings**: enable **OAuth 2.0**, type **Web App,
   Automated App or Bot** (a confidential client), permissions **Read and
   write**.
3. Callback URI: `https://your-domain.com/api/integrations/x/callback`
4. Copy the **OAuth 2.0 Client ID and Client Secret** into `X_CLIENT_ID` /
   `X_CLIENT_SECRET`. These are different from the "API Key and Secret".
5. Posting requires an X API access level that allows creating posts. Check
   X's current plans and limits; free access may not include write access or
   may cap the number of posts.

The app requests the scopes `tweet.read tweet.write users.read offline.access`.
`offline.access` provides a refresh token; X access tokens expire after about
two hours and the app refreshes them automatically when publishing.

### LinkedIn (connect accounts and post)

1. [linkedin.com/developers](https://www.linkedin.com/developers/) → create an
   app. LinkedIn requires the app to be associated with a Company Page.
2. **Products** tab: request **Sign In with LinkedIn using OpenID Connect** and
   **Share on LinkedIn** (the latter grants `w_member_social`, which posting
   needs).
3. **Auth** tab → Authorized redirect URL:
   `https://your-domain.com/api/integrations/linkedin/callback`
4. Copy the client id and secret into `LINKEDIN_CLIENT_ID` /
   `LINKEDIN_CLIENT_SECRET`.

The app requests `openid profile email w_member_social`. LinkedIn tokens last
about 60 days and standard apps cannot refresh them: users must reconnect when
a token expires (the app marks the connection **needs reauth**).

## 3. Deploy

### Vercel

1. Push the repo to GitHub and import it in Vercel (framework: Next.js; install
   command `pnpm install`; build command `pnpm build`).
2. Add **all** environment variables from
   [ENVIRONMENT.md](ENVIRONMENT.md) for Production (and Preview if you use it).
   The build itself needs `DATABASE_URL` and `ENCRYPTION_KEY`.
3. Run the migrations against the production database (step 1).
4. Deploy, then attach your domain and make sure it matches
   `NEXT_PUBLIC_APP_URL` / `BETTER_AUTH_URL`. If you change the domain, update
   those variables, the OAuth redirect URIs and **redeploy** (the public URL is
   embedded at build time).

### Any Node host / container

```bash
pnpm install --frozen-lockfile
pnpm build        # needs the env vars described above
pnpm start        # serves on port 3000 (override with PORT)
```

Put it behind HTTPS (a reverse proxy or platform TLS) and inject environment
variables from the platform's secret store.

## Post-deploy checklist

- [ ] Home page loads and the Satoshi font renders.
- [ ] **Sign in with Google** completes and lands on `/setup`.
- [ ] Finish the setup wizard; `/dashboard` loads.
- [ ] Profile → AI settings: save an OpenAI key (it is encrypted, never shown again).
- [ ] Queue → **Generate** creates drafts.
- [ ] Integrations: **Connect** for X / LinkedIn completes and shows the account.
- [ ] Calendar shows a post you scheduled, in your configured timezone.
- [ ] `POST /api/queue/<id>/publish` for a scheduled post publishes to a test
      account. (There is no button in the UI yet; call it from an authenticated
      browser session or a tool that sends your session cookie.)

## Background publishing (not implemented yet)

**There is currently no worker, cron job or queue consumer.** Posts you
schedule stay `scheduled` and are **not** published when their time arrives.
The "autopilot" toggle and the posting window in settings are saved but not
used by any code.

What exists today:

- `POST /api/queue/[id]/publish` publishes one of the signed-in user's own
  posts immediately, to X or LinkedIn, using their stored credentials.
- It claims the post atomically (`scheduled|failed` → `publishing`), so two
  concurrent calls cannot publish the same post twice, and records the result
  as `published` or `failed` with a safe error message.

What a background publisher still needs (planned, not built):

- A scheduled trigger (for example Vercel Cron or an external scheduler) that
  calls a protected, non-user endpoint and publishes posts that are due.
- A policy for posts stuck in `publishing` after a crash. Today they are never
  retried, on purpose, to avoid duplicates.
- Storage for the provider's post id and URL (new columns on `queue_post`),
  which also makes crash recovery safe.
- Honoring the user's posting window and the autopilot toggle.

Until then, do not describe PostPilot as auto-publishing.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Build fails: `Failed to collect page data for /api/...` with `Cannot read properties of undefined (reading 'query')` | `DATABASE_URL` is missing in the build environment. |
| Error: `ENCRYPTION_KEY must be a 64-character hex string` | Key isn't exactly 64 hex characters. Use `openssl rand -hex 32`. |
| Google/X/LinkedIn shows `redirect_uri` mismatch | The registered redirect URI doesn't exactly match `<NEXT_PUBLIC_APP_URL>` + the callback path (scheme, host, no trailing slash). |
| Connecting X or LinkedIn bounces back with `invalid_state` | Not on HTTPS in production, cookies blocked, or the flow took longer than 10 minutes. |
| Integration shows **needs reauth** | The token expired or was revoked. Reconnect the account. |
| LinkedIn publish says the API version is unsupported | Set `LINKEDIN_API_VERSION` to a current `YYYYMM` value and redeploy. |
| Users' AI generation or social connections stopped working after a deploy | `AI_KEYS_MASTER_KEY` / `ENCRYPTION_KEY` changed; stored values can't be decrypted. Restore the old keys or have users reconnect. |
