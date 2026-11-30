# Deployment guide (Supabase + Vercel)

Written for doing everything from a phone browser. Do the steps in order.

## A. Supabase (database and login)

1. Open https://supabase.com/dashboard and create a project (or open your existing one).
2. Open **SQL Editor** > **New query**.
3. Run the migration files **one at a time, in this order**. Open each file from the `supabase/migrations` folder, copy all of it, paste, tap **Run**:
   - `..._01_core_schema.sql` up to `..._10_question_bank_multilingual_hierarchy.sql` (skip any you already ran)
   - `20260910000000_11_monetization_notifications.sql`
   - `20260911000000_12_attempts_security_packages_contact.sql`
   - `20260911000100_13_storage_question_images.sql`
   - `20260911000200_14_duplicate_question_check.sql`
   After the files, run `supabase/tests/security_checks.sql` (see `TESTING.md`). Every row must say PASS.
4. If a file shows an error, STOP and send me the exact message. Do not run later files.
5. **Create the first admin.** Do this safely:
   - FIRST turn "Confirm email" ON (step 7 below) so nobody can register with an email they do not own.
   - Old migrations 03 and 09 promote a fixed user id and the email `teamnotes.common@gmail.com`, but only once, at the moment they are run. If that email is yours, it is promoted automatically when the account exists at that time. Otherwise use the method below.
   - Open the website, tap Register, and create your own account with your real email. Confirm it from the email.
   - In SQL Editor run (change the email):
     ```sql
     update public.profiles set role = 'admin' where email = 'you@example.com';
     ```
   - Sign out and sign in again. You will see the admin panel.
   - **Check that only the people you expect are admins:**
     ```sql
     select email, role from public.profiles where role = 'admin';
     ```
     If you see an email you do not recognise, demote it with `update public.profiles set role = 'student' where email = '...';` and tell me.
   - Admin accounts can never be created from the public Register page.
6. **Authentication settings** (Authentication > URL Configuration):
   - **Site URL**: `https://YOUR-DOMAIN` (your Vercel address or custom domain)
   - **Redirect URLs**: add `https://YOUR-DOMAIN/**`
   - While testing you may also add `http://localhost:5173/**`
7. **Email** (Authentication > Providers > Email):
   - "Confirm email" ON is recommended for production. Students must click the email link before signing in.
   - Note: the built-in Supabase email sender has a very low hourly limit. For real users set up your own SMTP (Authentication > Emails > SMTP Settings).
   - Teachers: their qualification details are saved at sign-up. If "Confirm email" is ON these details may not save (no session yet). Teachers can enter them again in their profile.
8. **Keys** (Project Settings > API): copy the **Project URL** and the **anon / publishable** key. Never copy the `service_role` key into this project or Vercel.

## B. Vercel (website)

1. Put the project in a GitHub repository (the folder that contains `package.json`). The `.env` file must NOT be uploaded (it is already in `.gitignore`).
2. Open https://vercel.com > **Add New** > **Project** > choose the repository.
3. Settings Vercel should detect automatically (already set in `vercel.json`):
   - Framework: Vite
   - Build command: `npm run build`
   - Output directory: `dist`
4. Under **Environment Variables** add:
   - `VITE_SUPABASE_URL` = your Project URL
   - `VITE_SUPABASE_ANON_KEY` = your anon/publishable key
5. Tap **Deploy**.
6. Go back to Supabase (step A6) and put your final Vercel address in Site URL and Redirect URLs. Password reset and email links will not work until this is done.
7. Custom domain: Vercel > Project > Settings > Domains. Then update Supabase Site URL again.

## C. First setup inside the app (as admin)

1. **Settings**: fill in contact details and your **UPI ID** and payee name (students see these at checkout).
2. **Structure**: create Category, Board, Exam, Class, Subject, Chapter, Topic.
3. **Packages**: check the prices. The starter prices (One Subject 149, Three Subjects 349, All Subjects 299/799/2499) are only placeholders. Change them.
4. Add questions, build a mock test, set **Max Attempts** (tick "Unlimited attempts" if needed), publish it.
5. Test with a separate student account before announcing the site.

## D. Things that are NOT automatic

- **Online payments.** Payments are manual UPI: the student pays and enters the transaction ID, and an admin approves it in Admin > Payments. No Razorpay is connected. If you want it later it needs a server-side function (Supabase Edge Function) that creates the order with your secret key and a webhook that verifies the payment signature before activating a plan. The secret key must never be in this project's frontend.
- **Spam protection** on the Contact form. Anyone can submit it. Add a CAPTCHA if spam appears.
- **Math formulas** use the KaTeX library loaded from a public CDN (jsDelivr, pinned version). If that CDN is blocked, formulas show as plain text.
- **Backups.** Turn on Supabase backups (paid plans) or export data regularly.

## E. Updating the site later

Push changes to GitHub. Vercel redeploys automatically. For database changes, add a NEW numbered migration file and run it in the SQL editor. Never edit a migration that was already run.
