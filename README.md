# Unopened

Unopened is a sealed-gift web app. Owners create a tree and share its public link. Senders wrap messages and keep private edit links. Gifts unlock at midnight in the owner's chosen time zone.

The Christmas studio uses Three.js with WebGL2. Its procedural evergreen, gifts, paper folds, ribbons and hollow boxes are real geometry. The studio uses textured PBR materials, image-based lighting, shadow mapping and screen-space ambient occlusion when supported. Camera and gift interactions render on demand, and the accessible gift index works alongside direct 3D picking. Hardware-accelerated desktop browsers load the studio automatically. Phones and software renderers offer an explicit Explore in 3D control on the first visit, then remember that choice for the session. Browsers without WebGL2 display still renders of the same studio.

## Local setup

```sh
npm ci
npx supabase start
npx supabase db reset
npm run dev
```

Supabase local development requires a running Docker engine. Copy `.env.example` to `.env.local` and enter the Supabase URL and credentials supplied by your local or hosted project. Keep the service role (server secret) key and application secrets server-side. Generate independent secrets with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`; back up the encryption key securely.

For a short local reveal, set `ALLOW_SHORT_REVEAL=1` and POST a tree body containing `reveal_in_seconds: 120` along with the owner's name, occasion and timezone. This option is rejected by the production route.

## Checks

```sh
npm run test
npm run build
npm run typecheck
npx playwright install chromium
npm run test:e2e
```

To test a hosted deployment, set `TEST_BASE_URL` to the deployed origin and run `npm run test:e2e`. The tests capture phone and desktop screenshots in `test-results/`.

## Deployment

The permanent production URL is https://unopened-six.vercel.app.

The dedicated Supabase project is `unopened` (ref `bzjgzfrkipzmqszknugi`). The local migration filenames match the applied remote migration versions. Link it with the Supabase CLI and use `npx supabase db push --remote` for future schema changes. Configure the values in `.env.example` as server-only Vercel environment variables, except the test-only anon key. Keep `ALLOW_SHORT_REVEAL=0` in production.

Vercel Cron calls the purge endpoint daily at 03:15 UTC, authenticated with its configured secret. The purge removes trees one year after reveal and cascades gifts and reports.
