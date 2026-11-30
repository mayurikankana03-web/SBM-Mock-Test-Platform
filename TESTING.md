# Testing guide

No automated test suite exists in this project. Nothing below has been run against a live database by me. Use this checklist after deploying, with three test accounts: one student, one teacher (approved), one admin.

## 1. Student test journey

| Step | Expected |
|---|---|
| Register as student, sign in | Student dashboard opens |
| Test Catalog > open a free test > Start | Test runner opens; address ends in `/run` and the id in it is an attempt id |
| Answer 2 questions, refresh the page | Same attempt reopens, answers and timer are kept |
| Open Start again from Instructions | Button says **Resume Test**; no second attempt is created |
| Submit with some questions blank | Result shows blank ones as Unanswered; marks and negative marks are correct |
| Tap Back after submitting | Cannot change answers |
| Let the timer reach 0 on a short test (set 1 minute) | Test auto-submits; result shows **Auto-submitted** |
| Close the browser during a test, return after the time is over | Opening the test shows the result, not an error |
| Two different students attempt the same test at the same time | Both work; scores are independent |

## 2. Attempt limits

| Setting | Expected |
|---|---|
| Max attempts = 1 | After one finished attempt, Start shows "Max Attempts Reached" and the database refuses too |
| Max attempts = 3 | Allows exactly 3 finished attempts |
| **Unlimited attempts** ticked | Never blocked; Instructions shows "Unlimited" |
| Unfinished attempt + limit reached | Resume still works |

## 3. Packages and payments

1. Admin > Packages: confirm One Subject, Three Subjects, All Subjects plans exist.
2. Student > Plans & Billing > One Subject: you must pick exactly 1 subject. Three Subjects: exactly 3.
3. Apply a coupon: price drops; a used coupon cannot be reused by the same student; an expired or full coupon is refused.
4. Submit a payment with a transaction ID. Admin > Payments shows it as pending. A second submission while one is pending is refused.
5. Admin approves: student gets a notification and the chosen subjects' premium tests unlock; other subjects' premium tests stay locked.
6. Admin rejects: student sees the reason; the coupon use is returned.
7. A 100% coupon activates immediately with no payment.
8. Admin > Subscriptions: grant and revoke work; expired subscriptions switch off.

## 4. Security checks (run in Supabase SQL Editor)

**Easiest: run `supabase/tests/security_checks.sql`.** Paste the whole file and run it. It changes nothing (rolls back) and prints one PASS / FAIL / SKIP row per test, covering: students cannot read answers, edit scores, insert attempts, call grading, make themselves premium/admin, approve payments, grant subscriptions or see other people's data; signed-out visitors see nothing; a pending teacher cannot self-approve. SKIP means the needed account does not exist yet (register one and rerun). It was written without being able to run it, so if it shows an SQL error, send me the message.

The manual blocks below do the same checks one by one.

Replace `STUDENT-UUID` with a real student id from `select id, email from public.profiles;`. Each block ends with `rollback`, so nothing is saved.

```sql
-- A. A student must NOT see correct answers (expect 0 rows or an error)
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"STUDENT-UUID","role":"authenticated"}', true);
select id, is_correct from public.question_options limit 5;
rollback;

-- B. A student must NOT be able to change a score (expect an error or 0 rows updated)
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"STUDENT-UUID","role":"authenticated"}', true);
update public.test_attempts set score = 9999 where student_id = 'STUDENT-UUID';
rollback;

-- C. A student must NOT be able to run the old grading function (expect permission denied)
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"STUDENT-UUID","role":"authenticated"}', true);
select public.grade_attempt('00000000-0000-0000-0000-000000000000');
rollback;

-- D. A student must NOT be able to make themselves premium or reactivate (expect errors)
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"STUDENT-UUID","role":"authenticated"}', true);
update public.profiles set subscription_status = true where id = 'STUDENT-UUID';
rollback;
```

Teacher checks (use a teacher id):
- A **pending** teacher updating their own `teacher_profiles.status` to `approved` must fail.
- An approved teacher inserting a question for a subject that is not assigned to them must fail.
- A teacher editing another teacher's mock test must fail.

Admin checks: a student calling `admin_review_payment` or `admin_grant_subscription` must fail with "Only administrators...".

## 4b. Question bank

| Check | Expected |
|---|---|
| Add question: choose Category > Board > Exam > Class > Subject > Chapter > Topic | Each list only shows items under the one above; changing a higher level clears the lower ones |
| Save a question whose text already exists in the same subject | Asks "Save it anyway?"; saving a different text does not ask |
| Edit a question and save; then open an old result of a student who answered it | The student's chosen option is still shown (options are updated, not recreated) |
| Add an image to a question and to an option (admin), then view it in a test | Both images show |
| Teacher: try a subject not assigned to them | Not listed; direct database insert is refused |
| Search and page through more than 20 questions | Search filters; Next/Previous work |
| Write `$x^2 + 3$` in a question | Shows as a formula (needs internet for the formula library) |

## 5. Mobile checks (Android Chrome)

- Test runner: options are easy to tap, the Previous / list / Next bar stays at the bottom, the list button opens the question grid, the timer stays visible.
- Plans: checkout opens and scrolls; subject buttons are tappable.
- Admin tables scroll sideways inside their own box and do not stretch the whole page.

## 6. Account flow

- Sign up > confirmation email > link opens the site.
- Forgot password > email > link opens `/reset-password` > new password > sign in.
- Open any inner page (for example `/student/tests`) and refresh. It must not show a 404.
