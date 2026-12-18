-- Normalize student/payment emails and add reliable auth-user email lookup for student-auth.

-- ---------------------------------------------------------------------------
-- Fail loudly if case/whitespace-only duplicate student emails exist
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  dup_emails text;
  dup_count integer;
BEGIN
  SELECT COUNT(*), string_agg(e, ', ' ORDER BY e)
  INTO dup_count, dup_emails
  FROM (
    SELECT lower(trim(email)) AS e
    FROM public.course_students
    GROUP BY 1
    HAVING COUNT(*) > 1
  ) d;

  IF COALESCE(dup_count, 0) > 0 THEN
    RAISE EXCEPTION
      'course_students has % case/whitespace duplicate email group(s): %. Merge them before applying this migration.',
      dup_count,
      dup_emails;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Normalize emails
-- ---------------------------------------------------------------------------

UPDATE public.course_students
SET email = lower(trim(email))
WHERE email IS DISTINCT FROM lower(trim(email));

UPDATE public.payment_submissions
SET email = lower(trim(email))
WHERE email IS DISTINCT FROM lower(trim(email));

-- Prevent mixed-case duplicates going forward (email UNIQUE alone is case-sensitive).
CREATE UNIQUE INDEX IF NOT EXISTS course_students_email_lower_idx
  ON public.course_students (lower(email));

-- ---------------------------------------------------------------------------
-- Auth user lookup by email (service_role only) for student-auth edge function
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.find_auth_user_id_by_email(p_email text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = auth, public
AS $$
  SELECT id
  FROM auth.users
  WHERE lower(email) = lower(trim(p_email))
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.find_auth_user_id_by_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_auth_user_id_by_email(text) TO service_role;
