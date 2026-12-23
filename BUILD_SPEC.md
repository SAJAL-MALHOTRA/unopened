# BUILD SPEC: sealed-gift web app (working name: Unopened)

## 0. Rules for the agent
1. Do one pass (section 9) per turn. Do not start the next until its check passes.
2. After each pass show test output, plus screenshots at 390x844 and 1440x900 for UI passes. List changes and stop.
3. Give every UI element a `data-pin="name"` attribute so feedback can target it.
4. Original work only. Do not copy Abeto's name, text, art, palette, fonts or layout.
5. Do not add features, pages or libraries this spec does not ask for.

## 1. Product
Make a tree, share one link, friends leave sealed gifts, open them on a chosen date.
- No sign-up for senders or owners.
- Occasions: Christmas, New Year, birthday, custom date. The occasion is data, not hard-coded.
- One theme in v1: a flat folded-paper tree with paper gifts.

## 2. Evidence and gaps
Source: screenshots of Abeto, 23 Dec 2026. Its code and backend were not inspected.

| Observed in screenshots | Our answer |
|---|---|
| Two codes; losing the access code is permanent | One private owner link, saved through the share sheet. No recovery in v1, and the screen says so |
| Copy is built around 25 December | Any reveal date |
| After sending, no edit option is shown | Sender gets an edit/delete link until reveal |
| Box choices come before the message | Message first, wrapping second, with live preview |
| Landing button sits on top of the 3D scene | Scene and controls never overlap |
| Colour row is cut off in the gift panel | All primary choices visible without nested scroll |

## 3. Flows
Owner: landing -> name, occasion, date -> save private link -> share.
Sender: open tree link -> name + message -> wrap -> preview -> seal -> gift drops in -> edit link.
Reveal: owner opens -> gifts one at a time -> reply card -> keepsake.

**Reveal time.** Client sends `{date, timezone}` (IANA, prefilled from the browser). Server sets `reveal_at` to 00:00 on that date in that zone and stores UTC. Allowed: tomorrow to 365 days ahead. Christmas and New Year prefill the next 25 Dec and 1 Jan. Show e.g. "Opens 25 December, 00:00 (Asia/Kolkata)". All checks use database time. Outside production only, `ALLOW_SHORT_REVEAL=1` also accepts `reveal_in_seconds`.

**Reply card:** a PNG made in the browser from the owner's thank-you text, sent with the share sheet (download fallback).
**Keepsake:** one self-contained HTML file, all text escaped.
After reveal, other visitors see "This tree has been opened" and no messages.

**States** (build with each screen): empty, loading, error, offline, locked, revealed, tree full (40 gifts).

## 4. Stack and setup
- Next.js (App Router), TypeScript, Tailwind with custom tokens only
- Postgres on Supabase; all access through server route handlers; RLS denies anon
- zod strict objects for every request body
- Rate limits in a Postgres table keyed by HMAC(IP, `IP_HASH_SECRET`): gifts 15/hour per IP per tree, trees 5/hour per IP, `/api/session` 10/minute per IP
- Scene: SVG + CSS transforms. No WebGL.
- Hosting: Vercel. Tests: Vitest and Playwright.

`.env.example`: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `SUPABASE_ANON_KEY` (tests only), `ENCRYPTION_KEY` (32 bytes, base64), `SESSION_SECRET`, `IP_HASH_SECRET`, `CRON_SECRET`, `APP_URL`, `ALLOW_SHORT_REVEAL`.
Local: `supabase start` (needs Docker), `supabase db reset`, `npm run dev`.
Deploy: `supabase db push`, set variables in Vercel.
Back up `ENCRYPTION_KEY`; losing it loses every message.

## 5. Data model
```
tree(id, slug unique, owner_name, occasion, reveal_at timestamptz,
     timezone, owner_key_hash, created_at)
gift(id, tree_id fk cascade, sender_name_enc, message_enc, wrap jsonb,
     slot int null check (slot between 0 and 39), edit_key_hash,
     hidden bool, created_at, updated_at, unique(tree_id, slot))
report(id, gift_id fk cascade, reason, created_at)
rate_limit(key, window_start, count, primary key(key, window_start))
```
- `slug`: 10 random characters.
- `wrap`: `{shape: 1 of 3, paper: 1 of 6, ribbon: 1 of 4}`, enum IDs only.
- `owner_name`, `sender_name`: 1-30 characters. Message: 1-400. Trimmed; no control characters except newlines in messages.
- Max 40 visible and 200 total gift rows per tree. Hiding sets `hidden=true, slot=null`, freeing the slot.

**Creating a gift** is one Postgres function: lock the tree row, check `now() < reveal_at` and the limits, take the lowest free slot, insert. The client generates the gift id and sender key before sending. A retry with the same id and key succeeds without a second gift; same id with another key returns 409.

