-- SBM security self-check.  Paste ALL of this into Supabase > SQL Editor and run once.
-- It changes nothing: everything is rolled back at the end.
-- It uses real accounts from your database: one student, and (if they exist) a pending teacher.
-- Result: one row per test with PASS / FAIL / SKIP. Send me any FAIL rows.
-- NOTE: this script was written without being able to run it. If it errors, send me the message.

begin;

create temp table sec_results (n int, test text, result text, detail text);

do $$
declare
  v_student uuid;
  v_pending uuid;
  v_n bigint;
  v_err text;
  v_cnt int;
  v_claims text;
begin
  select id into v_student from public.profiles where role = 'student' limit 1;
  select user_id into v_pending from public.teacher_profiles where status = 'pending' limit 1;

  if v_student is null then
    insert into sec_results values (0, 'setup', 'SKIP', 'No student account exists yet. Register one student and run again.');
    return;
  end if;

  v_claims := json_build_object('sub', v_student, 'role', 'authenticated')::text;

  -- 1. student cannot read question options (which hold the correct answers)
  perform set_config('request.jwt.claims', v_claims, true);
  perform set_config('request.jwt.claim.sub', v_student::text, true);
  set local role authenticated;
  begin
    select count(*) into v_n from public.question_options;
    v_err := null;
  exception when others then
    v_n := 0; v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (1, 'student cannot read question_options (answer leak)',
    case when v_n = 0 then 'PASS' else 'FAIL' end, coalesce(v_err, v_n || ' rows visible'));

  -- 2. student cannot read the question table directly
  set local role authenticated;
  begin
    select count(*) into v_n from public.questions;
    v_err := null;
  exception when others then
    v_n := 0; v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (2, 'student cannot read questions directly',
    case when v_n = 0 then 'PASS' else 'FAIL' end, coalesce(v_err, v_n || ' rows visible'));

  -- 3. student cannot change an attempt score
  set local role authenticated;
  begin
    update public.test_attempts set score = 9999 where student_id = v_student;
    get diagnostics v_cnt = row_count;
    v_err := null;
  exception when others then
    v_cnt := 0; v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (3, 'student cannot edit own attempt score',
    case when v_cnt = 0 then 'PASS' else 'FAIL' end, coalesce(v_err, v_cnt || ' rows changed'));

  -- 4. student cannot insert an attempt directly
  set local role authenticated;
  begin
    insert into public.test_attempts (test_id, student_id, status)
    select id, v_student, 'in_progress' from public.mock_tests limit 1;
    get diagnostics v_cnt = row_count;
    v_err := null;
  exception when others then
    v_cnt := 0; v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (4, 'student cannot insert attempts directly',
    case when v_cnt = 0 then 'PASS' else 'FAIL' end, coalesce(v_err, v_cnt || ' rows inserted'));

  -- 5. student cannot call the old grading function
  set local role authenticated;
  begin
    perform public.grade_attempt('00000000-0000-0000-0000-000000000000'::uuid);
    v_err := null;
  exception when others then
    v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (5, 'student cannot call grade_attempt',
    case when v_err is not null then 'PASS' else 'FAIL' end, coalesce(v_err, 'call succeeded'));

  -- 6. student cannot make themselves premium
  set local role authenticated;
  begin
    update public.profiles set subscription_status = not subscription_status where id = v_student;
    v_err := null;
  exception when others then
    v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (6, 'student cannot set own subscription_status',
    case when v_err like 'Only administrators%' then 'PASS' else 'FAIL' end, coalesce(v_err, 'update allowed'));

  -- 7. student cannot change own role
  set local role authenticated;
  begin
    update public.profiles set role = 'admin' where id = v_student;
    v_err := null;
  exception when others then
    v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (7, 'student cannot make themselves admin',
    case when v_err like 'Only administrators%' then 'PASS' else 'FAIL' end, coalesce(v_err, 'update allowed'));

  -- 8. student cannot change own account status
  set local role authenticated;
  begin
    update public.profiles set account_status = 'suspended' where id = v_student;
    v_err := null;
  exception when others then
    v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (8, 'student cannot change own account_status',
    case when v_err like 'Only administrators%' then 'PASS' else 'FAIL' end, coalesce(v_err, 'update allowed'));

  -- 9. student cannot approve payments
  set local role authenticated;
  begin
    perform public.admin_review_payment('00000000-0000-0000-0000-000000000000'::uuid, true, '');
    v_err := null;
  exception when others then
    v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (9, 'student cannot approve payments',
    case when v_err like 'Only administrators%' then 'PASS' else 'FAIL' end, coalesce(v_err, 'call succeeded'));

  -- 10. student cannot grant subscriptions
  set local role authenticated;
  begin
    perform public.admin_grant_subscription(v_student, null, 30, '{}'::uuid[]);
    v_err := null;
  exception when others then
    v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (10, 'student cannot grant subscriptions',
    case when v_err like 'Only administrators%' then 'PASS' else 'FAIL' end, coalesce(v_err, 'call succeeded'));

  -- 11. student sees no other student's attempts
  set local role authenticated;
  begin
    select count(*) into v_n from public.test_attempts where student_id <> v_student;
    v_err := null;
  exception when others then
    v_n := 0; v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (11, 'student cannot see other students attempts',
    case when v_n = 0 then 'PASS' else 'FAIL' end, coalesce(v_err, v_n || ' rows visible'));

  -- 12. student sees no other student's payments
  set local role authenticated;
  begin
    select count(*) into v_n from public.payments where user_id <> v_student;
    v_err := null;
  exception when others then
    v_n := 0; v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (12, 'student cannot see other students payments',
    case when v_n = 0 then 'PASS' else 'FAIL' end, coalesce(v_err, v_n || ' rows visible'));

  -- 13. student cannot see unpublished tests
  set local role authenticated;
  begin
    select count(*) into v_n from public.mock_tests where not is_published and created_by is distinct from v_student;
    v_err := null;
  exception when others then
    v_n := 0; v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (13, 'student cannot see unpublished tests',
    case when v_n = 0 then 'PASS' else 'FAIL' end, coalesce(v_err, v_n || ' rows visible'));

  -- 14. a signed-out visitor cannot read payments or attempts
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
  begin
    select (select count(*) from public.payments) + (select count(*) from public.test_attempts) into v_n;
    v_err := null;
  exception when others then
    v_n := 0; v_err := sqlerrm;
  end;
  reset role;
  insert into sec_results values (14, 'signed-out visitor cannot read payments or attempts',
    case when v_n = 0 then 'PASS' else 'FAIL' end, coalesce(v_err, v_n || ' rows visible'));

  -- 15. pending teacher cannot approve themselves
  if v_pending is null then
    insert into sec_results values (15, 'pending teacher cannot self-approve', 'SKIP', 'No pending teacher exists. Register a teacher and run again.');
  else
    perform set_config('request.jwt.claims', json_build_object('sub', v_pending, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_pending::text, true);
    set local role authenticated;
    begin
      update public.teacher_profiles set status = 'approved' where user_id = v_pending;
      v_err := null;
    exception when others then
      v_err := sqlerrm;
    end;
    reset role;
    insert into sec_results values (15, 'pending teacher cannot self-approve',
      case when v_err like 'Only administrators%' then 'PASS' else 'FAIL' end, coalesce(v_err, 'update allowed'));
  end if;
end $$;

select n, test, result, detail from sec_results order by n;

rollback;
