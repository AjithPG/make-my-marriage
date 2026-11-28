# Make My Marriage — System Design (MVP)

Nov 6, 2026 · @Ajith

Make My Marriage runs as one Node.js process — Express serving both the REST API and the Next.js pages — in a single Docker container on AWS App Runner, with MongoDB Atlas for data and S3 + CloudFront for images.

## 1. Architecture at a glance

Modular Monolithic
Next js
Typescript everywhere
Next js router
Node Js backend through Next Js Route Handlers
Explicit Rest API
No seperate Express or Nest Js Backend
MongoDb atlas
Mongoose
Zod
Custom email/password authentication
server side session with secure cookies
no email verification in V1 for account cration
Cloudfare R2 for media
Resend for email
vercel deployment
vercel cron


Every request enters one Express server. It handles `/api/*` itself and hands every other path to Next.js; both share one service layer, the only code that reads or writes MongoDB and S3.

&#91;embedded content: system architecture · Express + Next.js monolith on AWS App Runner\]

Two things skip the server: photo files go from the Admin's browser straight to S3 using presigned URLs, and guests load images from CloudFront and the live stream from YouTube.

## 2. Tech stack and tools

One TypeScript codebase, one Docker image, one deployment. Items marked "suggested" are my picks where you gave no preference; swap any of them freely.

| Layer | Choice | Notes |
| --- | --- | --- |
| Language | TypeScript (strict) | Shared types between pages and API |
| Web server | Express (Node.js 22 LTS) | Custom server: owns HTTP, mounts `/api`, hands every other route to Next.js |
| Frontend | Next.js (App Router), React | Admin/Manager app + server-rendered guest site |
| Styling | Tailwind CSS (suggested) |  |
| Validation | Zod (suggested) | Same schemas validate forms and API input |
| Database | MongoDB Atlas, Mumbai region (ap-south-1) | M0 free tier for dev, M10 for production |
| ODM | Mongoose (suggested) | Schemas, indexes, `weddingId` scoping helper |
| Auth | Custom JWT | Argon2id passwords, short-lived access JWT + rotating refresh token in httpOnly cookies; Google OAuth 2.0 |
| Image storage | Amazon S3 (private bucket) | Presigned PUT uploads from the browser |
| Image delivery | Amazon CloudFront | `img.makemymarriage.in`, long cache, versioned keys |
| Image processing | Sharp | Resize, WebP, strip EXIF, thumbnails |
| Invitation PNG | Satori + resvg (suggested) | Renders the design from JSX to PNG; fine for English |
| Email | Amazon SES | Verification and password reset only |
| Hosting | AWS App Runner (suggested over ECS for simplicity) | 1 vCPU / 2 GB, auto-scales 1–3 instances |
| Container registry | Amazon ECR |  |
| DNS and TLS | Route 53 + ACM | `makemymarriage.in` |
| Secrets | AWS Secrets Manager | JWT keys, Mongo URI, Google client secret |
| CI/CD | GitHub Actions | Lint, type-check, test, build, push, deploy |
| Monitoring | CloudWatch logs + Sentry (suggested) | Errors from both pages and API |
| Testing | Vitest + Supertest + Playwright (suggested) | Unit, API, end-to-end journeys |

## 3. Inside the monolith

The app is a modular monolith: each feature is a module with its own routes, controller, service and repository, and modules talk only through services. Next.js server components call services directly, so the guest site never makes an HTTP call to its own API.

### Layers

1. **Express entry** (`server/index.ts`): security headers, cookie parsing, request logging, rate limits; mounts `/api/*`; passes everything else to the Next.js request handler.
2. **Routes + middleware**: `requireAuth` (verifies the access JWT), `loadMembership(weddingId)`, `requireRole('admin')`, Zod `validate(schema)`.
3. **Controllers**: translate HTTP to service calls; no business logic.
4. **Services**: all business rules and permission checks (e.g. only Admins publish); used by both controllers and Next.js pages.
5. **Repositories**: the only code that touches Mongoose; every query takes a `weddingId`.

### Modules

| Module | Owns |
| --- | --- |
| auth | sign-up, login, Google, refresh, logout, verify email, reset password |
| team | memberships, Manager / co-admin invite links |
| weddings | couple details, slug, publish / unpublish, delete |
| events | events, venues, maps links, YouTube links |
| guests | guest list, groups, invited flag, bulk add, CSV import |
| invitations | designs, message template, PNG rendering |
| photos | presigned uploads, processing, gallery visibility |
| todos | checklist, preloaded Kerala template |
| notifications | computed reminders, activity, read state |
| public-site | read-only view of published weddings for guests |

### Folder structure

