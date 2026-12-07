-- Consolidate duplicate Agentic paid_courses rows into the canonical slug course.
-- Production currently has a single Agentic row; this is defensive for any leftover duplicates.

DO $$
DECLARE
  v_canonical uuid;
  v_dup uuid;
BEGIN
  -- Prefer the slug row; otherwise the Agentic title row that has a CrewAI chapter.
  SELECT c.id
  INTO v_canonical
  FROM public.paid_courses c
  WHERE c.slug = 'agentic-ai-engineering'
  ORDER BY c.created_at ASC
  LIMIT 1;

  IF v_canonical IS NULL THEN
    SELECT c.id
    INTO v_canonical
    FROM public.paid_courses c
    WHERE c.title ILIKE '%Agentic AI Engineering%'
      AND EXISTS (
        SELECT 1
        FROM public.course_chapters ch
        WHERE ch.course_id = c.id
          AND ch.title = 'CrewAI'
      )
    ORDER BY c.created_at ASC
    LIMIT 1;
  END IF;

  IF v_canonical IS NULL THEN
    SELECT c.id
    INTO v_canonical
    FROM public.paid_courses c
    WHERE c.title ILIKE '%Agentic AI Engineering%'
    ORDER BY c.created_at ASC
    LIMIT 1;
  END IF;

  IF v_canonical IS NULL THEN
    RAISE NOTICE 'No Agentic course found; skipping consolidation';
    RETURN;
  END IF;

  -- Ensure canonical has the expected slug.
  UPDATE public.paid_courses
  SET slug = 'agentic-ai-engineering', is_active = true
  WHERE id = v_canonical;

  FOR v_dup IN
    SELECT c.id
    FROM public.paid_courses c
    WHERE c.id <> v_canonical
      AND (
        c.slug = 'agentic-ai-engineering'
        OR c.title ILIKE '%Agentic AI Engineering%'
      )
  LOOP
    -- Move enrollments
    INSERT INTO public.course_student_access (student_id, course_id)
    SELECT a.student_id, v_canonical
    FROM public.course_student_access a
    WHERE a.course_id = v_dup
    ON CONFLICT (student_id, course_id) DO NOTHING;

    -- Remap lesson progress by matching chapter + lesson titles
    INSERT INTO public.lesson_progress (student_id, course_id, lesson_id, completed_at)
    SELECT
      lp.student_id,
      v_canonical,
      canon_lesson.id,
      lp.completed_at
    FROM public.lesson_progress lp
    INNER JOIN public.course_lessons dup_lesson ON dup_lesson.id = lp.lesson_id
    INNER JOIN public.course_chapters dup_chapter ON dup_chapter.id = dup_lesson.chapter_id
    INNER JOIN public.course_chapters canon_chapter
      ON canon_chapter.course_id = v_canonical
     AND canon_chapter.title = dup_chapter.title
    INNER JOIN public.course_lessons canon_lesson
      ON canon_lesson.chapter_id = canon_chapter.id
     AND canon_lesson.title = dup_lesson.title
    WHERE lp.course_id = v_dup
    ON CONFLICT (student_id, lesson_id) DO NOTHING;

    -- Move feedback (keep first stage row if both exist)
    INSERT INTO public.course_feedback (
      student_id, course_id, student_name, student_email, course_title,
      stage, rating, comment, created_at
    )
    SELECT
      f.student_id,
      v_canonical,
      f.student_name,
      f.student_email,
      f.course_title,
      f.stage,
      f.rating,
      f.comment,
      f.created_at
    FROM public.course_feedback f
    WHERE f.course_id = v_dup
    ON CONFLICT (student_id, course_id, stage) DO NOTHING;

    -- Move certificates
    INSERT INTO public.course_certificates (
      student_id, course_id, student_name, course_title, certificate_code, issued_at
    )
    SELECT
      cert.student_id,
      v_canonical,
      cert.student_name,
      cert.course_title,
      cert.certificate_code || '-migrated-' || left(replace(v_dup::text, '-', ''), 8),
      cert.issued_at
    FROM public.course_certificates cert
    WHERE cert.course_id = v_dup
      AND NOT EXISTS (
        SELECT 1
        FROM public.course_certificates existing
        WHERE existing.student_id = cert.student_id
          AND existing.course_id = v_canonical
      );

    -- Remap quiz attempts to canonical course (same quiz ids)
    UPDATE public.quiz_attempts
    SET course_id = v_canonical
    WHERE course_id = v_dup
      AND NOT EXISTS (
        SELECT 1
        FROM public.quiz_attempts other
        WHERE other.student_id = quiz_attempts.student_id
          AND other.quiz_id = quiz_attempts.quiz_id
          AND other.content_version = quiz_attempts.content_version
          AND other.attempt_no = quiz_attempts.attempt_no
          AND other.course_id = v_canonical
      );

    -- Clear slug on duplicate so unique index can apply; deactivate
    UPDATE public.paid_courses
    SET slug = NULL, is_active = false
    WHERE id = v_dup;

    RAISE NOTICE 'Merged duplicate Agentic course % into %', v_dup, v_canonical;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS paid_courses_slug_unique_idx
  ON public.paid_courses (slug)
  WHERE slug IS NOT NULL;
