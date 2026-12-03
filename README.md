# Creative Variant Studio

[![CI](https://github.com/palinaboczkowska/creative-variant-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/palinaboczkowska/creative-variant-studio/actions/workflows/ci.yml)

A small tool for creative production teams. You paste a product feed, pick languages and brand rules, and the app writes ad copy for every product × language × format. Each variant is checked by plain code and has to be approved by a person before it can be used.

**Live demo:** https://creative-variant-studio-173727362113.europe-north1.run.app

## How it works

```
Browser (React)  →  POST /api/jobs  →  Claude writes copy (one call per product + language)
                                    →  validate.ts checks every variant
                                    →  job saved to Firestore
Designer edits / approves  →  PATCH / POST /api/jobs/:id/variants/:variantId  →  checks run again
```

1. **Generate.** `src/lib/generate.ts` asks Claude for a headline and a CTA for all three formats in one request. The response is forced into a JSON schema (Zod + structured outputs), so the app never has to parse free text.
2. **Check.** `src/lib/validate.ts` is ordinary TypeScript, not AI. It checks that the copy fits each format's character limit, avoids banned words, contains no prices or numbers that aren't in the product data, and isn't empty. A variant that fails is flagged.
3. **Review.** A person approves variants. Flagged variants can't be approved until someone edits the copy and the checks pass.
4. **Adjust.** A shared brand style (colours, font, text size, corners, button shape) applies to every banner. A designer can also change one variant's size and shape. Changing the size re-runs the checks with the new format's limits.
5. **Export.** Approved variants download as a CSV with the final copy, size and style, ready for a design tool or an ad platform.

The model does the creative part. Deterministic code decides what is allowed to ship.

## Sign-in

Sign-in was added in two steps.

1. **Name + team password.** `src/proxy.ts` runs before every page and API call and checks a signed, HttpOnly cookie (`src/lib/auth.ts`). Without it, pages redirect to `/login` and the API returns 401. The password is in Secret Manager (`app-password`). Without `APP_PASSWORD` (local development, CI) sign-in is off.
2. **Google sign-in (IAP).** A separate Cloud Run service, `creative-variant-studio-google`, runs the same code behind Identity-Aware Proxy (`add-google-login.sh`). The app reads the verified email from IAP when `TRUST_IAP` is set. The project has no Workspace organisation, so IAP uses a custom OAuth client (`connect-oauth-client.sh`).

Either way, `currentUser()` is the one place the app gets the person from. It is used for:

- **Named approvals:** each approval stores `approvedBy` and `approvedAt`; editing a variant clears them.
- **My jobs:** each job stores `createdBy`, and the list shows the signed-in person's own jobs.
- **Cost limit:** max 10 jobs per person per hour (`src/lib/rate-limit.ts`). Sign-in locks for 15 minutes after 5 failed attempts from one IP. Both counters live in Redis when `REDIS_URL` is set, so every instance shares them (`src/lib/counter-store.ts`). If Redis stops answering, the app logs it and counts in memory until Redis is back, so nobody gets locked out by an outage. Without `REDIS_URL` the counters are in memory and each instance counts on its own.

## Formats

| Format | Size | Headline max | CTA max |
|---|---|---|---|
| Square | 1080×1080 | 40 | 18 |
| Leaderboard | 728×90 | 28 | 12 |
| Story | 1080×1920 | 55 | 22 |
| Medium rectangle* | 300×250 | 30 | 14 |
| Skyscraper* | 160×600 | 35 | 12 |
| Billboard* | 970×250 | 50 | 20 |

\* Available when editing a variant. Claude writes copy for the first three. A designer can also enter any custom size; its text limits are estimated from the banner's area (or, for wide banners, from width and number of lines).

## Stack

- Next.js 16 (App Router) with React 19 and TypeScript
- Anthropic SDK, model `claude-opus-5`, structured JSON output
- Google Cloud Run for hosting, Firestore for jobs, Secret Manager for the API key
- Redis for the rate-limit counters, Docker and docker compose for running it all locally
- Vitest for the validation rules and the counters (the Redis tests run against a real Redis in CI), GitHub Actions for lint, typecheck, test, build and the Docker image

## Run locally

```bash
npm install
echo "ANTHROPIC_API_KEY=..." > .env.local   # optional; without it the app uses demo copy
npm run dev
npm test
```

Locally, jobs are kept in memory. On Cloud Run they are stored in Firestore.

### With Docker

```bash
docker compose up --build      # app on http://localhost:3001, Redis next to it
```

The Dockerfile builds in three stages and runs Next.js in `standalone` mode as a non-root user, so the image holds only the server and the files it uses. `ANTHROPIC_API_KEY` and `APP_PASSWORD` are read from your shell or a `.env` file.

## Deploy to Google Cloud Run

```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com firestore.googleapis.com secretmanager.googleapis.com
gcloud firestore databases create --location=europe-north1
printf "%s" "$ANTHROPIC_API_KEY" | gcloud secrets create anthropic-key --data-file=-
gcloud run deploy creative-variant-studio --source . --region europe-north1 \
  --allow-unauthenticated --set-secrets ANTHROPIC_API_KEY=anthropic-key:latest
```

## What I would add next

- Render the banners to real images (PNG/HTML5) so they can be dropped into an ad server
- Read products from a Google Sheet or a feed URL instead of pasted text
- Google sign-in only, retiring the shared password
- Track cost per job and user
- A managed Redis in production (Memorystore) so the shared counters also apply on Cloud Run
- A team view next to "My jobs"
- Pub/Sub queue for large feeds, so a job with hundreds of products doesn't run inside one request