```text
make-my-marriage/
├─ server/
│  ├─ index.ts              # Express app; mounts /api, then Next.js handler
│  ├─ middleware/           # auth, roles, validate, rateLimit, errors
│  ├─ modules/
│  │  ├─ auth/              # auth.routes.ts, .controller.ts, .service.ts, .repo.ts
│  │  ├─ weddings/  events/  guests/  invitations/
│  │  └─ photos/  todos/  notifications/  team/  public-site/
│  └─ lib/                  # db, jwt, s3, ses, image (Sharp), render (Satori)
├─ src/app/                 # Next.js App Router
│  ├─ (auth)/login, signup, reset
│  ├─ (app)/w/[weddingId]/... # Admin / Manager screens
│  └─ [slug]/page.tsx       # public guest site (SSR)
├─ shared/                  # Zod schemas and types used by both sides
├─ Dockerfile
└─ .github/workflows/deploy.yml
```

### Collections added for auth

On top of the PRD's data model: `sessions` (userId, refreshTokenHash, familyId, expiresAt, revokedAt), `authTokens` (userId, type verify/reset, tokenHash, expiresAt, TTL index) and `rateLimits` (key, count, expiresAt, TTL index).

## 4. Key request flows

Six flows cover every risky path in the MVP; each is a test case in the end-to-end suite.

### 4.1 Guest opens a wedding site

1. Guest taps the link in WhatsApp; WhatsApp has already fetched the page's Open Graph tags and shows the invitation PNG as the preview.
2. Express receives `GET /<slug>` and hands it to Next.js.
3. The `[slug]` page calls `publicSite.getPublishedWedding(slug)` directly (no HTTP hop).
4. The service returns only published content; unpublished or unknown slugs return the 404 page; old slugs redirect.
5. Next.js renders HTML on the server; photos load from CloudFront; the YouTube player loads via `youtube-nocookie.com`.

### 4.2 Email + password login

1. Browser posts to `POST /api/auth/login`; rate limit checks the email and IP.
2. Service loads the user and verifies the Argon2id hash.
3. Service issues a 15-minute access JWT and a 30-day refresh token (stored hashed in `sessions`).
4. Both are set as httpOnly, Secure, SameSite=Lax cookies; the browser never reads them.
5. When the access token expires, `POST /api/auth/refresh` rotates the refresh token; reuse of an old one revokes the whole session family.

### 4.3 Google sign-in

1. `GET /api/auth/google` creates `state` and a PKCE verifier, stores them in a short-lived signed cookie, and redirects to Google.
2. Google redirects to `/api/auth/google/callback` with a code.
3. Server checks `state`, exchanges the code, and verifies the ID token (issuer, audience, expiry, `email_verified`).
4. Server finds the user by `googleId`, or links by verified email, or creates a new user.
5. Same cookies as 4.2 are issued.

### 4.4 Invite a guest over WhatsApp

1. Admin or Manager taps Invite on a guest row.
2. Browser fills the message template with the guest's invite name and opens `https://wa.me/?text=<encoded>` in the same tap (so mobile browsers don't block it).
3. In parallel it calls `PATCH /api/weddings/:id/guests/:guestId/invited` with `true`; the UI updates optimistically.
4. Undo within 5 seconds sends `false`.

### 4.5 Admin uploads photos

1. Browser asks `POST /api/weddings/:id/photos/upload-urls` for presigned S3 PUT URLs (Admin only, checks the 500-photo cap, max 20 MB, allowed types).
2. Browser uploads each file straight to S3 under `originals/<weddingId>/<uuid>`, showing per-file progress.
3. Browser calls `POST /api/weddings/:id/photos/complete` with the keys.
4. Server downloads each original, runs Sharp (rotate, strip EXIF, 2000 px WebP + 400 px thumbnail), writes to `public/<weddingId>/...`, and saves the photo record.
5. Originals are deleted after processing (S3 lifecycle rule as a safety net after 1 day).

### 4.6 Publish and regenerate the invitation

1. Admin taps Publish: `POST /api/weddings/:id/publish`.
2. Service validates required fields and copies draft content to published.
3. Service renders the invitation with Satori + resvg at 1080 × 1350 and 1200 × 630, uploads both to S3 with a new version in the key.
4. Published record points at the new image URLs, so WhatsApp's cached preview is replaced on the next share.

## 5. Authentication and security design

Custom JWT means the app owns every security detail below; each item is a launch requirement, not a nice-to-have.

### Tokens and cookies

