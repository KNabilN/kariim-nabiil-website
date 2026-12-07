-- Student email+password via Supabase Auth.
-- Replaces opaque student_access_tokens with auth.uid()-backed quiz RPCs.

-- ---------------------------------------------------------------------------
-- Link course_students to auth.users
-- ---------------------------------------------------------------------------

ALTER TABLE public.course_students
  ADD COLUMN IF NOT EXISTS auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS course_students_auth_user_id_idx
  ON public.course_students (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Drop access-token RPCs / helpers / table
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.issue_student_access_token(uuid, text, integer);
DROP FUNCTION IF EXISTS public.get_quiz_progress(text, uuid, text, text);
DROP FUNCTION IF EXISTS public.start_quiz_attempt(text, uuid, text, text, uuid);
DROP FUNCTION IF EXISTS public.submit_quiz_answer(text, uuid, text, text, text, text, boolean, uuid);
DROP FUNCTION IF EXISTS public._resolve_student_access(text, uuid);
DROP FUNCTION IF EXISTS public.verify_course_student_device(uuid, text, uuid);

DROP TABLE IF EXISTS public.student_access_tokens;

-- ---------------------------------------------------------------------------
-- Resolve the signed-in course student for a course
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public._current_course_student(p_course_id uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_student_id uuid;
BEGIN
  IF v_uid IS NULL OR p_course_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT s.id
  INTO v_student_id
  FROM public.course_students s
  INNER JOIN public.course_student_access a
    ON a.student_id = s.id
   AND a.course_id = p_course_id
  WHERE s.auth_user_id = v_uid
    AND s.is_active = true
  LIMIT 1;

  RETURN v_student_id;
END;
$$;

REVOKE ALL ON FUNCTION public._current_course_student(uuid) FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- Quiz RPCs (authenticated only; no access token)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_quiz_progress(
  p_course_id uuid,
  p_quiz_id text,
  p_content_version text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_student_id uuid;
  v_attempt public.quiz_attempts%ROWTYPE;
BEGIN
  v_student_id := public._current_course_student(p_course_id);
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_attempt
  FROM public.quiz_attempts
  WHERE student_id = v_student_id
    AND quiz_id = p_quiz_id
    AND content_version = p_content_version
  ORDER BY attempt_no DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('attempt', NULL, 'answers', '[]'::jsonb);
  END IF;

  IF v_attempt.student_id IS DISTINCT FROM v_student_id THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN public.quiz_progress_payload(v_attempt.id);
END;
$$;

REVOKE ALL ON FUNCTION public.get_quiz_progress(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_quiz_progress(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.start_quiz_attempt(
  p_course_id uuid,
  p_quiz_id text,
  p_content_version text,
  p_client_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_student_id uuid;
  v_operation constant text := 'start_quiz_attempt';
  v_digest text;
  v_cached jsonb;
  v_lock_key bigint;
  v_next_no integer;
  v_attempt_id uuid;
  v_response jsonb;
BEGIN
  IF p_client_request_id IS NULL THEN
    RAISE EXCEPTION 'client_request_id required' USING ERRCODE = '22023';
  END IF;

  v_student_id := public._current_course_student(p_course_id);
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_digest := public._quiz_sha256(
    v_operation || '|' ||
    v_student_id::text || '|' ||
    p_course_id::text || '|' ||
    p_quiz_id || '|' ||
    p_content_version
  );

  v_cached := public._quiz_idempotency_get(
    v_student_id, v_operation, p_client_request_id, v_digest
  );
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  v_lock_key := hashtextextended(
    v_student_id::text || '|' || p_quiz_id || '|' || p_content_version,
    0
  );
  PERFORM pg_advisory_xact_lock(v_lock_key);

  v_cached := public._quiz_idempotency_get(
    v_student_id, v_operation, p_client_request_id, v_digest
  );
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT COALESCE(MAX(attempt_no), 0) + 1
  INTO v_next_no
  FROM public.quiz_attempts
  WHERE student_id = v_student_id
    AND quiz_id = p_quiz_id
    AND content_version = p_content_version;

  INSERT INTO public.quiz_attempts (
    student_id, course_id, quiz_id, content_version, attempt_no
  ) VALUES (
    v_student_id, p_course_id, p_quiz_id, p_content_version, v_next_no
  )
  RETURNING id INTO v_attempt_id;

  v_response := public.quiz_progress_payload(v_attempt_id);
  PERFORM public._quiz_idempotency_put(
    v_student_id, v_operation, p_client_request_id, v_digest, v_response
  );

  RETURN v_response;
END;
$$;

REVOKE ALL ON FUNCTION public.start_quiz_attempt(uuid, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_quiz_attempt(uuid, text, text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_quiz_answer(
  p_course_id uuid,
  p_quiz_id text,
  p_content_version text,
  p_question_id text,
  p_option_id text,
  p_is_correct boolean,
  p_client_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_student_id uuid;
  v_operation constant text := 'submit_quiz_answer';
  v_digest text;
  v_cached jsonb;
  v_lock_key bigint;
  v_attempt public.quiz_attempts%ROWTYPE;
  v_answer public.quiz_question_answers%ROWTYPE;
  v_response jsonb;
BEGIN
  IF p_client_request_id IS NULL THEN
    RAISE EXCEPTION 'client_request_id required' USING ERRCODE = '22023';
  END IF;
  IF p_question_id IS NULL OR length(trim(p_question_id)) = 0 THEN
    RAISE EXCEPTION 'question_id required' USING ERRCODE = '22023';
  END IF;
  IF p_option_id IS NULL OR length(trim(p_option_id)) = 0 THEN
    RAISE EXCEPTION 'option_id required' USING ERRCODE = '22023';
  END IF;

  v_student_id := public._current_course_student(p_course_id);
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_digest := public._quiz_sha256(
    v_operation || '|' ||
    v_student_id::text || '|' ||
    p_course_id::text || '|' ||
    p_quiz_id || '|' ||
    p_content_version || '|' ||
    p_question_id || '|' ||
    p_option_id || '|' ||
    p_is_correct::text
  );

  v_cached := public._quiz_idempotency_get(
    v_student_id, v_operation, p_client_request_id, v_digest
  );
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  v_lock_key := hashtextextended(
    v_student_id::text || '|' || p_quiz_id || '|' || p_content_version || '|' || p_question_id,
    0
  );
  PERFORM pg_advisory_xact_lock(v_lock_key);

  v_cached := public._quiz_idempotency_get(
    v_student_id, v_operation, p_client_request_id, v_digest
  );
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT *
  INTO v_attempt
  FROM public.quiz_attempts
  WHERE student_id = v_student_id
    AND quiz_id = p_quiz_id
    AND content_version = p_content_version
  ORDER BY attempt_no DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.quiz_attempts (
      student_id, course_id, quiz_id, content_version, attempt_no
    ) VALUES (
      v_student_id, p_course_id, p_quiz_id, p_content_version, 1
    )
    RETURNING * INTO v_attempt;
  ELSIF v_attempt.student_id IS DISTINCT FROM v_student_id THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_answer
  FROM public.quiz_question_answers
  WHERE attempt_id = v_attempt.id
    AND question_id = p_question_id
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.quiz_question_answers (
      attempt_id,
      question_id,
      first_submitted_option_id,
      first_attempt_correct,
      last_submitted_option_id,
      answered_correctly,
      attempt_count
    ) VALUES (
      v_attempt.id,
      p_question_id,
      p_option_id,
      p_is_correct,
      p_option_id,
      p_is_correct,
      1
    );
  ELSE
    UPDATE public.quiz_question_answers
    SET
      last_submitted_option_id = p_option_id,
      answered_correctly = (answered_correctly OR p_is_correct),
      attempt_count = attempt_count + 1,
      updated_at = now()
    WHERE id = v_answer.id;
  END IF;

  v_response := public.quiz_progress_payload(v_attempt.id);
  PERFORM public._quiz_idempotency_put(
    v_student_id, v_operation, p_client_request_id, v_digest, v_response
  );

  RETURN v_response;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_quiz_answer(uuid, text, text, text, text, boolean, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_quiz_answer(uuid, text, text, text, text, boolean, uuid) TO authenticated;
