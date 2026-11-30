# Progress report

## What I could and could not verify

| Check | Result |
|---|---|
| Parse all 64 TypeScript/TSX files (syntax only) | **Ran: 0 errors.** The checker was confirmed to catch a deliberately broken file |
| Cross-check every local import against real exports, find unused imports | **Ran: clean** |
| SQL migration structure (balanced `$$` and brackets, every policy has a DROP before CREATE) | **Ran: clean.** This is NOT a syntax check |
| `npm install`, TypeScript type-check, ESLint, `vite build` | **NOT run.** The sandbox has no internet, so packages cannot be downloaded (`ENOTFOUND registry.npmjs.org`) |
| Running the SQL migrations on PostgreSQL | **NOT run.** No PostgreSQL available here |
| Student, teacher, admin and payment flows | **NOT run.** Use `TESTING.md` |

So the production build has **not** been proven. Run `npm install && npm run typecheck && npm run lint && npm run build` once on a machine with internet (Vercel's build log does this too) and send me any error.

## Bugs found and fixed

1. **"No active attempt found" / "Test not found"**: the Start button opened `/student/test/<attempt id>/run`, but the runner treated that id as a *test* id. The runner now takes the attempt id and loads it through `get_attempt_questions`.
2. **Timer auto-submit never worked**: `auto_submit_test_attempt` changed the status first, then called the submit function, which refused because the status was no longer "in progress". Rewritten as one function.
3. **Unlimited attempts impossible**: `max_attempts` was a required number. Empty (NULL) now means unlimited in the database, forms, instructions page and preview.
4. **Unanswered questions were not counted** unless a row had been saved. They are counted now.
5. **Timer used the phone clock**. It now uses the server deadline.
6. **Editing a question erased options** and detached every student's past answers. Options are now updated in place.
7. **Contact form did nothing** (fake delay). It now saves messages; admins read them in Contact Messages.
8. **Settings page was static.** Contact and payment details are now editable.
9. **No `vercel.json`**: refreshing any inner page on Vercel would 404. Added.
10. **No password reset** and email links could not sign users in. Added forgot/reset pages and enabled link detection.
11. **Storage bucket for images was never created** by any migration. Added (migration 13).
12. **First admin could not be created on a fresh project** (migration 03 uses a fixed user id). Documented the safe method; the profile guard now allows SQL-editor changes.

## Security issues found and fixed (migration 12)

- Students could read `is_correct` for every question (answer leak). Closed. Students now get questions without answers, and answers/explanations only after submitting.
- Students could edit their own score and status, and rewrite saved answers. Direct writes removed; saving goes through checked functions.
- The grading function was callable by anyone. Access removed.
- A pending teacher could approve themselves. Blocked by a trigger.
- A suspended user could reactivate themselves. Blocked.
- Teachers could write questions in any subject, and edit other teachers' tests. Now limited to assigned subjects and own tests.
- Students could read unpublished tests and every question with explanations. Closed.

## New database objects

Migration 11 (earlier): packages, coupons, payments, subscriptions, notifications and their functions.
Migration 12: see the header comment of the file. Adds `contact_messages`, `site_settings`, per-subject subscriptions, attempt functions `start_test_attempt`, `get_attempt_questions`, `save_answers`, `submit_test_attempt`, `auto_submit_test_attempt`, `get_attempt_review`, `get_my_access`, `can_access_test`, `get_subject_counts`.
Migration 13: `question-images` storage bucket and policies.

## Not done / still open

- **Duplicate-question prevention** is not implemented (existing databases may already contain duplicates).
- **Option images**: admin question form supports them; the teacher form keeps existing option images but cannot add new ones.
- **Mobile review of every page**: only the new and rewritten pages (test runner, result, plans, checkout, admin pages I added) were designed mobile-first. The older admin pages were not re-audited.
- **Student performance analytics** is limited to the dashboard average and history. No subject-wise charts.
- **Teacher registration details** may not save when email confirmation is ON (no session at sign-up time).
- `get_email_by_identifier` lets anyone turn a username into an email address (account lookup). Consider restricting it.
- Sign-up derives a username from the email; two people with the same email prefix may collide.
- No rate limiting or CAPTCHA on sign-up, login or contact form.
- No automated tests.
- Razorpay is not connected (deliberately). See `DEPLOYMENT.md` section D.

## Is it production-ready?

**Not yet proven.** The design is sound and the known holes are closed in code, but I have not compiled it, built it or run the SQL. Before real students use it: run the build, run migrations 11-13, work through `TESTING.md` (especially the security checks in section 4), then decide.
