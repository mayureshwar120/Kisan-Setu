# KisanSetu PostgreSQL Setup Guide (No Docker / WSL Required)

KisanSetu uses PostgreSQL with Drizzle ORM. You can connect any standard hosted PostgreSQL database (such as **Neon**, **Supabase**, **Render**, or **Railway**) in under 5 minutes without installing Docker or WSL.

---

## 1. Create a Hosted PostgreSQL Database

1. Sign up for a free PostgreSQL database at **Neon** (`https://neon.tech`), **Supabase** (`https://supabase.com`), or **Render** (`https://render.com`).
2. Copy the PostgreSQL connection string (`postgres://...` or `postgresql://...`).

---

## 2. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Set the required server-side variables in `.env.local`:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require
DATABASE_SSL=true
DATABASE_POOL_MAX=10

# Required in production (32+ random characters)
AUTH_SESSION_SECRET=replace-with-at-least-32-random-characters
APP_BASE_URL=http://localhost:3000
```

### Optional Provider Credentials (Authentication)

- **Google OAuth:**
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
  - Add `<APP_BASE_URL>/api/v1/auth/google/callback` as an Authorized Redirect URI in Google Cloud Console.
- **Email OTP (Resend):**
  - `RESEND_API_KEY`
  - `AUTH_EMAIL_FROM`
- **Mobile SMS OTP (MSG91 for `+91` or Twilio):**
  - `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, `MSG91_SENDER_ID`
  - Or set `SMS_PROVIDER=twilio` with `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`.
  - In `NODE_ENV=development`, Email/SMS fall back to a development-only mock provider if credentials are omitted.

---

## 3. Apply Migrations & Seed Reference Data

Run the Drizzle migrations in order (`0000` through `0004`):

```bash
npm run db:migrate
```

Seed the reference data (36 States/UTs, Maharashtra pilot districts, agriculture departments, sectors, and standard document types — 0 fabricated schemes):

```bash
npm run db:seed
```

---

## 4. Verify the Database

Run the Stage 5 verification script against your configured `DATABASE_URL`:

```bash
npm run db:verify:stage5
```

Check API health locally:

```bash
npm run dev
# Visit http://localhost:3000/api/v1/health
```

---

## 5. Run Live PostgreSQL Integration Tests (Optional)

Point `TEST_DATABASE_URL` to a dedicated test database (with migrations + seed applied) and run:

```bash
TEST_DATABASE_URL="postgresql://..." npm run test:db
```

---

## 6. Frontend API Modes

- `NEXT_PUBLIC_API_MODE=local` (default): Uses client store/development fixtures so the UI works even without a database.
- `NEXT_PUBLIC_API_MODE=remote`: Reads public schemes, search, states, coverage, and eligibility directly from `/api/v1/*` (PostgreSQL).
- `NEXT_PUBLIC_API_MODE=hybrid`: Prefers `/api/v1/*` and falls back to local state if offline or database is unreachable.
