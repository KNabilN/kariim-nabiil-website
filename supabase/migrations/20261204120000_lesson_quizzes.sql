-- Lesson quizzes (pre-production hardening)
-- Ownership: server-issued student access tokens (not client-claimed fingerprint alone).
-- Tables: deny-by-default; team/admin SELECT only.
-- RPCs: SECURITY DEFINER, fixed search_path, auth BEFORE idempotency cache lookup.
-- Idempotency: bound to (student_id, operation, client_request_id) + request_digest;
--              mismatched payload/operation on reuse is rejected.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- Student access tokens (issued after DeviceGate device check)
-- ---------------------------------------------------------------------------

CREATE TABLE public.student_access_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.course_students(id) ON DELETE CASCADE,
  device_fingerprint text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX student_access_tokens_student_idx
  ON public.student_access_tokens (student_id)
  WHERE revoked_at IS NULL;

ALTER TABLE public.student_access_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team can read student access tokens"
  ON public.student_access_tokens FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'team'::public.app_role)
  );

REVOKE ALL ON public.student_access_tokens FROM anon, authenticated;
GRANT SELECT ON public.student_access_tokens TO authenticated;

-- ---------------------------------------------------------------------------
-- Quiz tables
-- ---------------------------------------------------------------------------

CREATE TABLE public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.course_students(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.paid_courses(id) ON DELETE CASCADE,
  quiz_id text NOT NULL,
  content_version text NOT NULL,
  attempt_no integer NOT NULL CHECK (attempt_no >= 1),
  started_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, quiz_id, content_version, attempt_no)
);

CREATE INDEX quiz_attempts_student_quiz_idx
  ON public.quiz_attempts (student_id, quiz_id, content_version, attempt_no DESC);

CREATE TABLE public.quiz_question_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.quiz_attempts(id) ON DELETE CASCADE,
  question_id text NOT NULL,
  first_submitted_option_id text NOT NULL,
  first_attempt_correct boolean NOT NULL,
  last_submitted_option_id text NOT NULL,
  answered_correctly boolean NOT NULL DEFAULT false,
  attempt_count integer NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (attempt_id, question_id)
);

CREATE INDEX quiz_question_answers_attempt_idx
  ON public.quiz_question_answers (attempt_id);

CREATE TABLE public.quiz_rpc_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.course_students(id) ON DELETE CASCADE,
  client_request_id uuid NOT NULL,
  operation text NOT NULL,
  request_digest text NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, operation, client_request_id)
);

CREATE INDEX quiz_rpc_requests_created_idx
  ON public.quiz_rpc_requests (created_at);

ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_question_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_rpc_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team can read quiz attempts"
  ON public.quiz_attempts FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'team'::public.app_role)
  );

CREATE POLICY "Team can read quiz answers"
  ON public.quiz_question_answers FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'team'::public.app_role)
  );

CREATE POLICY "Team can read quiz rpc requests"
  ON public.quiz_rpc_requests FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'team'::public.app_role)
  );

REVOKE ALL ON public.quiz_attempts FROM anon, authenticated;
REVOKE ALL ON public.quiz_question_answers FROM anon, authenticated;
REVOKE ALL ON public.quiz_rpc_requests FROM anon, authenticated;
GRANT SELECT ON public.quiz_attempts TO authenticated;
GRANT SELECT ON public.quiz_question_answers TO authenticated;
GRANT SELECT ON public.quiz_rpc_requests TO authenticated;