| Item | Design |
| --- | --- |
| Password hashing | Argon2id (memory 19 MB, 2 iterations), or bcrypt cost 12 if Argon2 builds cause trouble |
| Access token | JWT, 15 minutes, claims `sub` (userId) and `sid` (session id) only; signed with a key from Secrets Manager |
| Refresh token | 256-bit random value, 30 days, stored only as a SHA-256 hash in `sessions`; rotated on every refresh |
| Reuse detection | An already-rotated refresh token revokes its whole session family |
| Cookies | `mm_at` and `mm_rt`: httpOnly, Secure, SameSite=Lax; `mm_rt` scoped to `/api/auth` |
| Logout | Revokes the session server-side and clears both cookies |
| Email tokens | Verify (24 h) and reset (30 min), single use, stored hashed, TTL index |

### Authorization

- Roles are never put in the JWT; every request loads the caller's membership for the `weddingId` in the URL, so removing a Manager takes effect immediately.
- Services re-check the role for sensitive actions (publish, photos, team, delete) even when the route middleware already did.
- Repository helpers require a `weddingId`, so an unscoped query fails at compile time.

### Request protection

- `helmet` security headers and a strict Content-Security-Policy (YouTube and CloudFront allowed).
- CSRF: SameSite=Lax cookies plus an `Origin` header check on every non-GET `/api` request.
- Rate limits stored in MongoDB (`rateLimits`) so they hold across App Runner instances: login 5 / 15 min per email + IP, sign-up and reset 3 / hour per IP, upload URLs 20 / min per user.
- Zod validation on every body, query and param; unknown fields rejected.
- S3 bucket blocks public access; CloudFront reads it via Origin Access Control; presigned URLs expire in 5 minutes and are locked to content type and size.
- Secrets only in Secrets Manager, injected as App Runner environment variables; nothing secret in the Next.js client bundle (no `NEXT_PUBLIC_` secrets).

## 6. Deployment, environments and CI/CD

Every merge to `main` ships the same Docker image to staging, and a manual approval promotes it to production.

### Environments

| Environment | App | Database | Images | Domain |
| --- | --- | --- | --- | --- |
| Local | `npm run dev` (Express + Next.js dev mode) | Docker MongoDB or Atlas M0 | LocalStack or a dev S3 bucket | `localhost:3000` |
| Staging | App Runner, 1 instance | Atlas M0 / M2 | `mm-staging-media` bucket | `staging.makemymarriage.in` |
| Production | App Runner, 1–3 instances, 1 vCPU / 2 GB | Atlas M10, daily backups, 7-day retention | `mm-prod-media` + CloudFront | `makemymarriage.in`, `img.makemymarriage.in` |

### Pipeline (GitHub Actions)

1. On pull request: install, lint, type-check, Vitest unit tests, Supertest API tests against a MongoDB service container.
2. On merge to `main`: `next build`, compile the Express server, build a multi-stage Docker image (Node 22 slim, production deps only, non-root user).
3. Push the image to ECR, tagged with the commit SHA.
4. Deploy to staging App Runner; run Playwright smoke tests for the five PRD journeys.
5. Manual approval, then deploy the same image tag to production.
6. Roll back by redeploying the previous image tag.

### Runtime configuration

- App Runner health check on `GET /api/health` (checks the MongoDB connection).
- MongoDB connection is pooled once per process and reused by Express and Next.js.
- Logs go to CloudWatch as JSON lines with a request id; Sentry captures errors from both pages and API.
- Uptime check on the guest site; alert by email if it fails twice in a row.
- S3 lifecycle: delete unprocessed originals after 1 day; versioned invitation images older than the current 2 versions deleted after 30 days.

## 7. Trade-offs and scaling path

The monolith is the right size for a free MVP built by one developer; each known limit has a planned next step that doesn't need a rewrite.

| Choice | Why it fits now | Cost | Next step when needed |
| --- | --- | --- | --- |
| Express as a Next.js custom server | One process, explicit Node backend, familiar Express middleware | Can't deploy to Vercel; Next.js upgrades need a check against the custom server | Split `/api` into its own service; the module boundaries already match |
| App Runner | No servers or load balancer to manage; HTTPS and auto-scaling built in | Less control than ECS; cold capacity costs even when idle | Move the same image to ECS Fargate |
| Image processing in the web process | No extra infrastructure | A big upload batch uses CPU and memory that page requests need | Move Sharp to a Lambda triggered by S3 uploads |
| Custom JWT auth | Full control, no vendor | Security is entirely on us (section 5) | Swap in an auth library behind the same `auth` module API |
| Rate limits in MongoDB | Works across instances without Redis | Slower than in-memory | Add ElastiCache Redis |
| Reminders computed on page load | No scheduler or queue | Can't notify users who don't open the app | Add EventBridge Scheduler + email when notifications leave the app |

Watch these numbers in production: CPU during photo processing, p95 API latency (target under 300 ms), S3 storage per wedding, and Atlas connection count.
