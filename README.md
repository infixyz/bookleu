# Bookleu

Bookleu is a neighborhood marketplace for secondhand physical books. Readers can list copies for sale, swap, or giveaway, manage a public or private bookshelf, and coordinate accepted exchanges through private chat.

## Local development

Install Node.js 24, npm, Docker, the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), and the PostgreSQL client (`psql`) for database tests.

```sh
npm ci
cp .env.example .env.local
```

1. Create a Google OAuth **Web application** client. Add `http://127.0.0.1:54321/auth/v1/callback` as an authorized redirect URI for local Supabase. For hosted Supabase, add `https://<project-ref>.supabase.co/auth/v1/callback`.
2. Export `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in the shell where you start Supabase. Alternatively, put them in an ignored root `.env` read by the CLI. With no Google credentials, set `enabled = false` under `[auth.external.google]` in a local copy of the Supabase config for database-only testing.
3. Run `supabase start`. It applies the migrations in `supabase/migrations/` and loads `supabase/seed.sql`. The seed contains local catalog fixtures only. Use `supabase db reset` to recreate a disposable local database.
4. Run `supabase status` and copy the local API URL, anon or publishable key, and service-role key into `.env.local`. Set `APP_URL=http://localhost:3000` and open that origin consistently so the OAuth PKCE cookie matches.
5. Run `npm run dev`. Finish onboarding by choosing a unique username and confirming a neighborhood.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase API base URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser-safe Supabase anon or publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for listing photo delivery, verified catalog imports, and the email worker |
| `APP_URL` | Canonical application origin used for authentication and email links |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` | Local Supabase CLI Google provider settings |
| `RESEND_API_KEY`, `RESEND_FROM` | Optional transactional email credentials and verified sender |
| `CRON_SECRET` | Random secret authorizing the email job |
| `ISBNDB_API_KEY` | Optional server-only ISBNdb API key for catalog suggestions |

Open Library lookup requires outbound HTTPS to `openlibrary.org`; remote cover art uses `covers.openlibrary.org`. If Open Library finds no editions, the catalog can use ISBNdb when `ISBNDB_API_KEY` is configured and outbound HTTPS to `api2.isbndb.com` is available. Catalog suggestions include English editions only. Choose an ISBNdb edition to use its verified details and cover, or use Enter manually to edit a copy of its details. Marketplace autocomplete searches existing listings. Manual entry remains available when lookup is unavailable. Resend requires outbound HTTPS to `api.resend.com`. Email is optional for development. In-app notifications are written in the transaction that creates the event.

## Tests

```sh
npm run typecheck
npm test
npm run test:db
npm run build
```

Run database tests against a disposable local instance with the migrations applied. The suite verifies the auth trigger, database permissions, listing ownership, discovery ordering and radius, swap proposal and mutual confirmation, purchase and giveaway requests, conversation access, notifications, audit events, and concurrent reservations. `TEST_DATABASE_URL` overrides the local connection string. For a local test container with the migrations applied, set `TEST_DB_CONTAINER` to run its bundled `psql`.

For a live smoke test, sign in with two Google test accounts, publish swap listings with photos, request a swap, propose an exchange, and accept it as the requester. Verify the chat updates in both browser sessions, then confirm completion as both readers. Repeat with a purchase and a giveaway. Enable Resend and call the email job to verify delivery from your verified domain.

## Deployment to Vercel

1. Create a hosted Supabase project. Link it with `supabase link --project-ref <project-ref>` and apply migrations with `supabase db push`. Deploy without seeding production data.
2. Enable Google under the project's Auth providers. Configure the application origin as the Supabase Site URL and add the application's exact `/auth/callback` URL under Redirect URLs. Use the hosted Supabase callback URI on the Google client.
3. Import the Git repository to Vercel, select Node.js 24, and set environment variables for each target deployment. Use an HTTPS `APP_URL`. Keep secrets in Vercel and Supabase settings.
4. For email delivery, schedule authenticated `GET /api/jobs/email` requests using `Authorization: Bearer <CRON_SECRET>`. Choose a scheduler and interval appropriate to your Vercel plan. The worker checks current preferences, claims jobs before sending, retries transient failures up to eight times, and uses stable Resend idempotency keys.
5. To designate moderators, set `app_metadata.role` to `admin` through the Supabase Auth Admin API. Moderators can review reports at `/admin` and cancel disputed exchanges to release reserved copies.

## Data and exchange rules

- Google Auth stores the email in the private Auth schema. Public profiles expose a unique username and display name. Readers can hide their neighborhood and wishlist, and set entry-by-entry bookshelf visibility. Google sign-in is not proof of real-world identity.
- The browser suggests a predefined neighborhood within supported launch areas in Nepal. Exact GPS coordinates never leave the browser. Distances use PostGIS against neighborhood centers. The Discover map shows pins at those same centers for the currently displayed listings and uses OpenStreetMap tiles.
- Nearest First is the default. Recently Added sorts by listing date. For You adds 5 points for a matching genre, 3 for language, 8 for a wishlist match, and 3 for bookshelf overlap in genre or author, then subtracts one point per 5 km. Trending uses seven days of distinct engagement, with one point per viewer, three per saver, and five per requester. Ties use newest first and stable listing ID order.
- Sales and giveaways move from pending to accepted when the owner agrees. Swaps go through pending and proposed, then accepted when the requester agrees to the owner's chosen listing. Accepting locks the listed copies and reserves them in one database transaction.
- Completion requires both confirmations. Either participant can cancel an accepted exchange before either confirmation. Once a participant confirms, an unresolved issue can be disputed. Disputed copies remain reserved until moderation. Payments and delivery are arranged between readers. Bookleu provides no payment processing or delivery guarantee.
- Chat is scoped to accepted transactions. Participants can read historical messages. Sending is disabled when an exchange closes or either participant blocks the other. Private database rows are protected by grants and RLS, with explicit participant checks in write procedures.
- A supported catalog cover is used by default. Readers can upload photos of their own copy, which take precedence, and must add a photo when the edition has no catalog cover. Photos are resized and re-encoded on upload to remove image metadata and reduce payload size. Listing photos are served through opaque URLs. Avatars are public. Listing ownership stays private until the exchange is accepted. Public profiles and Discover filters do not group marketplace listings by reader. Account deletion clears public profile fields, archives listings, removes private preferences, and disables the account. Transaction and conversation records are retained for counterparties and moderation.