-- ---------------------------------------------------------------------------
-- Internal helpers (NOT granted to anon/authenticated)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public._quiz_sha256(p_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = public, extensions
AS $$
  SELECT encode(extensions.digest(convert_to(p_text, 'UTF8'), 'sha256'), 'hex');
$$;

REVOKE ALL ON FUNCTION public._quiz_sha256(text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.verify_course_student_device(
  p_student_id uuid,
  p_device_fingerprint text,
  p_course_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.course_students s
    INNER JOIN public.student_devices d
      ON d.student_id = s.id
     AND d.device_fingerprint = p_device_fingerprint
    INNER JOIN public.course_student_access a
      ON a.student_id = s.id
     AND a.course_id = p_course_id
    WHERE s.id = p_student_id
      AND s.is_active = true
      AND length(trim(coalesce(p_device_fingerprint, ''))) > 0
  );
$$;

-- Internal only: no EXECUTE for anon/authenticated (forces token path; no fingerprint oracle).
REVOKE ALL ON FUNCTION public.verify_course_student_device(uuid, text, uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public._resolve_student_access(
  p_access_token text,
  p_course_id uuid
)
RETURNS TABLE (
  student_id uuid,
  device_fingerprint text,
  token_id uuid
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash text;
  v_row public.student_access_tokens%ROWTYPE;
BEGIN
  IF p_access_token IS NULL OR length(trim(p_access_token)) < 32 THEN
    RETURN;
  END IF;

  v_hash := public._quiz_sha256(trim(p_access_token));

  SELECT *
  INTO v_row
  FROM public.student_access_tokens t
  WHERE t.token_hash = v_hash
    AND t.revoked_at IS NULL
    AND t.expires_at > now()
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF NOT public.verify_course_student_device(v_row.student_id, v_row.device_fingerprint, p_course_id) THEN
    RETURN;
  END IF;

  UPDATE public.student_access_tokens
  SET last_used_at = now()
  WHERE id = v_row.id;

  student_id := v_row.student_id;
  device_fingerprint := v_row.device_fingerprint;
  token_id := v_row.id;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public._resolve_student_access(text, uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public._quiz_idempotency_get(
  p_student_id uuid,
  p_operation text,
  p_client_request_id uuid,
  p_request_digest text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.quiz_rpc_requests%ROWTYPE;
BEGIN
  SELECT *
  INTO v_row
  FROM public.quiz_rpc_requests
  WHERE student_id = p_student_id
    AND operation = p_operation
    AND client_request_id = p_client_request_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_row.request_digest IS DISTINCT FROM p_request_digest THEN
    RAISE EXCEPTION 'idempotency_payload_mismatch'
      USING ERRCODE = '22023',
            DETAIL = 'client_request_id reused with a different operation payload';
  END IF;

  RETURN v_row.response;
END;
$$;

REVOKE ALL ON FUNCTION public._quiz_idempotency_get(uuid, text, uuid, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public._quiz_idempotency_put(
  p_student_id uuid,
  p_operation text,
  p_client_request_id uuid,
  p_request_digest text,
  p_response jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.quiz_rpc_requests (
    student_id, client_request_id, operation, request_digest, response
  ) VALUES (
    p_student_id, p_client_request_id, p_operation, p_request_digest, p_response
  );
END;
$$;

REVOKE ALL ON FUNCTION public._quiz_idempotency_put(uuid, text, uuid, text, jsonb) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.quiz_progress_payload(p_attempt_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'attempt', (
      SELECT jsonb_build_object(
        'id', a.id,
        'quizId', a.quiz_id,
        'contentVersion', a.content_version,
        'attemptNo', a.attempt_no,
        'startedAt', a.started_at,
        'courseId', a.course_id,
        'studentId', a.student_id
      )
      FROM public.quiz_attempts a
      WHERE a.id = p_attempt_id
    ),
    'answers', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'questionId', q.question_id,
          'firstSubmittedOptionId', q.first_submitted_option_id,
          'firstAttemptCorrect', q.first_attempt_correct,
          'lastSubmittedOptionId', q.last_submitted_option_id,
          'answeredCorrectly', q.answered_correctly,
          'attemptCount', q.attempt_count,
          'updatedAt', q.updated_at
        )
        ORDER BY q.question_id
      )
      FROM public.quiz_question_answers q
      WHERE q.attempt_id = p_attempt_id
    ), '[]'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.quiz_progress_payload(uuid) FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- Public RPCs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.issue_student_access_token(
  p_student_id uuid,
  p_device_fingerprint text,
  p_ttl_hours integer DEFAULT 720
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_raw text;
  v_hash text;
  v_expires timestamptz;
  v_ttl integer := GREATEST(1, LEAST(COALESCE(p_ttl_hours, 720), 24 * 60));
BEGIN
  IF p_student_id IS NULL OR length(trim(coalesce(p_device_fingerprint, ''))) = 0 THEN
    RAISE EXCEPTION 'invalid_credentials' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.course_students s
    INNER JOIN public.student_devices d
      ON d.student_id = s.id
     AND d.device_fingerprint = p_device_fingerprint
    WHERE s.id = p_student_id
      AND s.is_active = true
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_raw := encode(extensions.gen_random_bytes(32), 'hex');
  v_hash := public._quiz_sha256(v_raw);
  v_expires := now() + make_interval(hours => v_ttl);

  UPDATE public.student_access_tokens
  SET revoked_at = now()
  WHERE student_id = p_student_id
    AND device_fingerprint = p_device_fingerprint
    AND revoked_at IS NULL;

  INSERT INTO public.student_access_tokens (
    student_id, device_fingerprint, token_hash, expires_at
  ) VALUES (
    p_student_id, p_device_fingerprint, v_hash, v_expires
  );

  RETURN jsonb_build_object(
    'accessToken', v_raw,
    'expiresAt', v_expires,
    'studentId', p_student_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.issue_student_access_token(uuid, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.issue_student_access_token(uuid, text, integer) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_quiz_progress(
  p_access_token text,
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
  v_auth record;
  v_attempt public.quiz_attempts%ROWTYPE;
BEGIN
  SELECT * INTO v_auth FROM public._resolve_student_access(p_access_token, p_course_id);
  IF v_auth.student_id IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_attempt
  FROM public.quiz_attempts
  WHERE student_id = v_auth.student_id
    AND quiz_id = p_quiz_id
    AND content_version = p_content_version
  ORDER BY attempt_no DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('attempt', NULL, 'answers', '[]'::jsonb);
  END IF;

  IF v_attempt.student_id IS DISTINCT FROM v_auth.student_id THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN public.quiz_progress_payload(v_attempt.id);
END;
$$;

REVOKE ALL ON FUNCTION public.get_quiz_progress(text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_quiz_progress(text, uuid, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.start_quiz_attempt(
  p_access_token text,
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
  v_auth record;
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

  -- Authorization BEFORE cached-response lookup.
  SELECT * INTO v_auth FROM public._resolve_student_access(p_access_token, p_course_id);
  IF v_auth.student_id IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_digest := public._quiz_sha256(
    v_operation || '|' ||
    v_auth.student_id::text || '|' ||
    p_course_id::text || '|' ||
    p_quiz_id || '|' ||
    p_content_version
  );

  v_cached := public._quiz_idempotency_get(
    v_auth.student_id, v_operation, p_client_request_id, v_digest
  );
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  v_lock_key := hashtextextended(
    v_auth.student_id::text || '|' || p_quiz_id || '|' || p_content_version,
    0
  );
  PERFORM pg_advisory_xact_lock(v_lock_key);

  v_cached := public._quiz_idempotency_get(
    v_auth.student_id, v_operation, p_client_request_id, v_digest
  );
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT COALESCE(MAX(attempt_no), 0) + 1
  INTO v_next_no
  FROM public.quiz_attempts
  WHERE student_id = v_auth.student_id
    AND quiz_id = p_quiz_id
    AND content_version = p_content_version;

  INSERT INTO public.quiz_attempts (
    student_id, course_id, quiz_id, content_version, attempt_no
  ) VALUES (
    v_auth.student_id, p_course_id, p_quiz_id, p_content_version, v_next_no
  )
  RETURNING id INTO v_attempt_id;

  v_response := public.quiz_progress_payload(v_attempt_id);
  PERFORM public._quiz_idempotency_put(
    v_auth.student_id, v_operation, p_client_request_id, v_digest, v_response
  );

  RETURN v_response;
END;
$$;

REVOKE ALL ON FUNCTION public.start_quiz_attempt(text, uuid, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_quiz_attempt(text, uuid, text, text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_quiz_answer(
  p_access_token text,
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
  v_auth record;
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

  -- Authorization BEFORE cached-response lookup.
  SELECT * INTO v_auth FROM public._resolve_student_access(p_access_token, p_course_id);
  IF v_auth.student_id IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_digest := public._quiz_sha256(
    v_operation || '|' ||
    v_auth.student_id::text || '|' ||
    p_course_id::text || '|' ||
    p_quiz_id || '|' ||
    p_content_version || '|' ||
    p_question_id || '|' ||
    p_option_id || '|' ||
    p_is_correct::text
  );

  v_cached := public._quiz_idempotency_get(
    v_auth.student_id, v_operation, p_client_request_id, v_digest
  );
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  v_lock_key := hashtextextended(
    v_auth.student_id::text || '|' || p_quiz_id || '|' || p_content_version || '|' || p_question_id,
    0
  );
  PERFORM pg_advisory_xact_lock(v_lock_key);

  v_cached := public._quiz_idempotency_get(
    v_auth.student_id, v_operation, p_client_request_id, v_digest
  );
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT *
  INTO v_attempt
  FROM public.quiz_attempts
  WHERE student_id = v_auth.student_id
    AND quiz_id = p_quiz_id
    AND content_version = p_content_version
  ORDER BY attempt_no DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.quiz_attempts (
      student_id, course_id, quiz_id, content_version, attempt_no
    ) VALUES (
      v_auth.student_id, p_course_id, p_quiz_id, p_content_version, 1
    )
    RETURNING * INTO v_attempt;
  ELSIF v_attempt.student_id IS DISTINCT FROM v_auth.student_id THEN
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
    v_auth.student_id, v_operation, p_client_request_id, v_digest, v_response
  );

  RETURN v_response;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_quiz_answer(text, uuid, text, text, text, text, boolean, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_quiz_answer(text, uuid, text, text, text, text, boolean, uuid) TO anon, authenticated;
