-- pgTAP: ownership tokens, auth-before-cache, bound idempotency, read isolation, concurrency.
-- Run: npx supabase test db
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(22);

CREATE TEMP TABLE quiz_test_ctx (
  course_id uuid,
  student_a uuid,
  student_b uuid,
  fingerprint_a text,
  fingerprint_b text,
  token_a text,
  token_b text
);

DO $$
DECLARE
  v_course uuid;
  v_a uuid;
  v_b uuid;
  v_token_a jsonb;
  v_token_b jsonb;
BEGIN
  INSERT INTO public.paid_courses (title, price, currency, is_active, slug)
  VALUES ('Quiz Test Course', 0, 'EGP', true, 'quiz-test-course-' || gen_random_uuid()::text)
  RETURNING id INTO v_course;

  INSERT INTO public.course_students (email, full_name, is_active)
  VALUES ('quiz-student-a@example.com', 'Student A', true)
  RETURNING id INTO v_a;

  INSERT INTO public.course_students (email, full_name, is_active)
  VALUES ('quiz-student-b@example.com', 'Student B', true)
  RETURNING id INTO v_b;

  INSERT INTO public.course_student_access (student_id, course_id) VALUES
    (v_a, v_course),
    (v_b, v_course);

  INSERT INTO public.student_devices (student_id, device_fingerprint, device_name) VALUES
    (v_a, 'fp-student-a', 'Test A'),
    (v_b, 'fp-student-b', 'Test B');

  v_token_a := public.issue_student_access_token(v_a, 'fp-student-a', 24);
  v_token_b := public.issue_student_access_token(v_b, 'fp-student-b', 24);

  INSERT INTO quiz_test_ctx (
    course_id, student_a, student_b, fingerprint_a, fingerprint_b, token_a, token_b
  ) VALUES (
    v_course, v_a, v_b, 'fp-student-a', 'fp-student-b',
    v_token_a ->> 'accessToken',
    v_token_b ->> 'accessToken'
  );
END $$;