## 6. API
| Route | Who | Rule |
|---|---|---|
| POST /api/trees | anyone | returns slug and owner key once |
| GET /api/trees/:slug | anyone | owner name, occasion, date; id, wrap, slot of visible gifts only |
| POST /api/trees/:slug/gifts | anyone | before reveal_at only |
| GET /api/gifts/:id | sender key | that gift only, before reveal_at |
| PATCH, DELETE /api/gifts/:id | sender key | reveal_at checked in the same statement that writes |
| POST /api/session | owner key | sets the owner cookie |
| GET /api/trees/:slug/messages | owner cookie | 403 before reveal_at; visible gifts only |
| POST /api/gifts/:id/hide | owner cookie | hides without reading |
| POST /api/gifts/:id/report | owner cookie | after reveal; hides and stores the reason (operator reads it in Supabase) |
| DELETE /api/trees/:slug | owner cookie | after a confirm step; cascades |
| GET /api/cron/purge | `Bearer CRON_SECRET` | daily Vercel Cron; deletes trees 1 year past reveal |

## 7. Security and privacy
1. Before reveal_at, a message and sender name are returned only to the holder of that gift's sender key.
2. Keys: 16 random bytes, base64url, stored as SHA-256, compared in constant time.
3. Owner link: `/t/<slug>/open#<key>`. The page POSTs `{slug, key}` to `/api/session`, then removes the fragment with `history.replaceState`.
4. Cookie `own_<slug>`: HMAC-signed `{tree_id, exp}`, httpOnly, Secure, SameSite=Lax, 400 days. Every owner route checks that `tree_id` matches the requested tree or the gift's tree, else 403.
5. Edit link: `/g/<giftId>#<key>`, shown after sending with Copy and Share, and kept in localStorage. The key travels as `Authorization: Bearer`.
6. Encrypt at rest with AES-GCM, a new random nonce per value. Do not claim end-to-end encryption.
7. All `/api` responses send `Cache-Control: no-store`. Never log request bodies, keys or messages.
8. Render messages as plain text. No HTML, no auto-links.
9. No third-party analytics. The create screen says: "Deleted one year after it opens."

## 8. Design rules
1. Display: Young Serif. Body: Atkinson Hyperlegible.
2. Night `#15233B` (background), paper `#EEF1F4` (surfaces; text on night), slate `#9AA6BC` (secondary text on night), accent `#FF6B4A` (primary button). Text on paper and accent is night.
3. Paper shapes use two flat tones per fold, one light direction, hard shadows. No blur, gloss or baubles.
4. Signature moment: on send, the paper folds shut over the message. On reveal, it unfolds.
5. Banned: gradient text, glassmorphism, emoji as icons, three-card feature rows, fake counts or testimonials.
6. One primary button per screen. Touch targets at least 44 px.
7. Motion only for cause and effect, 200-600 ms. Honour reduced motion. No sound.
8. Phone first. The 40 slots are fixed coordinates, each a 44 px target at 390 px wide. Provide a list view for keyboard and screen readers.
9. Copy. Landing: "Sealed until the day." / "Start a tree". Tree page: "Wrap a gift". Send: "Seal and send". Sent: "Sealed. {name} can open it on {date}." Owner link: "This link is your only key. Send it to yourself. We can't recover it." Write other strings short and concrete (no "magical", "seamless", "unleash") and list them for approval.

## 9. Build passes
| # | One change | Check |
|---|---|---|
| 0 | Scaffold, design tokens, env, deploy | URL loads on a phone |
| 1 | Schema and gift function | 50 parallel calls to the function give exactly 40; anon key reads nothing |
| 2 | API and auth | 403 before reveal, 200 after; tree A's cookie fails on B; wrong key fails; rate limit trips |
| 3 | Landing, create tree, owner link | Link opens the tree in another browser |
| 4 | Send a gift (plain list) | A friend sends from a phone in under 60 s |
| 5 | Sender edit and delete | Both work before reveal, fail after |
| 6 | Reveal | A 2-minute tree unlocks |
| 7 | Hide, report, delete tree, purge | Hidden slot is reusable; deleted and expired trees 404 |
| 8 | Paper tree scene | 40 gifts, each visible and tappable |
| 9 | Share screen and preview image | WhatsApp preview shows; no private data |
| 10 | Fold and unfold motion | Works with reduced motion on |
| 11 | Reply card | Shares or downloads |
| 12 | Keepsake | Opens offline with all visible messages |
| 13 | `.ics` reminder | Event is at the reveal instant |
| 14 | Accessibility and speed audit | Lighthouse mobile 90+; full flow by keyboard |

Private test after pass 7. Share with friends after pass 10.

## 10. Done means
- 5 real people send a gift from their phones without help.
- Through the app, no one but its sender can obtain a message before reveal.
- You would send the link to a friend without explaining it.