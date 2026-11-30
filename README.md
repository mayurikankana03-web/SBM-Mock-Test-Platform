# SBM Mock Test Platform

Online mock-test platform for students, teachers and administrators.

**Stack:** React 18, TypeScript, Vite, Tailwind CSS, React Router, Supabase (Auth, PostgreSQL, Row Level Security, Storage), Lucide icons.
There is no separate backend server. All rules that matter (scoring, attempt limits, timer, prices, coupons, premium access) run inside PostgreSQL functions.

## Run locally

```bash
npm install
cp .env.example .env     # then fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```

Other commands: `npm run typecheck`, `npm run lint`, `npm run build`.

## Database

SQL files are in `supabase/migrations` and must be run in order (see `DEPLOYMENT.md`). Never edit a migration that has already been run; add a new one.

## Roles

- **Student**: free and premium tests, results, history, plans and payments, notifications.
- **Teacher**: needs admin approval. Can only create questions for subjects assigned to them, and manage their own tests.
- **Admin**: everything, including packages, coupons, payments, subscriptions, notifications, contact messages and settings.

## How the main rules work

- **Attempts**: `mock_tests.max_attempts` is a number, or empty (NULL) for unlimited. Only finished attempts count. An unfinished attempt is resumed, never duplicated.
- **Test timer**: the database sets the deadline from the server clock. Answers are rejected after the deadline (30 seconds grace) and the attempt is auto-submitted.
- **Scoring**: calculated only in `_finalize_attempt`. Students cannot read correct answers until the attempt is finished.
- **Packages**: a package can cover all subjects or any N subjects the student chooses. Access is checked per subject.
- **Payments**: manual UPI. The student submits the transaction ID, an admin approves, then the subscription starts.

## Documents

- `DEPLOYMENT.md` – Supabase and Vercel steps
- `TESTING.md` – manual test checklist and security checks
- `PROGRESS_REPORT.md` – what was done, what was verified, what is still open
