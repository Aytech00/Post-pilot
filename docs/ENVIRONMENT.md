# Environment variables

PostPilot reads its configuration from environment variables. Locally they live
in a `.env` file at the project root; in production you set them in your
hosting provider. A template with placeholders is in
[`.env.example`](../.env.example).

> **Never commit real values.** `.env` is gitignored (only `.env.example` is
> tracked). Keep real secrets in `.env` locally and in your host's secret
> manager in production. If a secret is ever committed or pasted somewhere
> public, treat it as compromised and rotate it.

## Quick start

```bash
cp .env.example .env
openssl rand -base64 32   # -> BETTER_AUTH_SECRET
openssl rand -hex 32      # -> ENCRYPTION_KEY (64 hex characters)
openssl rand -base64 32   # -> AI_KEYS_MASTER_KEY
```

Then fill in the database URL and the OAuth credentials (see below).

## Reference

| Variable | Required | Visible to browser | Purpose |
|---|---|---|---|
| `DATABASE_URL` | Yes | No | Neon Postgres connection string. |
| `NEXT_PUBLIC_APP_URL` | Yes | **Yes** | Public origin of the app. Used for OAuth redirect URIs and the auth client. |
| `BETTER_AUTH_SECRET` | Yes (production) | No | Signs and encrypts Better Auth sessions. |
| `BETTER_AUTH_URL` | Yes (production) | No | Base URL Better Auth uses for callbacks. |
| `GOOGLE_CLIENT_ID` | Yes | No | Google sign-in. |
| `GOOGLE_CLIENT_SECRET` | Yes | No | Google sign-in. |
| `ENCRYPTION_KEY` | Yes | No | Encrypts X/LinkedIn tokens at rest. |
| `AI_KEYS_MASTER_KEY` | Yes | No | Encrypts users' saved OpenAI API keys at rest. |
| `X_CLIENT_ID` | To connect X | No | X OAuth 2.0 client id. |
| `X_CLIENT_SECRET` | To connect X | No | X OAuth 2.0 client secret. |
| `LINKEDIN_CLIENT_ID` | To connect LinkedIn | No | LinkedIn OAuth client id. |
| `LINKEDIN_CLIENT_SECRET` | To connect LinkedIn | No | LinkedIn OAuth client secret. |
| `LINKEDIN_API_VERSION` | No | No | `YYYYMM` version header for the LinkedIn Posts API. Defaults to `202511`. |

`NODE_ENV` is set by Next.js itself; don't set it manually.

### `DATABASE_URL`
A Postgres connection string from [Neon](https://neon.tech): project →
**Connect** → copy the connection string. Keep `?sslmode=require`. The app uses
Neon's serverless HTTP driver, so it must be a Neon database (a plain local
Postgres will not work with the current driver).

### `NEXT_PUBLIC_APP_URL`
The exact origin users visit, with **no trailing slash**:
`http://localhost:3000` locally, `https://your-domain.com` in production.

- It is used to build the redirect URIs sent to X and LinkedIn, so it must match
  what you registered with them character for character.
- Because of the `NEXT_PUBLIC_` prefix it is **embedded into the browser bundle
  at build time**. Changing it requires a rebuild, not just a restart. Never put
  a secret in a `NEXT_PUBLIC_` variable.

### `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`
Read by [Better Auth](https://www.better-auth.com) directly (they are not
referenced in PostPilot's own code). Generate the secret with
`openssl rand -base64 32`. Set `BETTER_AUTH_URL` to the same origin as
`NEXT_PUBLIC_APP_URL`. Changing the secret signs everyone out.

### `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
Google Cloud Console → **APIs & Services → Credentials → Create credentials →
OAuth client ID → Web application**. Add the authorized redirect URI
`<APP_URL>/api/auth/callback/google` (for local dev:
`http://localhost:3000/api/auth/callback/google`). See
[DEPLOYMENT.md](DEPLOYMENT.md#oauth-configuration).

### `ENCRYPTION_KEY`
Encrypts users' X and LinkedIn access/refresh tokens (AES-256-GCM). Must be
**exactly 64 hexadecimal characters** (32 bytes): `openssl rand -hex 32`. The
encryption module throws when it loads if the key has any other length, so routes
that connect or publish to social accounts will fail.

### `AI_KEYS_MASTER_KEY`
Encrypts the OpenAI API keys users save under Profile → AI settings
(AES-256-GCM, key derived with SHA-256). Any long random string:
`openssl rand -base64 32`.

> **Rotating `ENCRYPTION_KEY` or `AI_KEYS_MASTER_KEY` makes existing encrypted
> values unreadable.** There is no re-encryption tool. After a rotation, users
> must reconnect X/LinkedIn and re-enter their OpenAI key. Back the keys up in a
> password manager or secret store; losing them has the same effect.

### `X_CLIENT_ID` / `X_CLIENT_SECRET`
From the X developer portal → your app → **Keys and tokens → OAuth 2.0 Client ID
and Client Secret**. Use these, **not** the "API Key and Secret" or the bearer
token. Required scopes: `tweet.read tweet.write users.read offline.access`.

### `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET`
From the LinkedIn developer portal → your app → **Auth**. Required scopes:
`openid profile email w_member_social`.

### `LINKEDIN_API_VERSION` (optional)
LinkedIn's Posts API needs a `LinkedIn-Version: YYYYMM` header and retires old
versions after roughly a year. The default is `202511`. If publishing fails with
a message about an unsupported version, set this to a current version.

## Build-time requirements

`next build` loads every route module, and some modules validate the
environment as soon as they are imported. **The build fails unless
`DATABASE_URL` and `ENCRYPTION_KEY` are set in the build environment**, not only
at runtime. Set all server variables for the build step as well (on Vercel,
enable them for the Production *and* Preview environments).

## Setting variables in production

- **Vercel:** Project → Settings → Environment Variables. Mark secrets as
  *Sensitive* where offered. Redeploy after changes.
- **Other hosts:** use the platform's secret store or inject them into the
  process environment. Do not bake `.env` files into container images.