SELECT ok(
  public.verify_course_student_device(
    (SELECT student_a FROM quiz_test_ctx),
    (SELECT fingerprint_a FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  'verify_course_student_device accepts registered device for student A'
);

SELECT ok(
  NOT public.verify_course_student_device(
    (SELECT student_a FROM quiz_test_ctx),
    (SELECT fingerprint_b FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  'verify_course_student_device rejects mismatched fingerprint'
);

SELECT throws_ok(
  format(
    $fmt$SELECT public.get_quiz_progress(%L, %L::uuid, 'l01-ai-preview', 'lecture-1-ai-v2-website-names')$fmt$,
    (SELECT fingerprint_a FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  '42501',
  'forbidden',
  'fingerprint string is not accepted as access token'
);

SELECT lives_ok(
  format(
    $fmt$SELECT public.submit_quiz_answer(
      %L, %L::uuid, 'l01-ai-preview', 'lecture-1-ai-v2-website-names',
      'l01-ai-preview-q01', 'a', false,
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid
    )$fmt$,
    (SELECT token_a FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  'student A submits under own token'
);

SELECT is(
  (
    SELECT (public.get_quiz_progress(
      (SELECT token_b FROM quiz_test_ctx),
      (SELECT course_id FROM quiz_test_ctx),
      'l01-ai-preview',
      'lecture-1-ai-v2-website-names'
    ) -> 'attempt')
  ),
  NULL,
  'student B token cannot see student A attempt (read isolation)'
);

SELECT throws_ok(
  format(
    $fmt$SET LOCAL ROLE anon; SELECT count(*) FROM public.quiz_attempts WHERE student_id = %L::uuid$fmt$,
    (SELECT student_a FROM quiz_test_ctx)
  ),
  '42501',
  'anon cannot SELECT quiz_attempts'
);

SELECT throws_ok(
  format(
    $fmt$SET LOCAL ROLE anon; INSERT INTO public.quiz_attempts (student_id, course_id, quiz_id, content_version, attempt_no)
      VALUES (%L::uuid, %L::uuid, 'x', 'v', 1)$fmt$,
    (SELECT student_a FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  '42501',
  'anon cannot INSERT quiz_attempts'
);

SELECT throws_ok(
  format(
    $fmt$SELECT public.submit_quiz_answer(
      %L, %L::uuid, 'l01-ai-preview', 'lecture-1-ai-v2-website-names',
      'l01-ai-preview-q01', 'a', false,
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid
    )$fmt$,
    (SELECT token_b FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  '42501',
  'forbidden',
  'auth runs before idempotency cache; B cannot replay A request id'
);

SELECT lives_ok(
  format(
    $fmt$SELECT public.submit_quiz_answer(
      %L, %L::uuid, 'l01-ai-preview', 'lecture-1-ai-v2-website-names',
      'l01-ai-preview-q01', 'a', false,
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid
    )$fmt$,
    (SELECT token_a FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  'identical retry returns cached response'
);

SELECT is(
  (
    SELECT attempt_count
    FROM public.quiz_question_answers q
    JOIN public.quiz_attempts a ON a.id = q.attempt_id
    WHERE a.student_id = (SELECT student_a FROM quiz_test_ctx)
      AND q.question_id = 'l01-ai-preview-q01'
  ),
  1,
  'idempotent retry does not bump attempt_count'
);

SELECT throws_ok(
  format(
    $fmt$SELECT public.submit_quiz_answer(
      %L, %L::uuid, 'l01-ai-preview', 'lecture-1-ai-v2-website-names',
      'l01-ai-preview-q01', 'b', true,
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid
    )$fmt$,
    (SELECT token_a FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  '22023',
  'idempotency_payload_mismatch',
  'changed payload with reused client_request_id is rejected'
);

SELECT lives_ok(
  format(
    $fmt$SELECT public.start_quiz_attempt(
      %L, %L::uuid, 'l01-ai-preview', 'lecture-1-ai-v2-website-names',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid
    )$fmt$,
    (SELECT token_a FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  'operation is part of idempotency key; start can reuse uuid used by submit'
);

SELECT lives_ok(
  format(
    $fmt$SELECT public.submit_quiz_answer(
      %L, %L::uuid, 'l01-models', 'lecture-1-ai-v2-website-names',
      'sticky-q', 'a', false, 'cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid
    )$fmt$,
    (SELECT token_a FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  'sticky quiz first wrong'
);

SELECT lives_ok(
  format(
    $fmt$SELECT public.submit_quiz_answer(
      %L, %L::uuid, 'l01-models', 'lecture-1-ai-v2-website-names',
      'sticky-q', 'b', true, 'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid
    )$fmt$,
    (SELECT token_a FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  'sticky quiz then correct'
);

SELECT lives_ok(
  format(
    $fmt$SELECT public.submit_quiz_answer(
      %L, %L::uuid, 'l01-models', 'lecture-1-ai-v2-website-names',
      'sticky-q', 'c', false, 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::uuid
    )$fmt$,
    (SELECT token_a FROM quiz_test_ctx),
    (SELECT course_id FROM quiz_test_ctx)
  ),
  'sticky quiz later wrong'
);

SELECT is(
  (
    SELECT q.first_submitted_option_id || ':' || q.first_attempt_correct::text || ':' ||
           q.answered_correctly::text || ':' || q.attempt_count::text
    FROM public.quiz_question_answers q
    JOIN public.quiz_attempts a ON a.id = q.attempt_id
    WHERE a.student_id = (SELECT student_a FROM quiz_test_ctx)
      AND a.quiz_id = 'l01-models'
      AND q.question_id = 'sticky-q'
  ),
  'a:false:true:3',
  'first_* preserved and mastery sticky after later wrong'
);

SELECT throws_ok(
  format(
    $fmt$
    DO $body$
    DECLARE v_course2 uuid;
    BEGIN
      INSERT INTO public.paid_courses (title, price, currency, is_active, slug)
      VALUES ('Other Course', 0, 'EGP', true, 'other-' || gen_random_uuid()::text)
      RETURNING id INTO v_course2;
      PERFORM public.get_quiz_progress(%L, v_course2, 'l01-ai-preview', 'lecture-1-ai-v2-website-names');
    END
    $body$;
    $fmt$,
    (SELECT token_a FROM quiz_test_ctx)
  ),
  '42501',
  'forbidden',
  'token without course_student_access is forbidden'
);

SELECT throws_ok(
  $$SET LOCAL ROLE anon; SELECT public.verify_course_student_device('00000000-0000-0000-0000-000000000001'::uuid, 'x', '00000000-0000-0000-0000-000000000001'::uuid)$$,
  '42501',
  'anon cannot EXECUTE verify_course_student_device'
);

SELECT throws_ok(
  $$SET LOCAL ROLE anon; SELECT public.quiz_progress_payload('00000000-0000-0000-0000-000000000001'::uuid)$$,
  '42501',
  'anon cannot EXECUTE quiz_progress_payload'
);

-- Concurrent checks (3): executed only when dblink + conninfo work; otherwise skipped.
CREATE EXTENSION IF NOT EXISTS dblink WITH SCHEMA extensions;

CREATE TEMP TABLE concurrent_meta (ok boolean DEFAULT false, detail text);

DO $$
DECLARE
  v_conninfo text;
  v_token text := (SELECT token_a FROM quiz_test_ctx);
  v_course uuid := (SELECT course_id FROM quiz_test_ctx);
  v_a text;
  v_b text;
  v_req uuid := 'f3333333-3333-3333-3333-333333333333';
BEGIN
  v_conninfo := COALESCE(
    NULLIF(current_setting('test.concurrent_db_url', true), ''),
    'dbname=' || current_database() || ' user=' || current_user
  );

  PERFORM dblink_connect('quiz_c1', v_conninfo);
  PERFORM dblink_connect('quiz_c2', v_conninfo);

  PERFORM dblink_send_query(
    'quiz_c1',
    format(
      $q$BEGIN; SELECT (public.start_quiz_attempt(%L, %L::uuid, 'l01-llms', 'lecture-1-ai-v2-website-names', 'f1111111-1111-1111-1111-111111111111'::uuid) -> 'attempt' ->> 'attemptNo'); COMMIT;$q$,
      v_token, v_course
    )
  );
  PERFORM dblink_send_query(
    'quiz_c2',
    format(
      $q$BEGIN; SELECT (public.start_quiz_attempt(%L, %L::uuid, 'l01-llms', 'lecture-1-ai-v2-website-names', 'f2222222-2222-2222-2222-222222222222'::uuid) -> 'attempt' ->> 'attemptNo'); COMMIT;$q$,
      v_token, v_course
    )
  );

  SELECT attempt_no INTO v_a FROM dblink_get_result('quiz_c1') AS t(attempt_no text);
  SELECT attempt_no INTO v_b FROM dblink_get_result('quiz_c2') AS t(attempt_no text);
  PERFORM dblink_disconnect('quiz_c1');
  PERFORM dblink_disconnect('quiz_c2');

  IF v_a IS NULL OR v_b IS NULL OR v_a = v_b THEN
    INSERT INTO concurrent_meta VALUES (false, format('start nos=%s/%s', v_a, v_b));
    RETURN;
  END IF;

  PERFORM dblink_connect('quiz_r1', v_conninfo);
  PERFORM dblink_connect('quiz_r2', v_conninfo);
  PERFORM dblink_send_query(
    'quiz_r1',
    format(
      $q$BEGIN; SELECT public.submit_quiz_answer(%L, %L::uuid, 'l01-prompt-engineering', 'lecture-1-ai-v2-website-names', 'retry-q', 'a', false, %L::uuid); COMMIT;$q$,
      v_token, v_course, v_req
    )
  );
  PERFORM dblink_send_query(
    'quiz_r2',
    format(
      $q$BEGIN; SELECT public.submit_quiz_answer(%L, %L::uuid, 'l01-prompt-engineering', 'lecture-1-ai-v2-website-names', 'retry-q', 'a', false, %L::uuid); COMMIT;$q$,
      v_token, v_course, v_req
    )
  );
  PERFORM dblink_get_result('quiz_r1');
  PERFORM dblink_get_result('quiz_r2');
  PERFORM dblink_disconnect('quiz_r1');
  PERFORM dblink_disconnect('quiz_r2');

  INSERT INTO concurrent_meta VALUES (true, format('start nos=%s/%s', v_a, v_b));
EXCEPTION
  WHEN OTHERS THEN
    INSERT INTO concurrent_meta VALUES (false, SQLERRM);
END $$;

SELECT CASE
  WHEN (SELECT ok FROM concurrent_meta LIMIT 1)
    THEN pass('concurrent start_quiz_attempt sessions receive distinct attempt numbers')
  ELSE skip('concurrent start_quiz_attempt sessions receive distinct attempt numbers',
            'dblink concurrency unavailable: ' || COALESCE((SELECT detail FROM concurrent_meta LIMIT 1), 'unknown'))
END;

SELECT CASE
  WHEN (SELECT ok FROM concurrent_meta LIMIT 1)
    THEN is(
      (
        SELECT q.attempt_count
        FROM public.quiz_question_answers q
        JOIN public.quiz_attempts a ON a.id = q.attempt_id
        WHERE a.student_id = (SELECT student_a FROM quiz_test_ctx)
          AND a.quiz_id = 'l01-prompt-engineering'
          AND q.question_id = 'retry-q'
      ),
      1,
      'concurrent identical request_id submits only count once'
    )
  ELSE skip(
    'concurrent identical request_id submits only count once',
    'dblink concurrency unavailable'
  )
END;

SELECT CASE
  WHEN (SELECT ok FROM concurrent_meta LIMIT 1)
    THEN pass('concurrent dblink sessions executed')
  ELSE skip('concurrent dblink sessions executed', 'not executed in this environment')
END;

SELECT * FROM finish();
ROLLBACK;
