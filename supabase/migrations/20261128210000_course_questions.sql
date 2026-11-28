-- Student lesson / end-of-course questions for admin answer-video inbox

CREATE TABLE IF NOT EXISTS public.course_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.course_students(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.paid_courses(id) ON DELETE CASCADE,
  lesson_id uuid REFERENCES public.course_lessons(id) ON DELETE SET NULL,
  student_name text NOT NULL,
  student_email text NOT NULL,
  course_title text NOT NULL,
  lesson_title text,
  question text NOT NULL CHECK (char_length(trim(question)) >= 10 AND char_length(question) <= 2000),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'answered', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS course_questions_course_created_idx
  ON public.course_questions (course_id, created_at DESC);

CREATE INDEX IF NOT EXISTS course_questions_status_created_idx
  ON public.course_questions (status, created_at DESC);

CREATE INDEX IF NOT EXISTS course_questions_lesson_idx
  ON public.course_questions (lesson_id);

ALTER TABLE public.course_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can submit course questions"
  ON public.course_questions FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Admin can view course questions"
  ON public.course_questions FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin can update course questions"
  ON public.course_questions FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admin can delete course questions"
  ON public.course_questions FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

GRANT INSERT ON public.course_questions TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.course_questions TO authenticated;
